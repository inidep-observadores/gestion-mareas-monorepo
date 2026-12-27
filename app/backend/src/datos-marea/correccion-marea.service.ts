import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { LoteEstado, Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MareaEstado } from '../mareas/mareas.constants';
import { ConciliacionMareaService } from './conciliacion-marea.service';
import { ValidacionMareaService } from './validacion-marea.service';
import {
    AceptarAdvertenciaDto,
    ActualizarRegistroStagingDto,
    ConvertirDescartesDto,
    CrearRegistroStagingDto,
    DesplazarFechasDto,
    GuardarProduccionDiaDto,
    ReasignarLoteDto,
    RecalcularPesosDto,
    ReemplazarEspecieDto,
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
    frecuenciasDeEjemplares,
    pesoEstimadoG,
} from '../obs-domain';

const ARTES_OBS_META: Record<string, { nombreObs: string; tipoObs: 'arrastre' | 'palangre' | 'poteras'; orden: number }> = {
    [ARTE_FONDO]: { nombreObs: 'Arrastre de fondo', tipoObs: 'arrastre', orden: 1 },
    [ARTE_MEDIA_AGUA]: { nombreObs: 'Arrastre de media agua (pelágica)', tipoObs: 'arrastre', orden: 2 },
    [ARTE_TANGONES]: { nombreObs: 'Arrastre con tangones', tipoObs: 'arrastre', orden: 3 },
    [ARTE_PALANGRE_FONDO]: { nombreObs: 'Palangre de fondo', tipoObs: 'palangre', orden: 4 },
    [ARTE_POTERAS]: { nombreObs: 'Poteras', tipoObs: 'poteras', orden: 5 },
};

const TABLAS_EDITABLES = new Set([
    'imp_mareas_datos',
    'imp_mareas_productos',
    'imp_etapas_observadas',
    'imp_lances',
    'imp_lances_arrastre',
    'imp_lances_palangre',
    'imp_capturas',
    'imp_muestras',
    'imp_muestras_detalle_talla',
    'imp_submuestras',
    'imp_producciones',
    'imp_remanentes_produccion',
    'imp_redes',
    'imp_palangres',
    'imp_fichas_buque',
    'imp_pozos_buque',
    'imp_cajones_buque',
    'imp_informes_marea',
    'imp_notas_bitacora',
]);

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
        private readonly conciliacionService: ConciliacionMareaService,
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
                cambios: {
                    include: { usuario: { select: { id: true, fullName: true } } },
                    orderBy: { fechaHora: 'desc' },
                    take: 200,
                },
                advertenciasAceptadas: true,
                _count: { select: { referenciasPendientes: true } },
            },
        });

        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');

        const [especies, productos, puertos, artesSigma, eqArtes, estadosTiempo, estadosMar, relacionesLargoPeso, validacion] = await Promise.all([
            this.prisma.especie.findMany({ where: { activo: true }, orderBy: { nombreVulgar: 'asc' } }),
            this.prisma.productoPesquero.findMany({ where: { activo: true, OR: [{ mareaId: null }, { mareaId: lote.mareaId }] }, orderBy: { orden: 'asc' } }),
            this.prisma.puerto.findMany({ where: { activo: true }, orderBy: { orden: 'asc' } }),
            this.prisma.artePesca.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
            this.prisma.catalogoEquivalencia.findMany({ where: { entidad: 'arte' } }),
            this.prisma.estadoTiempo.findMany({ orderBy: { codigo: 'asc' } }),
            this.prisma.estadoMar.findMany({ orderBy: { codigo: 'asc' } }),
            this.prisma.relacionLargoPeso.findMany(),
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
            catalogos: { especies, productos, puertos, artes, estadosTiempo, estadosMar, relacionesLargoPeso },
        };
    }

    // =========================================================================
    // EDICIÓN CON AUDITORÍA Y DESHACER (IC-COR-04, IC-COR-05, IC-COR-09)
    // =========================================================================

    private async verificarPermisoEdicion(loteId: string, usuarioId: string) {
        const lote = await this.prisma.loteImportacion.findUnique({ where: { id: loteId } });
        if (!lote) throw new NotFoundException('No se encontró el lote.');
        if (lote.estado === LoteEstado.CONSOLIDADO || lote.estado === LoteEstado.REEMPLAZADO || lote.estado === LoteEstado.DESESTIMADO) {
            throw new ConflictException(`El lote está en estado ${lote.estado} y es de solo lectura.`);
        }
        if (lote.estado === LoteEstado.DELEGADO) {
            throw new ConflictException('El lote está delegado externamente y no puede modificarse.');
        }
        if (lote.usuarioBloqueoId && lote.usuarioBloqueoId !== usuarioId) {
            throw new ForbiddenException('El lote está bloqueado por otro usuario.');
        }
        await this.conciliacionService.exigirConciliada(loteId);
        return lote;
    }

    async actualizarRegistro(loteId: string, dto: ActualizarRegistroStagingDto, usuarioId: string) {
        await this.verificarPermisoEdicion(loteId, usuarioId);

        if (!TABLAS_EDITABLES.has(dto.tabla)) {
            throw new BadRequestException(`La tabla "${dto.tabla}" no admite edición directa.`);
        }

        const campos = Object.entries(dto.cambios);
        if (campos.length === 0) {
            throw new BadRequestException('No se especificaron campos a actualizar.');
        }

        await this.prisma.$transaction(async (tx) => {
            const actual = await this.leerRegistroStaging(tx, dto.tabla, loteId, dto.registroId);
            if (!actual) {
                throw new NotFoundException(`Registro ${dto.registroId} no encontrado en ${dto.tabla}.`);
            }

            const dataUpdate: Record<string, any> = {};
            let artesIdsNuevo: string[] | undefined;
            let frecuenciasNuevas: Array<Record<string, any>> | undefined;
            for (const [campo, nuevoVal] of campos) {
                if (campo === 'loteId' || campo === 'id') continue;
                if (campo === 'lanceId' && dto.tabla !== 'imp_muestras' && dto.tabla !== 'imp_producciones') continue;
                if (dto.tabla === 'imp_mareas_datos' && campo === 'artesIds' && Array.isArray(nuevoVal)) {
                    artesIdsNuevo = nuevoVal;
                    continue;
                }
                if (dto.tabla === 'imp_muestras' && campo === 'frecuencias' && Array.isArray(nuevoVal)) {
                    frecuenciasNuevas = nuevoVal;
                    continue;
                }
                const valAnterior = actual[campo];
                const parsedNuevo = this.normalizarValorFechaSiCorresponde(campo, nuevoVal);
                dataUpdate[campo] = parsedNuevo;

                if (JSON.stringify(valAnterior) !== JSON.stringify(parsedNuevo)) {
                    await tx.importacionCambio.create({
                        data: {
                            loteId,
                            usuarioId,
                            tabla: dto.tabla,
                            registroId: dto.registroId,
                            campo,
                            valorAnterior: (valAnterior ?? null) as Prisma.InputJsonValue,
                            valorNuevo: (parsedNuevo ?? null) as Prisma.InputJsonValue,
                            motivo: dto.motivo ?? null,
                        },
                    });
                }
            }

            if (Object.keys(dataUpdate).length > 0) {
                await this.escribirRegistroStaging(tx, dto.tabla, loteId, dto.registroId, dataUpdate);
            }

            if (dto.tabla === 'imp_mareas_datos' && artesIdsNuevo !== undefined) {
                await tx.impMareaArte.deleteMany({ where: { loteId } });
                for (const arteId of artesIdsNuevo) {
                    await tx.impMareaArte.create({ data: { loteId, arteId } });
                }
            }

            if (dto.tabla === 'imp_muestras' && frecuenciasNuevas !== undefined) {
                await tx.impMuestraDetalleTalla.deleteMany({
                    where: { loteId, muestraId: dto.registroId },
                });
                for (const f of frecuenciasNuevas) {
                    await tx.impMuestraDetalleTalla.create({
                        data: {
                            loteId,
                            id: crypto.randomUUID(),
                            muestraId: dto.registroId,
                            tallaX10: Number(f.tallaX10) || 0,
                            machos: Number(f.machos) || 0,
                            hembras: Number(f.hembras) || 0,
                            indeterminados: Number(f.indeterminados) || 0,
                            langostinoMachosMaduros: Number(f.langostinoMachosMaduros) || 0,
                            langostinoHembrasMaduras: Number(f.langostinoHembrasMaduras) || 0,
                            langostinoHembrasImpregnadas: Number(f.langostinoHembrasImpregnadas) || 0,
                        },
                    });
                }
                await tx.importacionCambio.create({
                    data: {
                        loteId,
                        usuarioId,
                        tabla: 'imp_muestras_detalle_talla',
                        registroId: dto.registroId,
                        campo: '_registro',
                        valorAnterior: Prisma.JsonNull,
                        valorNuevo: { accion: 'SINCRONIZAR_TALLAS', cantidad: frecuenciasNuevas.length } as Prisma.InputJsonValue,
                        motivo: dto.motivo ?? 'Actualización de grilla de tallas',
                    },
                });
            }
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, validacion };
    }

    async guardarProduccionDia(loteId: string, dto: GuardarProduccionDiaDto, usuarioId: string) {
        await this.verificarPermisoEdicion(loteId, usuarioId);
        const fechaDate = new Date(`${dto.fecha.slice(0, 10)}T00:00:00.000Z`);
        const lanceId = dto.lanceId ?? null;

        await this.prisma.$transaction(async (tx) => {
            const etapas = await tx.impEtapaObservada.findMany({
                where: { loteId },
                orderBy: { numero: 'asc' },
            });
            if (etapas.length === 0) {
                throw new BadRequestException('La marea no tiene etapas registradas para asociar la producción.');
            }
            const etapaMatch =
                etapas.find((et) => {
                    const ini = et.fechaZarpada ? et.fechaZarpada.getTime() : 0;
                    const fin = et.fechaArribo ? et.fechaArribo.getTime() : Number.MAX_SAFE_INTEGER;
                    return fechaDate.getTime() >= ini && fechaDate.getTime() <= fin;
                }) ?? etapas[0];

            const existentes = await tx.impProduccion.findMany({
                where: { loteId, fecha: fechaDate, lanceId },
            });
            let maxOrden = await tx.impProduccion.count({ where: { loteId } });

            for (const item of dto.items) {
                const catNorm = item.categoria ? item.categoria.trim() : null;
                const actual = existentes.find(
                    (r) => r.mareaProductoId === item.mareaProductoId && (r.categoria ?? null) === catNorm,
                );
                const vacio = !item.cajas && !item.bolsas && !item.piezas && !item.pesoG;

                if (vacio) {
                    if (actual) {
                        await tx.impProduccion.delete({ where: { loteId_id: { loteId, id: actual.id } } });
                    }
                } else if (actual) {
                    await tx.impProduccion.update({
                        where: { loteId_id: { loteId, id: actual.id } },
                        data: {
                            cajas: item.cajas ?? null,
                            bolsas: item.bolsas ?? null,
                            piezas: item.piezas ?? null,
                            pesoG: item.pesoG ?? null,
                        },
                    });
                } else {
                    maxOrden += 1;
                    await tx.impProduccion.create({
                        data: {
                            loteId,
                            id: crypto.randomUUID(),
                            etapaId: etapaMatch.id,
                            fecha: fechaDate,
                            numeroOrden: maxOrden,
                            mareaProductoId: item.mareaProductoId,
                            categoria: catNorm,
                            cajas: item.cajas ?? null,
                            bolsas: item.bolsas ?? null,
                            piezas: item.piezas ?? null,
                            pesoG: item.pesoG ?? null,
                            lanceId,
                        },
                    });
                }
            }

            await tx.importacionCambio.create({
                data: {
                    loteId,
                    usuarioId,
                    tabla: 'imp_producciones',
                    registroId: etapaMatch.id,
                    campo: '_registro',
                    valorAnterior: Prisma.JsonNull,
                    valorNuevo: { accion: 'PRODUCCION_DIA', fecha: dto.fecha, items: dto.items.length } as Prisma.InputJsonValue,
                    motivo: `Carga diaria de producción (${dto.fecha})`,
                },
            });
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, validacion };
    }

    async crearRegistro(loteId: string, dto: CrearRegistroStagingDto, usuarioId: string) {
        const lote = await this.verificarPermisoEdicion(loteId, usuarioId);
        if (!TABLAS_EDITABLES.has(dto.tabla)) {
            throw new BadRequestException(`La tabla "${dto.tabla}" no admite alta directa.`);
        }

        const idGenerado = crypto.randomUUID();
        const datosNorm: Record<string, any> = {};
        for (const [k, v] of Object.entries(dto.datos)) {
            if (k === 'loteId' || k === 'id') continue;
            datosNorm[k] = this.normalizarValorFechaSiCorresponde(k, v);
        }

        await this.prisma.$transaction(async (tx) => {
            await this.insertarRegistroStaging(tx, dto.tabla, loteId, idGenerado, datosNorm, lote);
            await tx.importacionCambio.create({
                data: {
                    loteId,
                    usuarioId,
                    tabla: dto.tabla,
                    registroId: idGenerado,
                    campo: '_registro',
                    valorAnterior: Prisma.JsonNull,
                    valorNuevo: { accion: 'CREAR', ...dto.datos } as Prisma.InputJsonValue,
                    motivo: dto.motivo ?? 'Alta manual en corrección',
                },
            });
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, id: idGenerado, validacion };
    }

    async eliminarRegistro(loteId: string, tabla: string, registroId: string, usuarioId: string) {
        await this.verificarPermisoEdicion(loteId, usuarioId);
        if (!TABLAS_EDITABLES.has(tabla)) {
            throw new BadRequestException(`La tabla "${tabla}" no admite eliminación directa.`);
        }

        await this.prisma.$transaction(async (tx) => {
            const actual = await this.leerRegistroStaging(tx, tabla, loteId, registroId);
            if (!actual) {
                throw new NotFoundException(`Registro ${registroId} no encontrado en ${tabla}.`);
            }
            await this.borrarRegistroStaging(tx, tabla, loteId, registroId);
            await tx.importacionCambio.create({
                data: {
                    loteId,
                    usuarioId,
                    tabla,
                    registroId,
                    campo: '_registro',
                    valorAnterior: actual as Prisma.InputJsonValue,
                    valorNuevo: { accion: 'ELIMINAR' } as Prisma.InputJsonValue,
                    motivo: 'Eliminación manual en corrección',
                },
            });
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, validacion };
    }

    async deshacerCambio(loteId: string, cambioId: string, usuarioId: string) {
        await this.verificarPermisoEdicion(loteId, usuarioId);

        const cambio = await this.prisma.importacionCambio.findFirst({
            where: { id: cambioId, loteId },
        });
        if (!cambio) throw new NotFoundException('No se encontró el cambio en el historial.');

        const aRevertir = cambio.esAccionMasiva && cambio.loteAccionId
            ? await this.prisma.importacionCambio.findMany({
                  where: { loteId, loteAccionId: cambio.loteAccionId },
                  orderBy: { fechaHora: 'desc' },
              })
            : [cambio];

        await this.prisma.$transaction(async (tx) => {
            for (const item of aRevertir) {
                if (!TABLAS_EDITABLES.has(item.tabla) || item.campo === '_registro') continue;
                const valPrev = this.normalizarValorFechaSiCorresponde(item.campo, item.valorAnterior);
                await this.escribirRegistroStaging(tx, item.tabla, loteId, item.registroId, {
                    [item.campo]: valPrev,
                });
                await tx.importacionCambio.delete({ where: { id: item.id } });
            }
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, validacion };
    }

    // =========================================================================
    // ACEPTACIÓN DE ADVERTENCIAS (IC-COR-07)
    // =========================================================================

    async aceptarAdvertencia(loteId: string, dto: AceptarAdvertenciaDto, usuarioId: string) {
        await this.verificarPermisoEdicion(loteId, usuarioId);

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

    async revocarAdvertenciaAceptada(loteId: string, advertenciaId: string, usuarioId: string) {
        await this.verificarPermisoEdicion(loteId, usuarioId);

        await this.prisma.importacionAdvertenciaAceptada.deleteMany({
            where: { id: advertenciaId, loteId },
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, validacion };
    }

    // =========================================================================
    // ACCIONES MASIVAS Y COMPLEMENTARIAS DE CONTROLMAREAS
    // =========================================================================

    async previsualizarReemplazoEspecie(loteId: string, especieOrigenId: string, especieDestinoId: string) {
        const [capturas, muestras, productos, remanentes, etapas] = await Promise.all([
            this.prisma.impCaptura.findMany({ where: { loteId, especieId: especieOrigenId } }),
            this.prisma.impMuestra.findMany({ where: { loteId, especieId: especieOrigenId } }),
            this.prisma.impMareaProducto.findMany({ where: { loteId, especieId: especieOrigenId } }),
            this.prisma.impRemanenteProduccion.findMany({ where: { loteId, especieId: especieOrigenId } }),
            this.prisma.impEtapaObservada.findMany({ where: { loteId, especieObjetivoId: especieOrigenId } }),
        ]);

        // Detectar conflictos en capturas (mismo lance ya tiene la especieDestinoId)
        const capturasDestino = await this.prisma.impCaptura.findMany({
            where: { loteId, especieId: especieDestinoId },
            select: { lanceId: true },
        });
        const lancesConDestino = new Set(capturasDestino.map(c => c.lanceId));
        const conflictosCaptura = capturas.filter(c => lancesConDestino.has(c.lanceId)).length;

        return {
            afectados: {
                capturas: capturas.length,
                muestras: muestras.length,
                productos: productos.length,
                remanentes: remanentes.length,
                etapas: etapas.length,
            },
            conflictosCaptura,
        };
    }

    async reemplazarEspecie(loteId: string, dto: ReemplazarEspecieDto, usuarioId: string) {
        await this.verificarPermisoEdicion(loteId, usuarioId);
        if (dto.especieOrigenId === dto.especieDestinoId) {
            throw new BadRequestException('La especie de origen y destino no pueden ser iguales.');
        }

        const loteAccionId = crypto.randomUUID();
        const motivo = dto.motivo ?? 'Reemplazo masivo de especie';

        await this.prisma.$transaction(async (tx) => {
            const registrar = async (tabla: string, registroId: string, campo: string) => {
                await tx.importacionCambio.create({
                    data: {
                        loteId,
                        usuarioId,
                        tabla,
                        registroId,
                        campo,
                        valorAnterior: dto.especieOrigenId,
                        valorNuevo: dto.especieDestinoId,
                        motivo,
                        esAccionMasiva: true,
                        loteAccionId,
                    },
                });
            };

            const caps = await tx.impCaptura.findMany({ where: { loteId, especieId: dto.especieOrigenId } });
            for (const c of caps) {
                await tx.impCaptura.update({ where: { loteId_id: { loteId, id: c.id } }, data: { especieId: dto.especieDestinoId } });
                await registrar('imp_capturas', c.id, 'especieId');
            }

            const mues = await tx.impMuestra.findMany({ where: { loteId, especieId: dto.especieOrigenId } });
            for (const m of mues) {
                await tx.impMuestra.update({ where: { loteId_id: { loteId, id: m.id } }, data: { especieId: dto.especieDestinoId } });
                await registrar('imp_muestras', m.id, 'especieId');
            }

            const prods = await tx.impMareaProducto.findMany({ where: { loteId, especieId: dto.especieOrigenId } });
            for (const p of prods) {
                await tx.impMareaProducto.update({ where: { loteId_id: { loteId, id: p.id } }, data: { especieId: dto.especieDestinoId } });
                await registrar('imp_mareas_productos', p.id, 'especieId');
            }

            const rems = await tx.impRemanenteProduccion.findMany({ where: { loteId, especieId: dto.especieOrigenId } });
            for (const r of rems) {
                await tx.impRemanenteProduccion.update({ where: { loteId_id: { loteId, id: r.id } }, data: { especieId: dto.especieDestinoId } });
                await registrar('imp_remanentes_produccion', r.id, 'especieId');
            }

            const etps = await tx.impEtapaObservada.findMany({ where: { loteId, especieObjetivoId: dto.especieOrigenId } });
            for (const et of etps) {
                await tx.impEtapaObservada.update({ where: { loteId_id: { loteId, id: et.id } }, data: { especieObjetivoId: dto.especieDestinoId } });
                await registrar('imp_etapas_observadas', et.id, 'especieObjetivoId');
            }
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, loteAccionId, validacion };
    }

    async recalcularPesosMuestras(loteId: string, dto: RecalcularPesosDto, usuarioId: string) {
        if (dto.aplicarCambios) {
            await this.verificarPermisoEdicion(loteId, usuarioId);
        }

        const muestras = await this.prisma.impMuestra.findMany({
            where: { loteId, ...(dto.muestraId ? { id: dto.muestraId } : {}) },
        });
        const [especies, relaciones, tallas, submuestras] = await Promise.all([
            this.prisma.especie.findMany({ select: { id: true, codigoInidep: true, nombreVulgar: true } }),
            this.prisma.relacionLargoPeso.findMany(),
            this.prisma.impMuestraDetalleTalla.findMany({ where: { loteId } }),
            this.prisma.impSubmuestra.findMany({ where: { loteId } }),
        ]);

        const especieById = new Map(especies.map(e => [e.id, e]));
        const propuestas: Array<{
            muestraId: string;
            especie: string;
            pesoActualG: number | null;
            pesoEstimadoG: number | null;
            regeneraFrecuencias: boolean;
        }> = [];

        const loteAccionId = crypto.randomUUID();

        await this.prisma.$transaction(async (tx) => {
            for (const m of muestras) {
                const esp = m.especieId ? especieById.get(m.especieId) : undefined;
                const freqs = tallas.filter(t => t.muestraId === m.id);
                const ejems = submuestras.filter(s => s.muestraId === m.id);

                let freqsParaCalculo = freqs;
                let regeneraFrecuencias = false;
                if (m.cargaPorEjemplares && ejems.length > 0) {
                    const generadas = frecuenciasDeEjemplares(
                        ejems.map(e => ({
                            largoTotalMm: e.largoTotalMm,
                            largoEstandarMm: e.largoEstandarMm,
                            sexo: e.sexo,
                            estadio: e.estadio,
                        })),
                        {
                            unidadTalla: m.unidadTalla as 'mm' | 'cm',
                            modoMedicion: m.modoMedicion,
                            intervaloX10: m.intervaloX10,
                            discriminaSexo: m.discriminaSexo,
                            conEstadio: m.conEstadio,
                        },
                    );
                    regeneraFrecuencias = true;
                    freqsParaCalculo = generadas.frecuencias.map((f, idx) => ({
                        loteId,
                        id: `${m.id}-${idx}`,
                        muestraId: m.id,
                        tallaX10: f.tallaX10,
                        machos: f.machos,
                        hembras: f.hembras,
                        indeterminados: f.indeterminados,
                        langostinoMachosMaduros: 0,
                        langostinoHembrasMaduras: 0,
                        langostinoHembrasImpregnadas: 0,
                    }));
                }

                const rlp = esp?.codigoInidep
                    ? relaciones
                          .filter(r => r.codigoEspecie === esp.codigoInidep)
                          .map(r => ({
                              sexo: r.sexo,
                              paramA: r.paramA,
                              paramB: r.paramB,
                              tipoMedida: r.tipoMedida,
                          }))
                    : [];

                const pesoEst = rlp.length > 0 ? pesoEstimadoG(freqsParaCalculo, rlp, m.unidadTalla as 'mm' | 'cm') : null;

                propuestas.push({
                    muestraId: m.id,
                    especie: esp?.nombreVulgar ?? 'Sin especie',
                    pesoActualG: m.pesoMuestraG,
                    pesoEstimadoG: pesoEst,
                    regeneraFrecuencias,
                });

                if (dto.aplicarCambios && pesoEst !== null && pesoEst !== m.pesoMuestraG) {
                    await tx.impMuestra.update({
                        where: { loteId_id: { loteId, id: m.id } },
                        data: { pesoMuestraG: pesoEst },
                    });
                    await tx.importacionCambio.create({
                        data: {
                            loteId,
                            usuarioId,
                            tabla: 'imp_muestras',
                            registroId: m.id,
                            campo: 'pesoMuestraG',
                            valorAnterior: m.pesoMuestraG,
                            valorNuevo: pesoEst,
                            motivo: 'Recálculo alométrico de peso de muestra',
                            esAccionMasiva: true,
                            loteAccionId,
                        },
                    });
                }
            }
        });

        const validacion = dto.aplicarCambios ? await this.validacionService.validarLote(loteId) : undefined;
        return { ok: true, propuestas, validacion };
    }

    async convertirDescartes(loteId: string, dto: ConvertirDescartesDto, usuarioId: string) {
        await this.verificarPermisoEdicion(loteId, usuarioId);
        const loteAccionId = crypto.randomUUID();
        const motivo = dto.motivo ?? `Conversión masiva de descartes a ${dto.tipoDestino === 0 ? 'kg' : '%'}`;

        await this.prisma.$transaction(async (tx) => {
            const lances = await tx.impLance.findMany({
                where: { loteId, id: { in: dto.lanceIds } },
            });

            for (const lance of lances) {
                const caps = await tx.impCaptura.findMany({
                    where: { loteId, lanceId: lance.id },
                    orderBy: { numeroOrden: 'asc' },
                });
                const calc = calcularCapturas(
                    caps.map(c => ({
                        especieId: c.especieId ?? '',
                        tipoDatoCaptura: c.tipoDatoCaptura,
                        datoCapturaX100: c.datoCapturaX100,
                        tipoDatoDescarte: c.tipoDatoDescarte,
                        datoDescarteX100: c.datoDescarteX100,
                        piezas: c.piezas,
                    })),
                    lance.capturaTotalG,
                );

                for (let i = 0; i < caps.length; i++) {
                    const cap = caps[i];
                    const itemCalc = calc.items[i];
                    if (cap.tipoDatoDescarte === dto.tipoDestino) continue;

                    const nuevoDato =
                        dto.tipoDestino === 0
                            ? Math.round((itemCalc.descarteG ?? 0) / 10) // gramos -> kg x100
                            : (itemCalc.descartePorcentajeX100 ?? 0);

                    await tx.impCaptura.update({
                        where: { loteId_id: { loteId, id: cap.id } },
                        data: { tipoDatoDescarte: dto.tipoDestino, datoDescarteX100: nuevoDato },
                    });

                    await tx.importacionCambio.create({
                        data: {
                            loteId,
                            usuarioId,
                            tabla: 'imp_capturas',
                            registroId: cap.id,
                            campo: 'datoDescarteX100',
                            valorAnterior: cap.datoDescarteX100,
                            valorNuevo: nuevoDato,
                            motivo,
                            esAccionMasiva: true,
                            loteAccionId,
                        },
                    });
                }
            }
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, loteAccionId, validacion };
    }

    async desplazarFechasLances(loteId: string, dto: DesplazarFechasDto, usuarioId: string) {
        await this.verificarPermisoEdicion(loteId, usuarioId);
        const loteAccionId = crypto.randomUUID();
        const msDelta = dto.diasDelta * 86_400_000;

        await this.prisma.$transaction(async (tx) => {
            const lances = await tx.impLance.findMany({
                where: {
                    loteId,
                    nroLance: { gte: dto.nroLanceDesde, lte: dto.nroLanceHasta },
                },
            });

            for (const l of lances) {
                const nuevaFecha = l.fecha ? new Date(l.fecha.getTime() + msDelta) : null;
                const nuevaFechaFin = l.fechaFin ? new Date(l.fechaFin.getTime() + msDelta) : null;

                await tx.impLance.update({
                    where: { loteId_id: { loteId, id: l.id } },
                    data: { fecha: nuevaFecha, fechaFin: nuevaFechaFin },
                });

                await tx.importacionCambio.create({
                    data: {
                        loteId,
                        usuarioId,
                        tabla: 'imp_lances',
                        registroId: l.id,
                        campo: 'fecha',
                        valorAnterior: fmtFecha(l.fecha),
                        valorNuevo: fmtFecha(nuevaFecha),
                        motivo: dto.motivo ?? `Desplazamiento de ${dto.diasDelta} días`,
                        esAccionMasiva: true,
                        loteAccionId,
                    },
                });
            }
        });

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, loteAccionId, validacion };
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

    // =========================================================================
    // HELPERS DE ACCESO GENÉRICO A TABLAS STAGING
    // =========================================================================

    private normalizarValorFechaSiCorresponde(campo: string, valor: any): any {
        if (valor === null || valor === undefined) return valor;
        if (
            typeof valor === 'string' &&
            (campo === 'fecha' || campo === 'fechaFin' || campo === 'fechaZarpada' || campo === 'fechaArribo' || campo === 'fechaInicio' || campo === 'fechaFinFilado' || campo === 'fechaVirado')
        ) {
            return new Date(`${valor.slice(0, 10)}T00:00:00.000Z`);
        }
        return valor;
    }

    private async leerRegistroStaging(tx: Prisma.TransactionClient, tabla: string, loteId: string, registroId: string): Promise<any> {
        switch (tabla) {
            case 'imp_mareas_datos': return tx.impMareaDatos.findUnique({ where: { loteId } });
            case 'imp_mareas_productos': return tx.impMareaProducto.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_etapas_observadas': return tx.impEtapaObservada.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_lances': return tx.impLance.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_lances_arrastre': return tx.impLanceArrastre.findUnique({ where: { loteId_lanceId: { loteId, lanceId: registroId } } });
            case 'imp_lances_palangre': return tx.impLancePalangre.findUnique({ where: { loteId_lanceId: { loteId, lanceId: registroId } } });
            case 'imp_capturas': return tx.impCaptura.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_muestras': return tx.impMuestra.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_muestras_detalle_talla': return tx.impMuestraDetalleTalla.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_submuestras': return tx.impSubmuestra.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_producciones': return tx.impProduccion.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_remanentes_produccion': return tx.impRemanenteProduccion.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_redes': return tx.impRed.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_palangres': return tx.impPalangre.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_fichas_buque': return tx.impFichaBuque.findUnique({ where: { loteId } });
            case 'imp_pozos_buque': return tx.impPozoBuque.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_cajones_buque': return tx.impCajonBuque.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_informes_marea': return tx.impInformeMarea.findUnique({ where: { loteId } });
            case 'imp_notas_bitacora': return tx.impNotaBitacora.findUnique({ where: { loteId_id: { loteId, id: registroId } } });
            default: return null;
        }
    }

    private async escribirRegistroStaging(tx: Prisma.TransactionClient, tabla: string, loteId: string, registroId: string, data: Record<string, any>) {
        switch (tabla) {
            case 'imp_mareas_datos': return tx.impMareaDatos.update({ where: { loteId }, data });
            case 'imp_mareas_productos': return tx.impMareaProducto.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_etapas_observadas': return tx.impEtapaObservada.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_lances': return tx.impLance.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_lances_arrastre': return tx.impLanceArrastre.update({ where: { loteId_lanceId: { loteId, lanceId: registroId } }, data });
            case 'imp_lances_palangre': return tx.impLancePalangre.update({ where: { loteId_lanceId: { loteId, lanceId: registroId } }, data });
            case 'imp_capturas': return tx.impCaptura.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_muestras': return tx.impMuestra.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_muestras_detalle_talla': return tx.impMuestraDetalleTalla.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_submuestras': return tx.impSubmuestra.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_producciones': return tx.impProduccion.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_remanentes_produccion': return tx.impRemanenteProduccion.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_redes': return tx.impRed.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_palangres': return tx.impPalangre.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_fichas_buque': return tx.impFichaBuque.update({ where: { loteId }, data });
            case 'imp_pozos_buque': return tx.impPozoBuque.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_cajones_buque': return tx.impCajonBuque.update({ where: { loteId_id: { loteId, id: registroId } }, data });
            case 'imp_informes_marea': return tx.impInformeMarea.update({ where: { loteId }, data });
            case 'imp_notas_bitacora': return tx.impNotaBitacora.update({ where: { loteId_id: { loteId, id: registroId } }, data });
        }
    }

    private async insertarRegistroStaging(
        tx: Prisma.TransactionClient,
        tabla: string,
        loteId: string,
        id: string,
        data: Record<string, any>,
        lote: { id: string },
    ) {
        switch (tabla) {
            case 'imp_mareas_productos':
                return tx.impMareaProducto.create({ data: { loteId, id, ...data } as any });
            case 'imp_etapas_observadas':
                return tx.impEtapaObservada.create({ data: { loteId, id, ...data } as any });
            case 'imp_lances': {
                const { arrastre, palangre, ...lanceData } = data;
                const created = await tx.impLance.create({ data: { loteId, id, ...lanceData } as any });
                const mareaDatos = await tx.impMareaDatos.findUnique({ where: { loteId } });
                if (arrastre || mareaDatos?.tipoArte !== 'palangre') {
                    await tx.impLanceArrastre.create({ data: { loteId, lanceId: id, ...(arrastre ?? {}) } as any });
                }
                if (palangre || mareaDatos?.tipoArte === 'palangre') {
                    await tx.impLancePalangre.create({ data: { loteId, lanceId: id, ...(palangre ?? {}) } as any });
                }
                return created;
            }
            case 'imp_capturas':
                return tx.impCaptura.create({ data: { loteId, id, ...data } as any });
            case 'imp_muestras':
                return tx.impMuestra.create({ data: { loteId, id, ...data } as any });
            case 'imp_muestras_detalle_talla':
                return tx.impMuestraDetalleTalla.create({ data: { loteId, id, ...data } as any });
            case 'imp_submuestras':
                return tx.impSubmuestra.create({ data: { loteId, id, ...data } as any });
            case 'imp_producciones': {
                let etapaId = data.etapaId;
                if (!etapaId) {
                    const etapas = await tx.impEtapaObservada.findMany({ where: { loteId }, orderBy: { numero: 'asc' } });
                    if (etapas.length === 0) {
                        throw new BadRequestException('La marea no tiene etapas para asociar la producción.');
                    }
                    const fTime = data.fecha instanceof Date ? data.fecha.getTime() : 0;
                    const match = etapas.find((et) => {
                        const ini = et.fechaZarpada ? et.fechaZarpada.getTime() : 0;
                        const fin = et.fechaArribo ? et.fechaArribo.getTime() : Number.MAX_SAFE_INTEGER;
                        return fTime >= ini && fTime <= fin;
                    });
                    etapaId = (match ?? etapas[0]).id;
                }
                return tx.impProduccion.create({ data: { loteId, id, ...data, etapaId } as any });
            }
            case 'imp_remanentes_produccion':
                return tx.impRemanenteProduccion.create({ data: { loteId, id, ...data } as any });
            case 'imp_redes':
                return tx.impRed.create({ data: { loteId, id, ...data } as any });
            case 'imp_palangres':
                return tx.impPalangre.create({ data: { loteId, id, ...data } as any });
            case 'imp_pozos_buque':
                return tx.impPozoBuque.create({ data: { loteId, id, ...data } as any });
            case 'imp_cajones_buque':
                return tx.impCajonBuque.create({ data: { loteId, id, ...data } as any });
            case 'imp_notas_bitacora':
                return tx.impNotaBitacora.create({ data: { loteId, id, ...data } as any });
            case 'imp_fichas_buque':
                return tx.impFichaBuque.upsert({ where: { loteId }, create: { loteId, ...data } as any, update: data as any });
            case 'imp_informes_marea':
                return tx.impInformeMarea.upsert({ where: { loteId }, create: { loteId, ...data } as any, update: data as any });
            default:
                void lote;
                throw new BadRequestException(`No se admite alta directa en "${tabla}".`);
        }
    }

    private async borrarRegistroStaging(tx: Prisma.TransactionClient, tabla: string, loteId: string, registroId: string) {
        switch (tabla) {
            case 'imp_mareas_productos':
                return tx.impMareaProducto.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_etapas_observadas':
                return tx.impEtapaObservada.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_lances': {
                const muestras = await tx.impMuestra.findMany({ where: { loteId, lanceId: registroId }, select: { id: true } });
                const muestraIds = muestras.map(m => m.id);
                if (muestraIds.length > 0) {
                    const ejems = await tx.impSubmuestra.findMany({ where: { loteId, muestraId: { in: muestraIds } }, select: { id: true } });
                    const ejemIds = ejems.map(e => e.id);
                    if (ejemIds.length > 0) {
                        await tx.impItemContenidoGastrico.deleteMany({ where: { loteId, ejemplarId: { in: ejemIds } } });
                    }
                    await tx.impSubmuestra.deleteMany({ where: { loteId, muestraId: { in: muestraIds } } });
                    await tx.impMuestraDetalleTalla.deleteMany({ where: { loteId, muestraId: { in: muestraIds } } });
                    await tx.impMuestraDetalleEstadio.deleteMany({ where: { loteId, muestraId: { in: muestraIds } } });
                    await tx.impMuestra.deleteMany({ where: { loteId, id: { in: muestraIds } } });
                }
                await tx.impCaptura.deleteMany({ where: { loteId, lanceId: registroId } });
                await tx.impLanceArrastre.deleteMany({ where: { loteId, lanceId: registroId } });
                await tx.impLancePalangre.deleteMany({ where: { loteId, lanceId: registroId } });
                return tx.impLance.delete({ where: { loteId_id: { loteId, id: registroId } } });
            }
            case 'imp_capturas':
                return tx.impCaptura.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_muestras': {
                const ejems = await tx.impSubmuestra.findMany({ where: { loteId, muestraId: registroId }, select: { id: true } });
                const ejemIds = ejems.map(e => e.id);
                if (ejemIds.length > 0) {
                    await tx.impItemContenidoGastrico.deleteMany({ where: { loteId, ejemplarId: { in: ejemIds } } });
                }
                await tx.impSubmuestra.deleteMany({ where: { loteId, muestraId: registroId } });
                await tx.impMuestraDetalleTalla.deleteMany({ where: { loteId, muestraId: registroId } });
                await tx.impMuestraDetalleEstadio.deleteMany({ where: { loteId, muestraId: registroId } });
                return tx.impMuestra.delete({ where: { loteId_id: { loteId, id: registroId } } });
            }
            case 'imp_muestras_detalle_talla':
                return tx.impMuestraDetalleTalla.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_submuestras':
                await tx.impItemContenidoGastrico.deleteMany({ where: { loteId, ejemplarId: registroId } });
                return tx.impSubmuestra.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_producciones':
                return tx.impProduccion.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_remanentes_produccion':
                return tx.impRemanenteProduccion.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_redes':
                return tx.impRed.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_palangres':
                return tx.impPalangre.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_pozos_buque':
                return tx.impPozoBuque.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_cajones_buque':
                return tx.impCajonBuque.delete({ where: { loteId_id: { loteId, id: registroId } } });
            case 'imp_notas_bitacora':
                return tx.impNotaBitacora.delete({ where: { loteId_id: { loteId, id: registroId } } });
            default:
                throw new BadRequestException(`No se admite eliminación directa en "${tabla}".`);
        }
    }
}
