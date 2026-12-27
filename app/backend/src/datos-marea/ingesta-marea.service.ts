import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { LoteEstado, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MareaEstado } from '../mareas/mareas.constants';
import { ValidacionMareaService } from './validacion-marea.service';
import { ConciliacionMareaService, esElMismoBuque } from './conciliacion-marea.service';
import { ImportarMareaOpcionesDto } from './dto/importar-marea.dto';
import { ArchivoMarea, CLAVE_DEL_ARCHIVO, CatalogosDelLote, leerArchivoDeMarea } from './archivo-marea';
import { EntidadCatalogo, nombreDelegado, volcarMarea } from './volcado-marea';
import { calcularCurvas } from './curva-largo-peso';
import { CODIGO_ILLEX } from '../obs-domain/calamar';

export interface ResumenIngesta {
    etapas: number;
    lances: number;
    capturas: number;
    muestras: number;
    ejemplares: number;
    producciones: number;
    jornadasSinPesca: number;
    productosPropios: number;
    errores: number;
    advertencias: number;
}

export interface ResultadoIngestaMarea {
    requiereConfirmacionCabecera?: boolean;
    diferenciasCabecera?: string[];
    requiereConfirmacionReemplazo?: boolean;
    loteAnteriorId?: string;
    loteId?: string;
    resumen?: ResumenIngesta;
    /** Elementos de catálogo que el usuario debe conciliar antes de corregir. */
    pendientesConciliacion?: number;
}

const ESTADOS_VIGENTES = [LoteEstado.RECIBIDO, LoteEstado.EN_CORRECCION, LoteEstado.DELEGADO, LoteEstado.CONSOLIDADO];

@Injectable()
export class IngestaMareaService {
    private readonly logger = new Logger(IngestaMareaService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly validacionService: ValidacionMareaService,
        private readonly conciliacionService: ConciliacionMareaService,
        private readonly config: ConfigService,
    ) {}

    /**
     * Recepción de un archivo de OBS 2027 hacia el área de trabajo (`import.*`) de una marea existente.
     * Nada se guarda, ni en disco ni en la base, hasta comprobar que el archivo es auténtico y está completo.
     */
    async importarArchivo(
        mareaId: string,
        file: { buffer: Buffer; originalname: string; size: number },
        usuarioId: string,
        opciones: ImportarMareaOpcionesDto,
    ): Promise<ResultadoIngestaMarea> {
        const marea = await this.prisma.marea.findUnique({
            where: { id: mareaId },
            include: {
                buque: true,
                estadoActual: true,
                lotesImportacion: { where: { estado: { in: ESTADOS_VIGENTES } }, orderBy: { creadoEn: 'desc' } },
            },
        });
        if (!marea) throw new NotFoundException('La marea indicada no existe en SIGMA.');

        const data = leerArchivoDeMarea(file.buffer, this.config.get<string>('OBS2027_CLAVE_FIRMA'));

        // IC-REC-04: el mismo archivo no se recibe dos veces, salvo que aquella entrega ya no esté vigente
        const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
        if (marea.lotesImportacion.some((l) => l.sha256 === sha256)) {
            throw new ConflictException('Este archivo ya fue recibido para esta marea y sigue vigente.');
        }

        // IC-REC-08: No reemplazar un lote consolidado sin reabrir la corrección
        if (marea.lotesImportacion.some((l) => l.estado === LoteEstado.CONSOLIDADO)) {
            throw new ConflictException('La marea ya posee un lote consolidado. Debe reabrir la corrección antes de recibir una nueva entrega.');
        }

        // IC-REC-03: Comparar año, número y buque con la marea de SIGMA
        const diferenciasCabecera = this.compararCabecera(data, marea);
        if (diferenciasCabecera.length > 0) {
            if (!opciones.confirmarDiferenciaCabecera) return { requiereConfirmacionCabecera: true, diferenciasCabecera };
            if (!opciones.motivoDiferenciaCabecera?.trim()) {
                throw new BadRequestException('Indique el motivo por el que el archivo no coincide con la marea.');
            }
        }

        // IC-REC-07: Advertir reemplazo si ya existe lote activo en trabajo
        const [loteActivo] = marea.lotesImportacion;
        if (loteActivo && !opciones.confirmarReemplazo) {
            return { requiereConfirmacionReemplazo: true, loteAnteriorId: loteActivo.id };
        }

        // IC-REC-05: Resolver catálogos contra SIGMA
        const equivalencias = await this.conciliacionService.resolverCatalogos(data.catalogos);

        // Guardar archivo original en disco sin modificar
        const dirDestino = path.join(process.cwd(), 'uploads', 'mareas', mareaId);
        fs.mkdirSync(dirDestino, { recursive: true });
        const rutaArchivo = path.join(dirDestino, `${Date.now()}_${path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_')}`);
        fs.writeFileSync(rutaArchivo, file.buffer);

        const volcar = async (tx: Prisma.TransactionClient) => {
            // Todo lo vigente queda en el historial: con lotes reabiertos podría haber más de uno
            await tx.loteImportacion.updateMany({
                where: { mareaId, estado: { in: ESTADOS_VIGENTES } },
                data: { estado: LoteEstado.REEMPLAZADO },
            });

            // Los productos que creó el observador pertenecen a la marea: no se concilian
            const propios = data.catalogos.productos.filter((p) => p.propio);
            for (const { id, codigo, descripcion, orden } of propios) {
                const producto =
                    (await tx.productoPesquero.findFirst({ where: { codigo, mareaId } })) ??
                    (await tx.productoPesquero.create({ data: { codigo, descripcion, orden, propio: true, mareaId } }));
                equivalencias.producto.set(id, producto.id);
            }

            // Con qué se correspondió cada fila: las equivalencias generales pueden cambiar y la marea tiene que volver igual
            const catalogosDelLote: CatalogosDelLote = { ...data.catalogos };
            for (const [entidad, clave] of Object.entries(CLAVE_DEL_ARCHIVO) as [EntidadCatalogo, keyof CatalogosDelLote][]) {
                catalogosDelLote[clave] = data.catalogos[clave].map((f) => ({ ...f, sigmaId: equivalencias[entidad].get(f.id) ?? null }));
            }

            const archivo = await tx.mareaArchivo.create({
                data: {
                    mareaId,
                    tipoArchivo: 'OBS2027_MAREA_JSON',
                    formato: data.formato,
                    version: String(data.version),
                    rutaArchivo,
                    usuarioSubioId: usuarioId,
                    descripcion: `Archivo OBS 2027 (${file.originalname})`,
                    metadata: {
                        sha256,
                        sizeBytes: file.size,
                        generado: data.generado,
                        aplicacion: data.aplicacion,
                    } as Prisma.InputJsonValue,
                },
            });

            const lote = await tx.loteImportacion.create({
                data: {
                    mareaId,
                    archivoId: archivo.id,
                    sha256,
                    nombreArchivo: file.originalname,
                    formato: data.formato,
                    versionFormato: data.version,
                    versionApp: data.aplicacion.version,
                    generadoEn: new Date(data.generado),
                    estado: marea.estadoActual.codigo === MareaEstado.EN_CORRECCION ? LoteEstado.EN_CORRECCION : LoteEstado.RECIBIDO,
                    motivoDiferenciaCabecera: diferenciasCabecera.length ? opciones.motivoDiferenciaCabecera!.trim() : null,
                    catalogosOriginales: catalogosDelLote as Prisma.InputJsonValue,
                    obsMareaId: data.marea.id,
                    especiesFrecuentes: data.marea.especiesFrecuentes ?? [],
                },
            });

            const { filas, pendientes } = volcarMarea(data.marea, lote.id, equivalencias);
            // La curva largo-peso del calamar se ajusta una vez, con la marea como llega (curva-largo-peso.ts)
            const illex = await tx.especie.findFirst({ where: { codigoInidep: CODIGO_ILLEX }, select: { id: true } });
            const datos = (filas.get('ImpMareaDatos') as any[] | undefined)?.[0];
            if (illex && datos) {
                const catalogo = await tx.relacionLargoPeso.findMany({ where: { codigoEspecie: CODIGO_ILLEX } });
                const curvas = calcularCurvas((modelo) => ((filas as Map<string, any[]>).get(modelo) ?? []), illex.id, catalogo);
                if (curvas) datos.curvasLargoPeso = JSON.stringify(curvas);
            }
            for (const [modelo, registros] of filas) {
                await (tx as any)[nombreDelegado(modelo)].createMany({ data: registros });
            }
            await tx.impReferenciaPendiente.createMany({ data: pendientes.map((p) => ({ ...p, loteId: lote.id })) });

            // Sincronización con estado de Marea en SIGMA
            if (marea.estadoActual.codigo === MareaEstado.ESPERANDO_ENTREGA) {
                const estadoRecibida = await tx.estadoMarea.findUnique({
                    where: { codigo: MareaEstado.ENTREGADA_RECIBIDA },
                });
                if (estadoRecibida) {
                    await tx.marea.update({
                        where: { id: mareaId },
                        data: { estadoActualId: estadoRecibida.id },
                    });
                    await tx.mareaMovimiento.create({
                        data: {
                            mareaId,
                            fechaHora: new Date(),
                            tipoEvento: 'RECIBIR_DATOS',
                            usuarioId,
                            estadoDesdeId: marea.estadoActualId,
                            estadoHastaId: estadoRecibida.id,
                            detalle: `Recepción automática de archivo OBS 2027 (${file.originalname}).`,
                        },
                    });
                }
            } else {
                await tx.mareaMovimiento.create({
                    data: {
                        mareaId,
                        fechaHora: new Date(),
                        tipoEvento: 'IMPORTACION_OBS2027',
                        usuarioId,
                        estadoDesdeId: marea.estadoActualId,
                        estadoHastaId: marea.estadoActualId,
                        detalle: `Importación de archivo OBS 2027 (${file.originalname}) al área de trabajo.`,
                    },
                });
            }

            const contar = (modelo: Prisma.ModelName) => filas.get(modelo)?.length ?? 0;
            return {
                loteId: lote.id,
                pendientes: new Set(pendientes.map((p) => `${p.entidad}:${p.obsUuid}`)).size,
                conteo: {
                    etapas: contar('ImpEtapaObservada'),
                    lances: contar('ImpLance'),
                    capturas: contar('ImpCaptura'),
                    muestras: contar('ImpMuestra'),
                    ejemplares: contar('ImpSubmuestra'),
                    producciones: contar('ImpProduccion'),
                    jornadasSinPesca: contar('ImpJornadaSinPesca'),
                    productosPropios: propios.length,
                },
            };
        };

        let resultado: Awaited<ReturnType<typeof volcar>>;
        try {
            resultado = await this.prisma.$transaction(volcar, { timeout: 120_000, maxWait: 10_000 });
        } catch (error) {
            fs.rmSync(rutaArchivo, { force: true });
            throw error;
        }
        const { loteId, conteo, pendientes } = resultado;

        // Las reglas de negocio no bloquean la recepción
        const validacion = await this.validacionService.validarLote(loteId);
        const resumen: ResumenIngesta = {
            ...conteo,
            errores: validacion.resumen.totalErrores,
            advertencias: validacion.resumen.totalAdvertencias,
        };
        await this.prisma.loteImportacion.update({
            where: { id: loteId },
            data: { resumenIngesta: resumen as unknown as Prisma.InputJsonValue },
        });

        this.logger.log(`Lote ${loteId} importado para marea ${mareaId}: ${conteo.lances} lances, ${pendientes} pendientes de conciliar.`);
        return { loteId, resumen, pendientesConciliacion: pendientes };
    }

    private compararCabecera(
        { catalogos, marea: recibida }: ArchivoMarea,
        marea: { anioMarea: number; nroMarea: number; buque: { matricula: string | null; nombreBuque: string } },
    ): string[] {
        const diferencias: string[] = [];
        if (recibida.anioInidep !== marea.anioMarea) {
            diferencias.push(`Año: el archivo dice ${recibida.anioInidep} y SIGMA, ${marea.anioMarea}`);
        }
        if (recibida.numeroInidep !== marea.nroMarea) {
            diferencias.push(`Número de marea: el archivo dice ${recibida.numeroInidep} y SIGMA, ${marea.nroMarea}`);
        }
        // El catálogo puede traer más de un buque: el de la marea es el que ella indica
        const buque = catalogos.buques.find((b) => b.id === recibida.buqueId);
        if (!esElMismoBuque(buque, marea.buque)) {
            diferencias.push(
                `Buque: el archivo dice ${buque.nombre} (${buque.matricula ?? 'sin matrícula'}) y SIGMA, ${marea.buque.nombreBuque} (${marea.buque.matricula ?? 'sin matrícula'})`,
            );
        }
        return diferencias;
    }

    async listarLotes(estado?: LoteEstado) {
        return this.prisma.loteImportacion.findMany({
            where: estado ? { estado } : undefined,
            include: {
                marea: {
                    select: {
                        id: true,
                        anioMarea: true,
                        nroMarea: true,
                        tipoMarea: true,
                        buque: { select: { id: true, nombreBuque: true, matricula: true } },
                        estadoActual: { select: { codigo: true, nombre: true } },
                    },
                },
                usuarioBloqueo: { select: { id: true, fullName: true, email: true } },
                consolidadoPor: { select: { id: true, fullName: true } },
                _count: { select: { referenciasPendientes: true } },
            },
            orderBy: { creadoEn: 'desc' },
        });
    }

    async obtenerLoteActivoPorMarea(mareaId: string) {
        const lote = await this.prisma.loteImportacion.findFirst({
            where: {
                mareaId,
                estado: { in: [LoteEstado.RECIBIDO, LoteEstado.EN_CORRECCION, LoteEstado.DELEGADO, LoteEstado.CONSOLIDADO] },
            },
            include: {
                usuarioBloqueo: { select: { id: true, fullName: true, email: true } },
                consolidadoPor: { select: { id: true, fullName: true } },
                mareaDatos: true,
            },
            orderBy: { creadoEn: 'desc' },
        });
        if (!lote) return null;

        const validacion = await this.validacionService.validarLote(lote.id);
        return { lote, validacion };
    }
}
