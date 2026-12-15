import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlanillaMensualResponseDto, ObservadorRowDto, DiaEstadoDto } from './dto/planilla-mensual-response.dto';
import { PlanillaFrancosResponseDto, FrancoMareaRowDto, FrancoDiaDetalleDto } from './dto/planilla-francos-response.dto';
import { DateTime } from 'luxon';
import * as ExcelJS from 'exceljs';
import { MareaEstado } from '../mareas/mareas.constants';
import { evaluarEstadoDia } from '../utils/estado-observador.util';
import { DateUtils } from '../common/utils/date.utils';

@Injectable()
export class PresentismoService {
  constructor(private readonly prisma: PrismaService) {}

  async obtenerPlanillaMensual(year: number, month: number): Promise<PlanillaMensualResponseDto> {
    const startOfMonth = DateTime.fromObject(
      { year, month, day: 1 },
      { zone: process.env.APP_TIMEZONE || 'America/Argentina/Buenos_Aires' }
    );
    const endOfMonth = startOfMonth.endOf('month');
    const diasMes = startOfMonth.daysInMonth;

    // 1. Obtener observadores activos
    const observadores = await this.prisma.observador.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, apellido: true, codigoInterno: true, tipoObservador: true, tipoContrato: true },
      orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
    });

    // 2. Traer Feriados del mes
    const feriadosDb = await this.prisma.feriado.findMany({
      where: {
        fecha: {
          gte: startOfMonth.toJSDate(),
          lte: endOfMonth.toJSDate(),
        },
      },
    });

    const feriados: Record<number, string> = {};
    feriadosDb.forEach(f => {
      feriados[DateTime.fromJSDate(f.fecha, { zone: DateUtils.getTimezone() }).day] = f.nombre;
    });

    // 3. Traer Novedades que se solapen con el mes
    const novedadesDb = await this.prisma.observadorNovedad.findMany({
      where: {
        activo: true,
        estadoAprobacion: 'APROBADA',
        fechaInicio: { lte: endOfMonth.toJSDate() },
        OR: [
          { fechaFin: { gte: startOfMonth.toJSDate() } },
          { fechaFin: null },
        ],
      },
      include: {
        tipoNovedad: true
      }
    });



    // 4. Traer Mareas para el mes actual
    const mareasDb = await this.prisma.marea.findMany({
      where: {
        activo: true,
        OR: [
          { fechaInicioObservador: { lte: endOfMonth.toJSDate() }, fechaFinObservador: { gte: startOfMonth.toJSDate() } },
          { fechaInicioObservador: { lte: endOfMonth.toJSDate() }, fechaFinObservador: null },
          {
            etapas: {
              some: {
                fechaZarpada: { lte: endOfMonth.toJSDate() },
                OR: [
                  { fechaArribo: { gte: startOfMonth.toJSDate() } },
                  { fechaArribo: null }
                ]
              }
            }
          },
          {
            fechaFinObservador: { gte: startOfMonth.toJSDate() },
            etapas: {
              some: {
                fechaZarpada: { lte: endOfMonth.toJSDate() }
              }
            }
          }
        ]
      },
      include: {
        estadoActual: true,
        etapas: {
          orderBy: { nroEtapa: 'asc' },
          include: {
            puertoArribo: true,
            puertoZarpada: true,
            observadores: true
          }
        },
        observadorPrincipal: true
      }
    });

    const matriz: ObservadorRowDto[] = [];

    for (const obs of observadores) {
      const row: ObservadorRowDto = {
        observador: obs,
        dias: {},
        totales: {
          navegando: 0,
          puerto: 0,
          novedades: 0,
          libres: 0,
          feriadosFinSemana: 0,
          conflictos: 0,
          esperandoZarpada: 0,
        },
      };

      const obsNovedades = novedadesDb.filter(n => n.observadorId === obs.id);
      
      const obsMareas = mareasDb
        .filter(m => 
          m.observadorPrincipalId === obs.id || 
          m.etapas.some(e => e.observadores.some(eo => eo.observadorId === obs.id))
        )
        .map(m => {
          if (m.observadorPrincipalId === obs.id) {
            return {
              ...m,
              isSecundario: false
            };
          }
          // Para observadores secundarios, aislar exclusivamente las etapas donde participó
          return {
            ...m,
            isSecundario: true,
            etapas: m.etapas.filter(e => e.observadores.some(eo => eo.observadorId === obs.id))
          };
        })
        .sort((a, b) => {
          const aStarted = a.fechaInicioObservador !== null;
          const bStarted = b.fechaInicioObservador !== null;
          if (aStarted && !bStarted) return -1;
          if (!aStarted && bStarted) return 1;

          const aFinished = a.fechaFinObservador !== null;
          const bFinished = b.fechaFinObservador !== null;
          if (!aFinished && bFinished) return -1;
          if (aFinished && !bFinished) return 1;

          const aDate = a.fechaInicioObservador ? a.fechaInicioObservador.getTime() : 0;
          const bDate = b.fechaInicioObservador ? b.fechaInicioObservador.getTime() : 0;
          return bDate - aDate;
        });

      for (let dia = 1; dia <= diasMes; dia++) {
        const currentDate = startOfMonth.set({ day: dia }).startOf('day');

        // Omitir cálculo para días futuros.
        // Se usa DateUtils.getNow() para respetar APP_TIMEZONE y evitar que el día actual
        // sea tratado incorrectamente como "futuro" cuando el servidor corre en UTC.
        const todayStart = DateTime.fromJSDate(DateUtils.getNow(), { zone: DateUtils.getTimezone() });
        if (currentDate > todayStart) {
          row.dias[dia] = { estado: 'LIBRE' };
          row.totales.libres++;
          continue;
        }

        const feriadoNombre = feriados[dia] || null;
        const isFinSemana = currentDate.weekday === 6 || currentDate.weekday === 7;

        const estadoDto = evaluarEstadoDia(
          currentDate,
          obsMareas,
          obsNovedades,
          feriadoNombre,
          isFinSemana
        );

        // Incrementar totales según el estado devuelto
        if (estadoDto.estado === 'NAVEGANDO') {
          row.totales.navegando++;
        } else if (estadoDto.estado === 'PUERTO') {
          row.totales.puerto++;
        } else if (estadoDto.estado === 'ESPERANDO_ZARPADA') {
          row.totales.esperandoZarpada++;
        } else if (estadoDto.estado === 'NOVEDAD') {
          row.totales.novedades++;
        } else if (estadoDto.estado === 'FERIADO' || estadoDto.estado === 'FIN_SEMANA') {
          row.totales.feriadosFinSemana++;
        } else if (estadoDto.estado === 'LIBRE') {
          row.totales.libres++;
        } else if (estadoDto.estado === 'CONFLICTO') {
          row.totales.conflictos++;
        }

        row.dias[dia] = estadoDto;
      }

      matriz.push(row);
    }

    return {
      year,
      month,
      diasMes,
      feriados,
      matriz,
    };
  }

  async exportToExcel(year: number, month: number, ids?: string[]) {
    const planilla = await this.obtenerPlanillaMensual(year, month);
    
    // Filtrar observadores si se reciben IDs
    const matrizFiltrada = ids && ids.length > 0
      ? planilla.matriz.filter((m) => ids.includes(m.observador.id))
      : planilla.matriz;

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(`Presentismo ${month.toString().padStart(2, '0')}-${year}`);

    // Configurar columnas: Legajo, Observador, días del mes
    const columns: Partial<ExcelJS.Column>[] = [
      { header: 'LEGAJO', key: 'legajo', width: 12 },
      { header: 'OBSERVADOR', key: 'observador', width: 30 },
    ];
    
    for (let i = 1; i <= planilla.diasMes; i++) {
      const fechaObj = DateTime.utc(year, month, i).setLocale('es');
      let nombreDia = fechaObj.toFormat('ccc'); // lun, mar, mié
      nombreDia = nombreDia.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); // Quitar tildes
      nombreDia = nombreDia.charAt(0).toUpperCase() + nombreDia.slice(1);
      
      columns.push({ header: `${nombreDia} ${i}/${month}`, key: `d${i}`, width: 10 });
    }
    
    sheet.columns = columns;

    // Estilo encabezados
    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' }
    };
    sheet.getRow(1).alignment = { horizontal: 'center', vertical: 'middle' };

    matrizFiltrada.forEach((row) => {
      const rowData: any = {
        legajo: row.observador.codigoInterno,
        observador: `${row.observador.apellido}, ${row.observador.nombre}`
      };

      for (let i = 1; i <= planilla.diasMes; i++) {
        const dia = row.dias[i];
        let val = '';
        if (dia) {
          if (dia.estado === 'NAVEGANDO' && dia.estadoSecundario === 'VIAJE') val = 'NAV/VIA';
          else if (dia.estado === 'NAVEGANDO') val = 'NAVEG';
          else if (dia.estado === 'PUERTO') val = 'PUERTO';
          else if (dia.estado === 'ESPERANDO_ZARPADA') val = 'DISP';
          else if (dia.estado === 'VIAJE') val = 'VIAJE';
          else if (dia.estado === 'FERIADO') val = 'FERIADO';
          else if (dia.estado === 'NOVEDAD') {
            val = dia.codigoCorto === 'ENFERMEDAD' ? 'MÉDICO' : (dia.codigoCorto || 'NOV');
          }
          else if (dia.estado === 'CONFLICTO') val = 'ERR';
        }
        rowData[`d${i}`] = val;
      }

      const newRow = sheet.addRow(rowData);
      
      // Aplicar estilos a las celdas de días
      for (let i = 1; i <= planilla.diasMes; i++) {
        const dia = row.dias[i];
        const cell = newRow.getCell(`d${i}`);
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        if (dia) {
          if (dia.estado === 'NAVEGANDO') {
            if (dia.estadoSecundario === 'VIAJE') {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF98FB98' } }; // Pale green
              cell.font = { color: { argb: 'FF000000' }, bold: true };
              cell.note = `Navegando y Viaje. ${dia.detalle || ''}`.trim();
            } else {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00FF00' } };
              cell.font = { color: { argb: 'FF000000' }, bold: true };
            }
          } else if (dia.estado === 'PUERTO') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFE4C4' } };
            cell.font = { color: { argb: 'FF000000' }, bold: true };
            if (dia.detalle) cell.note = `En Puerto (No Local)\n${dia.detalle}`;
          } else if (dia.estado === 'ESPERANDO_ZARPADA') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8E8E8' } }; // Light gray for EZ
            cell.font = { color: { argb: 'FF000000' }, bold: true };
            if (dia.detalle) cell.note = `A disponibilidad\n${dia.detalle}`;
          } else if (dia.estado === 'VIAJE') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6E6FA' } };
            cell.font = { color: { argb: 'FF000000' }, bold: true };
          } else if (dia.estado === 'FERIADO') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFA500' } };
            cell.font = { color: { argb: 'FF000000' }, bold: true };
            if (dia.detalle) cell.note = dia.detalle;
          } else if (dia.estado === 'NOVEDAD') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFADD8E6' } };
            cell.font = { color: { argb: 'FF000000' }, bold: true };
            if (dia.detalle && dia.detalle.includes(' - ')) {
              cell.note = dia.detalle.substring(dia.detalle.indexOf(' - ') + 3);
            }
          } else if (dia.estado === 'CONFLICTO') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDC2626' } };
            cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
            if (dia.conflictoDetalle) cell.note = dia.conflictoDetalle;
          }

          if (dia.computaFranco) {
            cell.border = {
              top: { style: 'medium', color: { argb: 'FFFF0000' } },
              left: { style: 'medium', color: { argb: 'FFFF0000' } },
              bottom: { style: 'medium', color: { argb: 'FFFF0000' } },
              right: { style: 'medium', color: { argb: 'FFFF0000' } }
            };
          }
        }
      }
    });

    return workbook;
  }

  /**
   * Calcula el listado de observadores que estuvieron navegando en el mes seleccionado
   * junto con los francos generados en el mes y el total acumulado en la marea.
   */
  async obtenerPlanillaFrancos(year: number, month: number): Promise<PlanillaFrancosResponseDto> {
    const tz = DateUtils.getTimezone();
    const startOfMonth = DateTime.fromObject({ year, month, day: 1 }, { zone: tz }).startOf('day');
    const endOfMonth = startOfMonth.endOf('month');
    const diasMes = startOfMonth.daysInMonth;
    const todayStart = DateTime.fromJSDate(DateUtils.getNow(), { zone: tz }).startOf('day');

    if (startOfMonth > todayStart) {
      return { year, month, items: [] };
    }

    const observadores = await this.prisma.observador.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, apellido: true, codigoInterno: true, tipoObservador: true, tipoContrato: true },
      orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
    });

    if (observadores.length === 0) {
      return { year, month, items: [] };
    }

    const mareasDb = await this.prisma.marea.findMany({
      where: {
        activo: true,
        OR: [
          { fechaInicioObservador: { lte: endOfMonth.toJSDate() }, fechaFinObservador: { gte: startOfMonth.toJSDate() } },
          { fechaInicioObservador: { lte: endOfMonth.toJSDate() }, fechaFinObservador: null },
          {
            etapas: {
              some: {
                fechaZarpada: { lte: endOfMonth.toJSDate() },
                OR: [
                  { fechaArribo: { gte: startOfMonth.toJSDate() } },
                  { fechaArribo: null },
                ],
              },
            },
          },
          {
            fechaFinObservador: { gte: startOfMonth.toJSDate() },
            etapas: {
              some: {
                fechaZarpada: { lte: endOfMonth.toJSDate() },
              },
            },
          },
        ],
      },
      include: {
        estadoActual: true,
        buque: { select: { id: true, nombreBuque: true } },
        etapas: {
          orderBy: { nroEtapa: 'asc' },
          include: {
            puertoArribo: true,
            puertoZarpada: true,
            observadores: true,
          },
        },
        observadorPrincipal: true,
      },
    });

    if (mareasDb.length === 0) {
      return { year, month, items: [] };
    }

    // Determinar el rango global mínimo/máximo para cargar feriados y novedades en una sola consulta
    let minInicioGlobal = startOfMonth;
    for (const m of mareasDb) {
      const candidatos: Date[] = [];
      if (m.fechaInicioObservador) candidatos.push(m.fechaInicioObservador);
      if (m.etapas?.[0]?.fechaZarpada) candidatos.push(m.etapas[0].fechaZarpada);
      for (const f of candidatos) {
        const dt = DateTime.fromJSDate(f, { zone: tz }).startOf('day').minus({ days: 15 });
        if (dt < minInicioGlobal) minInicioGlobal = dt;
      }
    }
    const maxFinGlobal = todayStart.endOf('day');

    const [feriadosDb, novedadesDb] = await Promise.all([
      this.prisma.feriado.findMany({
        where: {
          fecha: {
            gte: minInicioGlobal.toJSDate(),
            lte: maxFinGlobal.toJSDate(),
          },
        },
      }),
      this.prisma.observadorNovedad.findMany({
        where: {
          activo: true,
          estadoAprobacion: 'APROBADA',
          fechaInicio: { lte: maxFinGlobal.toJSDate() },
          OR: [
            { fechaFin: { gte: minInicioGlobal.toJSDate() } },
            { fechaFin: null },
          ],
        },
        include: { tipoNovedad: true },
      }),
    ]);

    const feriadosPorFecha = new Map<string, string>();
    for (const f of feriadosDb) {
      const key = DateTime.fromJSDate(f.fecha, { zone: tz }).toISODate();
      if (key) feriadosPorFecha.set(key, f.nombre);
    }

    const items: FrancoMareaRowDto[] = [];

    for (const obs of observadores) {
      const obsNovedades = novedadesDb.filter(n => n.observadorId === obs.id);
      const obsMareas = mareasDb
        .filter(m =>
          m.observadorPrincipalId === obs.id ||
          m.etapas.some(e => e.observadores.some(eo => eo.observadorId === obs.id))
        )
        .map(m => {
          if (m.observadorPrincipalId === obs.id) {
            return { ...m, isSecundario: false };
          }
          return {
            ...m,
            isSecundario: true,
            fechaInicioObservador: null,
            fechaFinObservador: null,
            inicioValidado: false,
            finValidado: false,
            etapas: m.etapas.filter(e => e.observadores.some(eo => eo.observadorId === obs.id)),
          };
        })
        .sort((a, b) => {
          const aDate = a.etapas[0]?.fechaZarpada?.getTime() ?? a.fechaInicioObservador?.getTime() ?? 0;
          const bDate = b.etapas[0]?.fechaZarpada?.getTime() ?? b.fechaInicioObservador?.getTime() ?? 0;
          return bDate - aDate;
        });

      for (const mareaObs of obsMareas) {
        if (mareaObs.etapas.length === 0) continue;

        let navegoEnMes = false;
        let francosMes = 0;

        for (let dia = 1; dia <= diasMes; dia++) {
          const currentDate = startOfMonth.set({ day: dia }).startOf('day');
          if (currentDate > todayStart) break;

          const isoDate = currentDate.toISODate();
          const feriadoNombre = (isoDate ? feriadosPorFecha.get(isoDate) : null) || null;
          const isFinSemana = currentDate.weekday === 6 || currentDate.weekday === 7;

          const estadoDto = evaluarEstadoDia(
            currentDate,
            [mareaObs],
            obsNovedades,
            feriadoNombre,
            isFinSemana
          );

          if (estadoDto.estado === 'NAVEGANDO') {
            navegoEnMes = true;
          }
          if (estadoDto.computaFranco) {
            francosMes++;
          }
        }

        if (!navegoEnMes) continue;

        const primeraEtapa = mareaObs.etapas[0];
        const ultimaEtapa = mareaObs.etapas[mareaObs.etapas.length - 1];
        const fechaZarpada = primeraEtapa?.fechaZarpada ?? null;
        const fechaArribo = ultimaEtapa?.fechaArribo ?? null;
        const estadoCodigo = mareaObs.estadoActual?.codigo;
        const esMareaActiva =
          estadoCodigo === MareaEstado.EN_EJECUCION ||
          estadoCodigo === MareaEstado.DESIGNADA ||
          estadoCodigo === MareaEstado.A_REASIGNAR;

        const enCurso = mareaObs.isSecundario
          ? !fechaArribo && estadoCodigo === MareaEstado.EN_EJECUCION
          : !mareaObs.fechaFinObservador && esMareaActiva;

        // Calcular rango total de la marea para obtener francosTotalesMarea
        const fechasInicio: DateTime[] = [];
        if (!mareaObs.isSecundario && mareaObs.fechaInicioObservador) {
          fechasInicio.push(DateTime.fromJSDate(mareaObs.fechaInicioObservador, { zone: tz }).startOf('day'));
        }
        if (fechaZarpada) {
          fechasInicio.push(DateTime.fromJSDate(fechaZarpada, { zone: tz }).startOf('day').minus({ days: 10 }));
        }
        const rangoInicio: DateTime = fechasInicio.length > 0
          ? fechasInicio.reduce((min, cur) => (cur < min ? cur : min))
          : startOfMonth;

        let rangoFin: DateTime = todayStart;
        if (!enCurso) {
          const fechasFin: DateTime[] = [];
          if (!mareaObs.isSecundario && mareaObs.fechaFinObservador) {
            fechasFin.push(DateTime.fromJSDate(mareaObs.fechaFinObservador, { zone: tz }).startOf('day'));
          }
          if (fechaArribo) {
            fechasFin.push(DateTime.fromJSDate(fechaArribo, { zone: tz }).startOf('day').plus({ days: 10 }));
          }
          if (fechasFin.length > 0) {
            const maxFinMarea = fechasFin.reduce((max, cur) => (cur > max ? cur : max));
            rangoFin = maxFinMarea < todayStart ? maxFinMarea : todayStart;
          }
        }

        let francosTotalesMarea = 0;
        const detalleFrancos: FrancoDiaDetalleDto[] = [];
        let cursor = rangoInicio.startOf('day');
        while (cursor <= rangoFin) {
          const isoDate = cursor.toISODate();
          const feriadoNombre = (isoDate ? feriadosPorFecha.get(isoDate) : null) || null;
          const isFinSemana = cursor.weekday === 6 || cursor.weekday === 7;

          const estadoDto = evaluarEstadoDia(
            cursor,
            [mareaObs],
            obsNovedades,
            feriadoNombre,
            isFinSemana
          );

          if (estadoDto.computaFranco && isoDate) {
            francosTotalesMarea++;
            detalleFrancos.push({
              fecha: isoDate,
              estado: estadoDto.estado,
              detalle: estadoDto.detalle,
              esFinSemana: isFinSemana,
              feriadoNombre,
              enMesSeleccionado: cursor >= startOfMonth && cursor <= endOfMonth,
            });
          }

          cursor = cursor.plus({ days: 1 });
        }

        const codigoMarea = `${mareaObs.tipoMarea}-${mareaObs.nroMarea}-${mareaObs.anioMarea.toString().slice(-2)}`;

        items.push({
          mareaId: mareaObs.id,
          codigoMarea,
          buqueNombre: mareaObs.buque?.nombreBuque,
          esSecundario: mareaObs.isSecundario,
          observador: obs,
          fechaInicioObservador: mareaObs.fechaInicioObservador ?? null,
          fechaFinObservador: mareaObs.fechaFinObservador ?? null,
          fechaZarpada,
          fechaArribo,
          enCurso,
          francosTotalesMarea,
          francosMes,
          detalleFrancos,
        });
      }
    }

    return {
      year,
      month,
      items,
    };
  }

  /**
   * Exporta a Excel la planilla de francos generados en el mes seleccionado.
   */
  async exportFrancosToExcel(year: number, month: number, keys?: string[]) {
    const planilla = await this.obtenerPlanillaFrancos(year, month);
    const tz = DateUtils.getTimezone();

    const itemsFiltrados = keys && keys.length > 0
      ? planilla.items.filter(item => keys.includes(`${item.mareaId}_${item.observador.id}`))
      : planilla.items;

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(`Francos ${month.toString().padStart(2, '0')}-${year}`);

    sheet.columns = [
      { header: 'LEGAJO', key: 'legajo', width: 10 },
      { header: 'OBSERVADOR', key: 'observador', width: 28 },
      { header: 'TIPO OBS.', key: 'tipoObs', width: 14 },
      { header: 'CONTRATO', key: 'contrato', width: 18 },
      { header: 'MAREA', key: 'codigoMarea', width: 14 },
      { header: 'BUQUE', key: 'buque', width: 22 },
      { header: 'ROL', key: 'rol', width: 12 },
      { header: 'INICIO OBS.', key: 'inicioObs', width: 14 },
      { header: 'FIN OBS.', key: 'finObs', width: 14 },
      { header: 'ZARPADA 1ª ETAPA', key: 'zarpada', width: 16 },
      { header: 'ARRIBO ÚLT. ETAPA', key: 'arribo', width: 16 },
      { header: 'FRANCOS DEL MES', key: 'francosMes', width: 16 },
      { header: 'FRANCOS TOTALES MAREA', key: 'francosTotales', width: 20 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' },
    };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle' };

    const formatFecha = (val: Date | string | null): string => {
      if (!val) return '-';
      const dt = typeof val === 'string'
        ? DateTime.fromISO(val, { zone: tz })
        : DateTime.fromJSDate(val, { zone: tz });
      return dt.isValid ? dt.toFormat('dd/MM/yyyy') : '-';
    };

    for (const item of itemsFiltrados) {
      const row = sheet.addRow({
        legajo: item.observador.codigoInterno,
        observador: `${item.observador.apellido}, ${item.observador.nombre}`,
        tipoObs: item.observador.tipoObservador,
        contrato: item.observador.tipoContrato,
        codigoMarea: item.codigoMarea,
        buque: item.buqueNombre || '-',
        rol: item.esSecundario ? 'Secundario' : 'Principal',
        inicioObs: formatFecha(item.fechaInicioObservador),
        finObs: item.fechaFinObservador ? formatFecha(item.fechaFinObservador) : (item.enCurso ? 'En curso' : '-'),
        zarpada: formatFecha(item.fechaZarpada),
        arribo: item.fechaArribo ? formatFecha(item.fechaArribo) : (item.enCurso ? 'En curso' : '-'),
        francosMes: item.francosMes,
        francosTotales: item.francosTotalesMarea,
      });

      row.getCell('legajo').alignment = { horizontal: 'center' };
      row.getCell('codigoMarea').alignment = { horizontal: 'center' };
      row.getCell('rol').alignment = { horizontal: 'center' };
      row.getCell('inicioObs').alignment = { horizontal: 'center' };
      row.getCell('finObs').alignment = { horizontal: 'center' };
      row.getCell('zarpada').alignment = { horizontal: 'center' };
      row.getCell('arribo').alignment = { horizontal: 'center' };
      row.getCell('francosMes').alignment = { horizontal: 'center' };
      row.getCell('francosMes').font = { bold: true };
      row.getCell('francosTotales').alignment = { horizontal: 'center' };
      row.getCell('francosTotales').font = { bold: true };
    }

    return workbook;
  }
}
