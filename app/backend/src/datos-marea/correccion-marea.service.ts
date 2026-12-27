import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { LoteEstado } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MareaEstado } from '../mareas/mareas.constants';
import {
    cambiarFactor,
    convertirDescartes,
    desplazarFechas,
    guardarProduccionDelDia,
    recalcularPesos,
    reemplazarEspecie,
    unificarArtes,
} from './acciones-masivas';
import { MODELO_ARTES, modeloDe } from './campos-editables';
import { MotorCorreccion } from './motor-correccion';
import { Operacion, OperacionesMareaService } from './operaciones-marea.service';
import { calcularCurvas } from './curva-largo-peso';
import { CODIGO_ILLEX } from '../obs-domain/calamar';
import { ValidacionMareaService } from './validacion-marea.service';
import {
    AceptarAdvertenciaDto,
    CambiarFactorDto,
    ConvertirDescartesDto,
    AceptarReglaDto,
    DesplazarFechasDto,
    GuardarProduccionDiaDto,
    OperacionDto,
    ReasignarLoteDto,
    RecalcularPesosDto,
    ReemplazarEspecieDto,
    UnificarArtesDto,
} from './dto/correccion-marea.dto';
import {
    ARTE_FONDO,
    ARTE_MEDIA_AGUA,
    ARTE_PALANGRE_FONDO,
    ARTE_POTERAS,
    ARTE_TANGONES,
    balanceAcumulado,
    balanceDiario,
    calcularCapturas,
} from '../obs-domain';

const ARTES_OBS_META: Record<string, { nombreObs: string; tipoObs: 'arrastre' | 'palangre' | 'poteras'; orden: number }> = {
    [ARTE_FONDO]: { nombreObs: 'Arrastre de fondo', tipoObs: 'arrastre', orden: 1 },
    [ARTE_MEDIA_AGUA]: { nombreObs: 'Arrastre de media agua (pelágica)', tipoObs: 'arrastre', orden: 2 },
    [ARTE_TANGONES]: { nombreObs: 'Arrastre con tangones', tipoObs: 'arrastre', orden: 3 },
    [ARTE_PALANGRE_FONDO]: { nombreObs: 'Palangre de fondo', tipoObs: 'palangre', orden: 4 },
    [ARTE_POTERAS]: { nombreObs: 'Poteras', tipoObs: 'poteras', orden: 5 },
};

function fmtFecha(d: Date | string | null | undefined): string {
    if (!d) return '';
    if (typeof d === 'string') return d.slice(0, 10);
    return d.toISOString().slice(0, 10);
}

@Injectable()
export class CorreccionMareaService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly validacionService: ValidacionMareaService,
        private readonly operaciones: OperacionesMareaService,
    ) {}

    // =========================================================================
    // BLOQUEO Y ASIGNACIÓN DE LOTE (IC-COR-01 a IC-COR-03)
    // =========================================================================

    async tomarLote(loteId: string, usuarioId: string) {
        const lote = await this.prisma.loteImportacion.findUnique({
            where: { id: loteId },
            include: { marea: { include: { estadoActual: true } } },
        });
        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');
        if (lote.estado === LoteEstado.CONSOLIDADO || lote.estado === LoteEstado.REEMPLAZADO || lote.estado === LoteEstado.DESESTIMADO) {
            throw new ConflictException(`El lote está en estado ${lote.estado} y no puede editarse.`);
        }
        if (lote.estado === LoteEstado.DELEGADO) {
            throw new ConflictException('El lote se encuentra delegado externamente y está bloqueado.');
        }
        if (lote.usuarioBloqueoId && lote.usuarioBloqueoId !== usuarioId) {
            throw new ConflictException('El lote ya está tomado por otro usuario.');
        }

        const estadoCorreccionMarea = await this.prisma.estadoMarea.findUnique({
            where: { codigo: MareaEstado.EN_CORRECCION },
        });

        await this.prisma.$transaction(async (tx) => {
            await tx.loteImportacion.update({
                where: { id: loteId },
                data: {
                    estado: LoteEstado.EN_CORRECCION,
                    usuarioBloqueoId: usuarioId,
                    fechaBloqueo: new Date(),
                },
            });

            const codActual = lote.marea.estadoActual.codigo;
            if (
                estadoCorreccionMarea &&
                (codActual === MareaEstado.ENTREGADA_RECIBIDA || codActual === MareaEstado.VERIFICACION_INICIAL)
            ) {
                await tx.marea.update({
                    where: { id: lote.mareaId },
                    data: { estadoActualId: estadoCorreccionMarea.id },
                });
                await tx.mareaMovimiento.create({
                    data: {
                        mareaId: lote.mareaId,
                        fechaHora: new Date(),
                        tipoEvento: 'ABRIR_CORRECCION',
                        usuarioId,
                        estadoDesdeId: lote.marea.estadoActualId,
                        estadoHastaId: estadoCorreccionMarea.id,
                        detalle: 'Inicio de corrección de datos en área de trabajo.',
                    },
                });
            }
        });

        return { ok: true };
    }

    async liberarLote(loteId: string, usuarioId: string, esAdminOCoord: boolean) {
        const lote = await this.prisma.loteImportacion.findUnique({ where: { id: loteId } });
        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');
        if (lote.usuarioBloqueoId && lote.usuarioBloqueoId !== usuarioId && !esAdminOCoord) {
            throw new ForbiddenException('Solo el usuario asignado o un coordinador/administrador puede liberar este lote.');
        }

        await this.prisma.loteImportacion.update({
            where: { id: loteId },
            data: { usuarioBloqueoId: null, fechaBloqueo: null },
        });
        return { ok: true };
    }

    async reasignarLote(loteId: string, dto: ReasignarLoteDto) {
        const lote = await this.prisma.loteImportacion.findUnique({ where: { id: loteId } });
        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');
        if (lote.estado === LoteEstado.CONSOLIDADO || lote.estado === LoteEstado.REEMPLAZADO) {
            throw new ConflictException(`El lote está en estado ${lote.estado} y no puede reasignarse.`);
        }

        await this.prisma.loteImportacion.update({
            where: { id: loteId },
            data: {
                usuarioBloqueoId: dto.usuarioId,
                fechaBloqueo: new Date(),
                estado: LoteEstado.EN_CORRECCION,
            },
        });
        return { ok: true };
    }

    // =========================================================================
    // LECTURA COMPLETA DEL ÁREA DE TRABAJO
    // =========================================================================

    async obtenerDetalleLote(loteId: string) {
        const lote = await this.prisma.loteImportacion.findUnique({
            where: { id: loteId },
            include: {
                marea: {
                    include: {
                        buque: true,
                        estadoActual: true,
                        etapas: { orderBy: { nroEtapa: 'asc' } },
                    },
                },
                usuarioBloqueo: { select: { id: true, fullName: true, email: true } },
                consolidadoPor: { select: { id: true, fullName: true, email: true } },
                mareaDatos: true,
                artes: true,
                productos: true,
                etapas: { orderBy: { numero: 'asc' } },
                redes: true,
                palangres: true,
                lances: { orderBy: { nroLance: 'asc' } },
                lancesArrastre: true,
                lancesPalangre: true,
                capturas: { orderBy: { numeroOrden: 'asc' } },
                muestras: { orderBy: { numeroOrden: 'asc' } },
                detallesTalla: { orderBy: { tallaX10: 'asc' } },
                detallesEstadio: true,
                submuestras: { orderBy: { nroEjemplar: 'asc' } },
                contenidosGastricos: true,
                producciones: { orderBy: [{ fecha: 'asc' }, { numeroOrden: 'asc' }] },
                remanentes: { orderBy: { fecha: 'asc' } },
                fichaBuque: true,
                equiposBuque: true,
                pozosBuque: true,
                piezasPozo: { orderBy: { orden: 'asc' } },
                cotasPozo: true,
                cajonesBuque: true,
                notasBitacora: { orderBy: { fecha: 'asc' } },
                informeMarea: true,
                lancesPotera: true,
                artePoteras: true,
                lamparasPotera: { orderBy: [{ ubicacion: 'asc' }, { orden: 'asc' }] },
                jornadasSinPesca: { orderBy: { fecha: 'asc' } },
                categoriasBlock: { orderBy: { categoria: 'asc' } },
                advertenciasAceptadas: true,
                _count: { select: { referenciasPendientes: true } },
            },
        });

        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');

        const [especies, productos, puertos, artesSigma, eqArtes, estadosTiempo, estadosMar, relacionesLargoPeso, gruposContenido, validacion] = await Promise.all([
            this.prisma.especie.findMany({ where: { activo: true }, orderBy: { nombreVulgar: 'asc' } }),
            this.prisma.productoPesquero.findMany({ where: { activo: true, OR: [{ mareaId: null }, { mareaId: lote.mareaId }] }, orderBy: { orden: 'asc' } }),
            this.prisma.puerto.findMany({ where: { activo: true }, orderBy: { orden: 'asc' } }),
            this.prisma.artePesca.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
            this.prisma.catalogoEquivalencia.findMany({ where: { entidad: 'arte' } }),
            this.prisma.estadoTiempo.findMany({ orderBy: { codigo: 'asc' } }),
            this.prisma.estadoMar.findMany({ orderBy: { codigo: 'asc' } }),
            this.prisma.relacionLargoPeso.findMany(),
            this.prisma.grupoContenidoGastrico.findMany({ orderBy: { orden: 'asc' } }),
            this.validacionService.validarLote(loteId),
        ]);

        const arteSigmaById = new Map(artesSigma.map(a => [a.id, a]));
        const artes = eqArtes
            .filter(eq => ARTES_OBS_META[eq.obsUuid] && arteSigmaById.has(eq.sigmaId))
            .map(eq => {
                const meta = ARTES_OBS_META[eq.obsUuid];
                const sigma = arteSigmaById.get(eq.sigmaId)!;
                return {
                    id: sigma.id,
                    obsUuid: eq.obsUuid,
                    nombre: meta.nombreObs,
                    nombreSigma: sigma.nombre,
                    tipoObs: meta.tipoObs,
                    orden: meta.orden,
                };
            })
            .sort((a, b) => a.orden - b.orden);

        return {
            lote,
            validacion,
            catalogos: { especies, productos, puertos, artes, estadosTiempo, estadosMar, relacionesLargoPeso, gruposContenido },
        };
    }

    // =========================================================================
    // EDICIÓN CON HISTORIAL Y DESHACER (IC-COR-04, IC-COR-05, IC-COR-09)
    // =========================================================================

    /** Guarda un formulario completo o borra registros: todo junto, como una sola operación que se deshace entera. */
    async corregir(loteId: string, { cambios, motivo }: OperacionDto, usuarioId: string, simular: boolean) {
        const operacion: Operacion<{ ids: string[]; perdidas: Record<string, number> }> = {
            tipo: 'edicion',
            motivo,
            conCroquis: cambios.some((c) => c.accion === 'eliminar' && c.tabla === 'imp_pozos_buque'),
            descripcion: () => descripciones.length > 1 ? `${descripciones[0]} y ${descripciones.length - 1} más` : descripciones[0],
            hacer: (motor) => {
                const perdidas: Record<string, number> = {};
                const ids = cambios.map(({ accion, tabla, id, contenedorId, datos }) => {
                    const modelo = modeloDe(tabla);
                    if (!modelo || modelo === MODELO_ARTES) throw new BadRequestException(`La tabla «${tabla}» no se puede corregir.`);
                    if (accion === 'guardar') {
                        const guardado = motor.guardar(tabla, id ?? null, contenedorId ?? null, datos ?? {});
                        descripciones.push(`${id ? 'Modificar' : 'Agregar'} ${motor.nombrar(modelo, motor.exigir(modelo, guardado))}`);
                        return guardado;
                    }
                    if (!id) throw new BadRequestException('Falta indicar qué registro se elimina.');
                    descripciones.push(`Eliminar ${motor.nombrar(modelo, motor.exigir(modelo, id))}`);
                    for (const [parte, n] of Object.entries(motor.eliminar(tabla, id))) perdidas[parte] = (perdidas[parte] ?? 0) + n;
                    return id;
                });
                return { ids, perdidas };
            },
        };
        const descripciones: string[] = [];
        return simular ? this.operaciones.simular(loteId, operacion) : this.operaciones.ejecutar(loteId, usuarioId, operacion);
    }

    /** Queda en el historial y se puede deshacer, como cualquier corrección. */
    async controlarLargoPeso(loteId: string, activo: boolean, usuarioId: string) {
        return this.operaciones.ejecutar(loteId, usuarioId, {
            tipo: 'edicion',
            descripcion: `${activo ? 'Activar' : 'Desactivar'} el control largo-peso (BR-SUB-012)`,
            hacer: (motor) => motor.poner('ImpMareaDatos', loteId, { controlLargoPeso: activo }),
        });
    }

    /** Vuelve a calcular las curvas largo-peso del calamar con los ejemplares como están ahora. */
    async ajustarCurvasLargoPeso(loteId: string, usuarioId: string) {
        const [illex, catalogo] = await Promise.all([
            this.prisma.especie.findFirst({ where: { codigoInidep: CODIGO_ILLEX }, select: { id: true } }),
            this.prisma.relacionLargoPeso.findMany({ where: { codigoEspecie: CODIGO_ILLEX } }),
        ]);
        if (!illex) throw new NotFoundException('El catálogo no tiene el calamar Illex argentinus.');
        return this.operaciones.ejecutar(loteId, usuarioId, {
            tipo: 'edicion',
            descripcion: 'Ajustar la curva largo-peso del calamar con la marea',
            hacer: (motor) => {
                const curvas = calcularCurvas((modelo) => motor.filas(modelo), illex.id, catalogo);
                motor.poner('ImpMareaDatos', loteId, { curvasLargoPeso: curvas && JSON.stringify(curvas) });
            },
        });
    }

    async guardarProduccionDia(loteId: string, { fecha, lanceId, items }: GuardarProduccionDiaDto, usuarioId: string) {
        return this.operaciones.ejecutar(loteId, usuarioId, {
            tipo: 'edicion',
            descripcion: `Guardar la producción del ${fecha.split('-').reverse().join('/')}`,
            hacer: (motor) => guardarProduccionDelDia(motor, fecha, lanceId ?? null, items),
        });
    }

    // =========================================================================
    // ACEPTACIÓN DE ADVERTENCIAS (IC-COR-07)
    // =========================================================================

    async aceptarAdvertencia(loteId: string, dto: AceptarAdvertenciaDto, usuarioId: string) {
        await this.operaciones.exigirEdicion(loteId, usuarioId);

        await this.prisma.importacionAdvertenciaAceptada.create({
            data: {
                loteId,
                codigoRegla: dto.codigoRegla,
                tabla: dto.tabla,
                registroId: dto.registroId ?? null,
                campo: dto.campo ?? null,
                mensaje: dto.mensaje,
                comentario: dto.comentario,
                usuarioId,
            },
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, validacion };
    }

    /** Acepta juntas, con un mismo motivo, las advertencias pendientes de una regla. Queda una aceptación por cada una. */
    async aceptarRegla(loteId: string, { codigoRegla, comentario }: AceptarReglaDto, usuarioId: string) {
        await this.operaciones.exigirEdicion(loteId, usuarioId);

        const { advertencias } = await this.validacionService.validarLote(loteId);
        const pendientes = advertencias.filter((a) => a.codigo === codigoRegla && !a.aceptada);
        if (!pendientes.length) throw new BadRequestException('No hay advertencias pendientes de esa regla.');
        await this.prisma.importacionAdvertenciaAceptada.createMany({
            data: pendientes.map((a) => ({
                loteId,
                codigoRegla,
                tabla: a.tabla,
                registroId: a.registroId ?? null,
                campo: a.campo ?? null,
                mensaje: a.mensaje,
                comentario,
                usuarioId,
            })),
        });
        return { ok: true, aceptadas: pendientes.length };
    }

    /** Tal como llegó en el archivo. Las especies vienen con su identificador de OBS 2027: se nombran con su catálogo. */
    async historialDelObservador(loteId: string) {
        const lote = await this.prisma.loteImportacion.findUnique({
            where: { id: loteId },
            select: { catalogosOriginales: true, cambiosObservador: { orderBy: { momento: 'desc' } } },
        });
        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');
        const especies = new Map<string, string>(((lote.catalogosOriginales as any)?.especies ?? []).map((e: any) => [e.id, e.nombreVulgar]));
        return lote.cambiosObservador.map((c) => ({ ...c, especie: c.especieId ? especies.get(c.especieId) ?? null : null }));
    }

    async revocarAdvertenciaAceptada(loteId: string, advertenciaId: string, usuarioId: string) {
        await this.operaciones.exigirEdicion(loteId, usuarioId);

        await this.prisma.importacionAdvertenciaAceptada.deleteMany({
            where: { id: advertenciaId, loteId },
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, validacion };
    }

    // =========================================================================
    // ACCIONES MASIVAS (IC-MAS)
    // =========================================================================

    private masiva<T>(loteId: string, usuarioId: string, simular: boolean, descripcion: string, motivo: string | undefined, hacer: (motor: MotorCorreccion) => T) {
        const operacion: Operacion<T> = { tipo: 'masiva', descripcion, motivo, hacer };
        return simular ? this.operaciones.simular(loteId, operacion) : this.operaciones.ejecutar(loteId, usuarioId, operacion);
    }

    async reemplazarEspecie(loteId: string, dto: ReemplazarEspecieDto, usuarioId: string, simular: boolean) {
        const especies = await this.prisma.especie.findMany({ where: { id: { in: [dto.especieOrigenId, dto.especieDestinoId] } } });
        const nombre = (id: string) => especies.find((e) => e.id === id)?.nombreVulgar ?? 'especie desconocida';
        return this.masiva(loteId, usuarioId, simular, `Reemplazar ${nombre(dto.especieOrigenId)} por ${nombre(dto.especieDestinoId)}`, dto.motivo, (motor) =>
            reemplazarEspecie(motor, dto.especieOrigenId, dto.especieDestinoId),
        );
    }

    async recalcularPesosMuestras(loteId: string, dto: RecalcularPesosDto, usuarioId: string, simular: boolean) {
        const [especies, relaciones] = await Promise.all([
            this.prisma.especie.findMany({ select: { id: true, codigoInidep: true, nombreVulgar: true } }),
            this.prisma.relacionLargoPeso.findMany(),
        ]);
        const especie = new Map(especies.map((e) => [e.id, e]));
        const descripcion = dto.muestraId ? 'Recalcular el peso de una muestra' : 'Recalcular los pesos de las muestras';
        return this.masiva(loteId, usuarioId, simular, descripcion, dto.motivo, (motor) =>
            recalcularPesos(motor, dto.muestraId, (id) => relaciones.filter((r) => r.codigoEspecie === especie.get(id)?.codigoInidep)).map(({ especieId, ...p }) => ({
                ...p,
                especie: especie.get(especieId ?? '')?.nombreVulgar ?? 'Sin especie',
                muestra: motor.nombrar('ImpMuestra', motor.exigir('ImpMuestra', p.muestraId)),
            })),
        );
    }

    async convertirDescartes(loteId: string, dto: ConvertirDescartesDto, usuarioId: string, simular: boolean) {
        const unidad = dto.tipoDestino === 0 ? 'kg' : 'porcentaje';
        const descripcion = dto.conservarNumero ? `Corregir la unidad de los descartes a ${unidad}` : `Pasar los descartes a ${unidad}`;
        return this.masiva(loteId, usuarioId, simular, descripcion, dto.motivo, (motor) => convertirDescartes(motor, dto.lanceIds, dto.tipoDestino, dto.conservarNumero));
    }

    async desplazarFechasLances(loteId: string, dto: DesplazarFechasDto, usuarioId: string, simular: boolean) {
        const descripcion = `Mover ${dto.diasDelta} día(s) las fechas de los lances ${dto.nroLanceDesde} a ${dto.nroLanceHasta}`;
        return this.masiva(loteId, usuarioId, simular, descripcion, dto.motivo, (motor) => desplazarFechas(motor, dto.nroLanceDesde, dto.nroLanceHasta, dto.diasDelta));
    }

    async unificarArtes(loteId: string, dto: UnificarArtesDto, usuarioId: string, simular: boolean) {
        return this.masiva(loteId, usuarioId, simular, dto.tipo === 'red' ? 'Unificar redes' : 'Unificar palangres', dto.motivo, (motor) =>
            unificarArtes(motor, dto.tipo, dto.destinoId, dto.origenIds),
        );
    }

    async cambiarFactor(loteId: string, dto: CambiarFactorDto, usuarioId: string, simular: boolean) {
        const { mareaProductoId, desde, motivo, ...factores } = dto;
        const descripcion = `Cambiar un factor de conversión a ${(dto.factorConversionX100 / 100).toLocaleString('es-AR')}${desde ? ` desde el ${desde.split('-').reverse().join('/')}` : ''}`;
        return this.masiva(loteId, usuarioId, simular, descripcion, motivo, (motor) =>
            cambiarFactor(motor, mareaProductoId, factores, desde ? new Date(`${desde}T00:00:00.000Z`) : null),
        );
    }

    // =========================================================================
    // CONTROL DE CAPTURA VS PRODUCCIÓN (ControlMareas)
    // =========================================================================

    async obtenerControlProduccion(loteId: string) {
        const lote = await this.prisma.loteImportacion.findUnique({
            where: { id: loteId },
            include: {
                mareaDatos: true,
                productos: true,
                lances: { orderBy: { nroLance: 'asc' } },
                lancesPalangre: true,
                capturas: true,
                producciones: { orderBy: [{ fecha: 'asc' }, { numeroOrden: 'asc' }] },
                remanentes: { orderBy: { fecha: 'asc' } },
            },
        });
        if (!lote) throw new NotFoundException('No se encontró el lote.');

        const [especies, productosCat] = await Promise.all([
            this.prisma.especie.findMany({ select: { id: true, nombreVulgar: true, codigoInidep: true } }),
            this.prisma.productoPesquero.findMany({ select: { id: true, codigo: true } }),
        ]);
        const especieById = new Map(especies.map(e => [e.id, e]));
        const productoById = new Map(productosCat.map(p => [p.id, p]));
        const mpById = new Map(lote.productos.map(mp => [mp.id, mp]));
        const palangreByLance = new Map(lote.lancesPalangre.map(p => [p.lanceId, p]));

        const capturasDelDia = lote.lances.flatMap(l => {
            const caps = lote.capturas.filter(c => c.lanceId === l.id);
            const res = calcularCapturas(
                caps.map(c => ({
                    especieId: c.especieId ?? '',
                    tipoDatoCaptura: c.tipoDatoCaptura,
                    datoCapturaX100: c.datoCapturaX100,
                    tipoDatoDescarte: c.tipoDatoDescarte,
                    datoDescarteX100: c.datoDescarteX100,
                    piezas: c.piezas,
                })),
                l.capturaTotalG,
            );
            const pal = palangreByLance.get(l.id);
            const fechaRef = lote.mareaDatos?.tipoArte === 'palangre' && pal?.fechaVirado
                ? fmtFecha(pal.fechaVirado)
                : fmtFecha(l.fecha);
            return caps.map((c, idx) => ({
                fecha: fechaRef,
                especieId: c.especieId ?? '',
                capturaG: res.items[idx]?.capturaG ?? 0,
                descarteG: res.items[idx]?.descarteG ?? 0,
            }));
        });

        const produccionDelDia = lote.producciones.map(p => {
            const mp = mpById.get(p.mareaProductoId);
            return {
                fecha: fmtFecha(p.fecha),
                especieId: mp?.especieId ?? '',
                pesoG: p.pesoG ?? 0,
                factorConversionX100: mp?.factorConversionX100 ?? 100,
            };
        });

        const esPalangre = lote.mareaDatos?.tipoArte === 'palangre';
        const filasBalance = esPalangre
            ? balanceAcumulado(capturasDelDia, produccionDelDia)
            : balanceDiario(
                  capturasDelDia,
                  produccionDelDia,
                  lote.remanentes.map(r => ({
                      fecha: fmtFecha(r.fecha),
                      especieId: r.especieId ?? '',
                      remanenteG: r.remanenteG,
                  })),
              );

        const filasEnriquecidas = filasBalance.map(f => ({
            ...f,
            especieNombre: especieById.get(f.especieId)?.nombreVulgar ?? 'Desconocida',
            nivel: f.hallazgo?.nivel ?? null,
            mensajes: f.hallazgos.map(h => h.mensaje),
        }));

        // Resumen por especie y producto
        const resumenProductos = new Map<string, { especie: string; producto: string; factorX100: number; pesoProductoG: number; pesoVivoG: number }>();
        for (const p of lote.producciones) {
            const mp = mpById.get(p.mareaProductoId);
            const espNom = mp?.especieId ? (especieById.get(mp.especieId)?.nombreVulgar ?? 'Sin especie') : 'Sin especie';
            const prodCod = mp?.productoId ? (productoById.get(mp.productoId)?.codigo ?? 'Sin producto') : 'Sin producto';
            const factor = mp?.factorConversionX100 ?? 100;
            const key = `${espNom}|${prodCod}`;
            const prev = resumenProductos.get(key) ?? { especie: espNom, producto: prodCod, factorX100: factor, pesoProductoG: 0, pesoVivoG: 0 };
            const pesoG = p.pesoG ?? 0;
            prev.pesoProductoG += pesoG;
            prev.pesoVivoG += Math.round((pesoG * factor) / 100);
            resumenProductos.set(key, prev);
        }

        return {
            tipoArte: lote.mareaDatos?.tipoArte ?? 'arrastre',
            balance: filasEnriquecidas,
            resumenProductos: Array.from(resumenProductos.values()),
        };
    }
}
