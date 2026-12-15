import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { LoteEstado, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MareaEstado } from '../mareas/mareas.constants';
import { ValidacionMareaService, ResultadoValidacionLote } from './validacion-marea.service';
import { ConciliarCatalogosDto, ImportarMareaOpcionesDto } from './dto/importar-marea.dto';

export interface ItemPendienteConciliacion {
    entidad: 'especie' | 'buque' | 'puerto' | 'arte' | 'producto';
    obsUuid: string;
    descripcion: string;
    claveSugerida?: string | null;
}

export interface ResultadoIngestaMarea {
    requiereConfirmacionCabecera?: boolean;
    diferenciasCabecera?: string[];
    requiereConfirmacionReemplazo?: boolean;
    loteAnteriorId?: string;
    loteId?: string;
    archivoId?: string;
    sha256?: string;
    resumen?: {
        etapas: number;
        lances: number;
        especies: number;
        muestras: number;
        ejemplares: number;
        producciones: number;
        errores: number;
        advertencias: number;
    };
    pendientesConciliacion?: ItemPendienteConciliacion[];
    validacion?: ResultadoValidacionLote;
}

function normalizarTexto(val?: string | null): string {
    if (!val) return '';
    return val
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function parseFechaDate(str: string | null | undefined): Date | null {
    if (!str) return null;
    return new Date(`${str.slice(0, 10)}T00:00:00.000Z`);
}

@Injectable()
export class IngestaMareaService {
    private readonly logger = new Logger(IngestaMareaService.name);
    private readonly validateV1: ReturnType<Ajv2020['compile']>;

    constructor(
        private readonly prisma: PrismaService,
        private readonly validacionService: ValidacionMareaService,
    ) {
        const distPath = path.join(__dirname, 'schemas', 'marea.v1.schema.json');
        const srcPath = path.join(process.cwd(), 'src', 'datos-marea', 'schemas', 'marea.v1.schema.json');
        const schemaPath = fs.existsSync(distPath) ? distPath : srcPath;
        const schemaRaw = fs.readFileSync(schemaPath, 'utf-8');
        const schema = JSON.parse(schemaRaw);
        const ajv = new Ajv2020({ allErrors: true, strict: false });
        addFormats(ajv);
        this.validateV1 = ajv.compile(schema);
    }

    /**
     * Niveles 1 a 3 de validación del archivo JSON (sin acceso a DB).
     */
    validarEstructuraYReferencias(buffer: Buffer): any {
        // Nivel 1: JSON válido, formato y versión conocidos
        let data: any;
        try {
            data = JSON.parse(buffer.toString('utf-8'));
        } catch {
            throw new BadRequestException('El archivo no contiene un JSON válido en UTF-8.');
        }

        if (!data || typeof data !== 'object') {
            throw new BadRequestException('El contenido del archivo no corresponde a una estructura de marea.');
        }
        if (data.formato !== 'obs2027.marea') {
            throw new BadRequestException(`Formato de archivo no reconocido: "${data.formato ?? 'desconocido'}". Se esperaba "obs2027.marea".`);
        }
        if (data.version !== 1) {
            throw new BadRequestException(`Versión de formato no soportada (${data.version}). Esta versión de SIGMA admite únicamente la versión 1.`);
        }

        // Nivel 2: JSON Schema 2020-12
        const valid = this.validateV1(data);
        if (!valid) {
            const detalles = (this.validateV1.errors || [])
                .slice(0, 10)
                .map(e => `${e.instancePath || '/'} ${e.message}`)
                .join('; ');
            throw new BadRequestException(`El archivo no cumple con el esquema oficial v1: ${detalles}`);
        }

        // Nivel 3: Unicidad de UUIDs y resolución de referencias internas
        this.validarReferenciasInternas(data);

        return data;
    }

    private validarReferenciasInternas(data: any): void {
        const cat = data.catalogos;
        const marea = data.marea;

        const registrarUnicos = (items: Array<{ id: string }>, nombre: string): Set<string> => {
            const set = new Set<string>();
            for (const item of items) {
                if (set.has(item.id)) {
                    throw new BadRequestException(`El archivo contiene UUID duplicados en ${nombre} (${item.id}).`);
                }
                set.add(item.id);
            }
            return set;
        };

        const buquesIds = registrarUnicos(cat.buques, 'catalogos.buques');
        const especiesIds = registrarUnicos(cat.especies, 'catalogos.especies');
        const puertosIds = registrarUnicos(cat.puertos, 'catalogos.puertos');
        const artesCatIds = registrarUnicos(cat.artes, 'catalogos.artes');
        const productosCatIds = registrarUnicos(cat.productos, 'catalogos.productos');

        if (!buquesIds.has(marea.buqueId)) {
            throw new BadRequestException(`La referencia marea.buqueId (${marea.buqueId}) no existe en catalogos.buques.`);
        }

        for (const arteId of marea.artes) {
            if (!artesCatIds.has(arteId)) {
                throw new BadRequestException(`El arte ${arteId} en marea.artes no existe en catalogos.artes.`);
            }
        }

        const mareaProductosIds = registrarUnicos(marea.productos, 'marea.productos');
        for (const mp of marea.productos) {
            if (!especiesIds.has(mp.especieId)) {
                throw new BadRequestException(`La especie ${mp.especieId} en marea.productos no existe en catalogos.especies.`);
            }
            if (!productosCatIds.has(mp.productoId)) {
                throw new BadRequestException(`El producto ${mp.productoId} en marea.productos no existe en catalogos.productos.`);
            }
        }

        const redesIds = registrarUnicos(marea.redes, 'marea.redes');
        for (const r of marea.redes) {
            if (!artesCatIds.has(r.arteId)) {
                throw new BadRequestException(`El arte ${r.arteId} de la red "${r.nombre}" no existe en catalogos.artes.`);
            }
        }

        const palangresIds = registrarUnicos(marea.palangres, 'marea.palangres');
        registrarUnicos(marea.etapas, 'marea.etapas');

        const lancesIds = new Set<string>();
        const capturasIds = new Set<string>();
        const muestrasIds = new Set<string>();
        const frecuenciasIds = new Set<string>();
        const ejemplaresIds = new Set<string>();
        const produccionesIds = new Set<string>();

        for (const etapa of marea.etapas) {
            if (etapa.puertoZarpadaId && !puertosIds.has(etapa.puertoZarpadaId)) {
                throw new BadRequestException(`El puertoZarpadaId ${etapa.puertoZarpadaId} no existe en catalogos.puertos.`);
            }
            if (etapa.puertoArriboId && !puertosIds.has(etapa.puertoArriboId)) {
                throw new BadRequestException(`El puertoArriboId ${etapa.puertoArriboId} no existe en catalogos.puertos.`);
            }
            if (etapa.especieObjetivoId && !especiesIds.has(etapa.especieObjetivoId)) {
                throw new BadRequestException(`La especieObjetivoId ${etapa.especieObjetivoId} no existe en catalogos.especies.`);
            }

            for (const lance of etapa.lances) {
                if (lancesIds.has(lance.id)) {
                    throw new BadRequestException(`UUID de lance duplicado (${lance.id}).`);
                }
                lancesIds.add(lance.id);

                if (!artesCatIds.has(lance.arteId)) {
                    throw new BadRequestException(`El arteId ${lance.arteId} del lance ${lance.nroLance} no existe en catalogos.artes.`);
                }
                if (lance.arrastre?.redId && !redesIds.has(lance.arrastre.redId)) {
                    throw new BadRequestException(`La redId ${lance.arrastre.redId} del lance ${lance.nroLance} no existe en marea.redes.`);
                }
                if (lance.palangre?.palangreId && !palangresIds.has(lance.palangre.palangreId)) {
                    throw new BadRequestException(`El palangreId ${lance.palangre.palangreId} del lance ${lance.nroLance} no existe en marea.palangres.`);
                }

                for (const cap of lance.capturas) {
                    if (capturasIds.has(cap.id)) {
                        throw new BadRequestException(`UUID de captura duplicado (${cap.id}).`);
                    }
                    capturasIds.add(cap.id);
                    if (!especiesIds.has(cap.especieId)) {
                        throw new BadRequestException(`La especieId ${cap.especieId} en capturas del lance ${lance.nroLance} no existe en catalogos.especies.`);
                    }
                }

                for (const m of lance.muestras) {
                    if (muestrasIds.has(m.id)) {
                        throw new BadRequestException(`UUID de muestra duplicado (${m.id}).`);
                    }
                    muestrasIds.add(m.id);
                    if (!especiesIds.has(m.especieId)) {
                        throw new BadRequestException(`La especieId ${m.especieId} en muestras del lance ${lance.nroLance} no existe en catalogos.especies.`);
                    }
                    if (m.mareaProductoId && !mareaProductosIds.has(m.mareaProductoId)) {
                        throw new BadRequestException(`El mareaProductoId ${m.mareaProductoId} en muestra del lance ${lance.nroLance} no existe en marea.productos.`);
                    }

                    for (const f of m.frecuencias) {
                        if (frecuenciasIds.has(f.id)) {
                            throw new BadRequestException(`UUID de frecuencia duplicado (${f.id}).`);
                        }
                        frecuenciasIds.add(f.id);
                    }
                    for (const ej of m.ejemplares) {
                        if (ejemplaresIds.has(ej.id)) {
                            throw new BadRequestException(`UUID de ejemplar duplicado (${ej.id}).`);
                        }
                        ejemplaresIds.add(ej.id);
                    }
                }
            }

            for (const prod of etapa.produccion) {
                if (produccionesIds.has(prod.id)) {
                    throw new BadRequestException(`UUID de producción duplicado (${prod.id}).`);
                }
                produccionesIds.add(prod.id);
                if (!mareaProductosIds.has(prod.mareaProductoId)) {
                    throw new BadRequestException(`El mareaProductoId ${prod.mareaProductoId} en producción no existe en marea.productos.`);
                }
                if (prod.lanceId && !lancesIds.has(prod.lanceId)) {
                    throw new BadRequestException(`El lanceId ${prod.lanceId} en producción no existe en los lances de la marea.`);
                }
            }
        }

        registrarUnicos(marea.remanentes, 'marea.remanentes');
        for (const rem of marea.remanentes) {
            if (!especiesIds.has(rem.especieId)) {
                throw new BadRequestException(`La especieId ${rem.especieId} en remanentes no existe en catalogos.especies.`);
            }
        }
        registrarUnicos(marea.equipos, 'marea.equipos');
        registrarUnicos(marea.pozos, 'marea.pozos');
        registrarUnicos(marea.cajones, 'marea.cajones');
        registrarUnicos(marea.bitacora, 'marea.bitacora');
    }

    /**
     * Recepción e importación completa de un `.marea.json` hacia el esquema `import.*` de una marea existente.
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
                lotesImportacion: {
                    where: { estado: { in: [LoteEstado.RECIBIDO, LoteEstado.EN_CORRECCION, LoteEstado.DELEGADO, LoteEstado.CONSOLIDADO] } },
                    orderBy: { creadoEn: 'desc' },
                },
            },
        });

        if (!marea) {
            throw new NotFoundException('La marea indicada no existe en SIGMA.');
        }

        // Niveles 1, 2 y 3
        const data = this.validarEstructuraYReferencias(file.buffer);
        const mareaJson = data.marea;
        const catalogosJson = data.catalogos;

        // IC-REC-04: Suma SHA-256 sin modificar el archivo
        const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
        const duplicado = await this.prisma.loteImportacion.findFirst({
            where: { mareaId, sha256 },
        });
        if (duplicado) {
            throw new ConflictException('Este archivo ya fue recibido anteriormente para esta marea (misma suma SHA-256).');
        }

        // IC-REC-08: No reemplazar un lote consolidado sin reabrir la corrección
        const loteConsolidado = marea.lotesImportacion.find(l => l.estado === LoteEstado.CONSOLIDADO);
        if (loteConsolidado) {
            throw new ConflictException('La marea ya posee un lote consolidado. Debe reabrir la corrección antes de recibir una nueva entrega.');
        }

        // IC-REC-07: Advertir reemplazo si ya existe lote activo en trabajo
        const loteActivo = marea.lotesImportacion.find(
            l => l.estado === LoteEstado.RECIBIDO || l.estado === LoteEstado.EN_CORRECCION || l.estado === LoteEstado.DELEGADO,
        );
        if (loteActivo && !opciones.confirmarReemplazo) {
            return {
                requiereConfirmacionReemplazo: true,
                loteAnteriorId: loteActivo.id,
            };
        }

        // IC-REC-03: Comparar año, número y buque con la marea de SIGMA
        const buqueArchivo = catalogosJson.buques.find((b: any) => b.id === mareaJson.buqueId);
        const diferenciasCabecera: string[] = [];
        if (mareaJson.anioInidep !== marea.anioMarea) {
            diferenciasCabecera.push(`Año INIDEP: archivo=${mareaJson.anioInidep}, SIGMA=${marea.anioMarea}`);
        }
        if (mareaJson.numeroInidep !== marea.nroMarea) {
            diferenciasCabecera.push(`Número de marea: archivo=${mareaJson.numeroInidep}, SIGMA=${marea.nroMarea}`);
        }
        const matArch = normalizarTexto(buqueArchivo?.matricula);
        const matSigma = normalizarTexto(marea.buque.matricula);
        const nomArch = normalizarTexto(buqueArchivo?.nombre);
        const nomSigma = normalizarTexto(marea.buque.nombreBuque);
        if (buqueArchivo && matArch !== matSigma && nomArch !== nomSigma) {
            diferenciasCabecera.push(`Buque: archivo="${buqueArchivo.nombre}" (${buqueArchivo.matricula ?? 's/mat'}), SIGMA="${marea.buque.nombreBuque}" (${marea.buque.matricula})`);
        }

        if (diferenciasCabecera.length > 0 && !opciones.confirmarDiferenciaCabecera) {
            return {
                requiereConfirmacionCabecera: true,
                diferenciasCabecera,
            };
        }

        // IC-REC-05: Resolver catálogos contra SIGMA
        const resolucion = await this.resolverCatalogos(catalogosJson);

        // Guardar archivo original en disco sin modificar
        const dirDestino = path.join(process.cwd(), 'uploads', 'mareas', mareaId);
        fs.mkdirSync(dirDestino, { recursive: true });
        const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
        const nombreArchivoFinal = `${Date.now()}_${safeName}`;
        const rutaArchivo = path.join(dirDestino, nombreArchivoFinal);
        fs.writeFileSync(rutaArchivo, file.buffer);

        // Volcar lote + tablas espejo en transacción
        const { loteId, archivoId, conteo } = await this.prisma.$transaction(async (tx) => {
            if (loteActivo) {
                await tx.loteImportacion.update({
                    where: { id: loteActivo.id },
                    data: { estado: LoteEstado.REEMPLAZADO },
                });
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

            const estadoInicialLote =
                marea.estadoActual.codigo === MareaEstado.EN_CORRECCION
                    ? LoteEstado.EN_CORRECCION
                    : LoteEstado.RECIBIDO;

            const lote = await tx.loteImportacion.create({
                data: {
                    mareaId,
                    archivoId: archivo.id,
                    sha256,
                    nombreArchivo: file.originalname,
                    formato: data.formato,
                    versionFormato: data.version,
                    versionApp: data.aplicacion?.version ?? 'desconocida',
                    generadoEn: new Date(data.generado),
                    estado: estadoInicialLote,
                    motivoDiferenciaCabecera: opciones.motivoDiferenciaCabecera ?? null,
                    catalogosOriginales: catalogosJson as Prisma.InputJsonValue,
                },
            });

            await tx.impMareaDatos.create({
                data: {
                    loteId: lote.id,
                    tipoArte: mareaJson.tipoArte,
                    tipoBuque: mareaJson.tipoBuque,
                    pesoCajonG: mareaJson.pesoCajonG,
                    observador: mareaJson.observador ?? '',
                    fechaInicio: parseFechaDate(mareaJson.fechaInicio),
                    fechaFin: parseFechaDate(mareaJson.fechaFin),
                    comentarios: mareaJson.comentarios,
                    factorCapturaKgM3X100: mareaJson.factorCapturaKgM3X100,
                },
            });

            if (mareaJson.artes.length > 0) {
                const artesUnicas = new Set<string>();
                for (const obsArteId of mareaJson.artes) {
                    const sigmaArteId = resolucion.artes.get(obsArteId);
                    if (sigmaArteId && !artesUnicas.has(sigmaArteId)) {
                        artesUnicas.add(sigmaArteId);
                        await tx.impMareaArte.create({
                            data: { loteId: lote.id, arteId: sigmaArteId },
                        });
                    }
                }
            }

            if (mareaJson.productos.length > 0) {
                await tx.impMareaProducto.createMany({
                    data: mareaJson.productos.map((mp: any) => ({
                        loteId: lote.id,
                        id: mp.id,
                        especieId: resolucion.especies.get(mp.especieId) ?? null,
                        productoId: resolucion.productos.get(mp.productoId) ?? null,
                        factorConversionX100: mp.factorConversionX100,
                        factorBuqueX100: mp.factorBuqueX100,
                        comentarios: mp.comentarios,
                    })),
                });
            }

            if (mareaJson.redes.length > 0) {
                await tx.impRed.createMany({
                    data: mareaJson.redes.map((r: any) => ({
                        loteId: lote.id,
                        id: r.id,
                        arteId: resolucion.artes.get(r.arteId) ?? null,
                        nombre: r.nombre,
                        mallaCopoMm: r.mallaCopoMm,
                        mallaAlasMm: r.mallaAlasMm,
                        sobrecopo: r.sobrecopo,
                        mallaSobrecopoMm: r.mallaSobrecopoMm,
                        calcetin: r.calcetin,
                        selectividad: r.selectividad,
                        relingaSuperiorX10: r.relingaSuperiorX10,
                        relingaInferiorX10: r.relingaInferiorX10,
                        distanciaAlasX10: r.distanciaAlasX10,
                        distanciaPortonesX10: r.distanciaPortonesX10,
                        aberturaVerticalX10: r.aberturaVerticalX10,
                        comentarios: r.comentarios,
                        hiloAlasX10: r.hiloAlasX10,
                        mallasAlas: r.mallasAlas,
                        mallaCuadradaMm: r.mallaCuadradaMm,
                        hiloCuadradaX10: r.hiloCuadradaX10,
                        mallasCuadrada: r.mallasCuadrada,
                        mallaCuerpoMm: r.mallaCuerpoMm,
                        hiloCuerpoX10: r.hiloCuerpoX10,
                        mallasCuerpo: r.mallasCuerpo,
                        mallaAntebolsaMm: r.mallaAntebolsaMm,
                        hiloAntebolsaX10: r.hiloAntebolsaX10,
                        mallasAntebolsa: r.mallasAntebolsa,
                        hiloCopoX10: r.hiloCopoX10,
                        mallasCopo: r.mallasCopo,
                        portonesTipo: r.portonesTipo,
                        portonesPesoKg: r.portonesPesoKg,
                        portonesAreaX10: r.portonesAreaX10,
                        tipoRed: r.tipoRed,
                        cantidadPanos: r.cantidadPanos,
                        tipoPano: r.tipoPano,
                        pesoRelingaInferiorKg: r.pesoRelingaInferiorKg,
                        proteccionRelingaInferior: r.proteccionRelingaInferior,
                        largoTotalX10: r.largoTotalX10,
                        longitudBridasX10: r.longitudBridasX10,
                        longitudPatentesX10: r.longitudPatentesX10,
                        cantidadFlotadores: r.cantidadFlotadores,
                        diametroFlotadoresMm: r.diametroFlotadoresMm,
                        flotacionKg: r.flotacionKg,
                        longitudCopoX10: r.longitudCopoX10,
                        materialCopo: r.materialCopo,
                        cantidadEstrobos: r.cantidadEstrobos,
                        distanciaEstrobosX10: r.distanciaEstrobosX10,
                        mallaCalcetinMm: r.mallaCalcetinMm,
                        parpalla: r.parpalla,
                        nombreDispositivo: r.nombreDispositivo,
                    })),
                });
            }

            if (mareaJson.palangres.length > 0) {
                await tx.impPalangre.createMany({
                    data: mareaJson.palangres.map((p: any) => ({
                        loteId: lote.id,
                        id: p.id,
                        nombre: p.nombre,
                        modalidad: p.modalidad,
                        materialLineaMadre: p.materialLineaMadre,
                        largoTramoM: p.largoTramoM,
                        anzuelosPorTramo: p.anzuelosPorTramo,
                        largoBrazoladaMX10: p.largoBrazoladaMX10,
                        separacionBrazoladasMX10: p.separacionBrazoladasMX10,
                        tipoAnzuelo: p.tipoAnzuelo,
                        largoAnzueloMm: p.largoAnzueloMm,
                        anchoAnzueloMm: p.anchoAnzueloMm,
                        comentarios: p.comentarios,
                    })),
                });
            }

            let totalLances = 0;
            let totalMuestras = 0;
            let totalEjemplares = 0;
            let totalProducciones = 0;

            const etapasData: Prisma.ImpEtapaObservadaCreateManyInput[] = [];
            const lancesData: Prisma.ImpLanceCreateManyInput[] = [];
            const arrastresData: Prisma.ImpLanceArrastreCreateManyInput[] = [];
            const palangresLanceData: Prisma.ImpLancePalangreCreateManyInput[] = [];
            const capturasData: Prisma.ImpCapturaCreateManyInput[] = [];
            const muestrasData: Prisma.ImpMuestraCreateManyInput[] = [];
            const tallasData: Prisma.ImpMuestraDetalleTallaCreateManyInput[] = [];
            const estadiosData: Prisma.ImpMuestraDetalleEstadioCreateManyInput[] = [];
            const submuestrasData: Prisma.ImpSubmuestraCreateManyInput[] = [];
            const contenidosData: Prisma.ImpItemContenidoGastricoCreateManyInput[] = [];
            const produccionesData: Prisma.ImpProduccionCreateManyInput[] = [];

            for (const et of mareaJson.etapas) {
                etapasData.push({
                    loteId: lote.id,
                    id: et.id,
                    numero: et.numero,
                    fechaZarpada: parseFechaDate(et.fechaZarpada),
                    fechaArribo: parseFechaDate(et.fechaArribo),
                    puertoZarpadaId: et.puertoZarpadaId ? (resolucion.puertos.get(et.puertoZarpadaId) ?? null) : null,
                    puertoArriboId: et.puertoArriboId ? (resolucion.puertos.get(et.puertoArriboId) ?? null) : null,
                    especieObjetivoId: et.especieObjetivoId ? (resolucion.especies.get(et.especieObjetivoId) ?? null) : null,
                    capitan: et.capitan,
                    oficialPesca: et.oficialPesca,
                    oficialCubierta: et.oficialCubierta,
                    combustibleL: et.combustibleL,
                    tipoManiobra: et.tipoManiobra,
                    anioMareaBuque: et.anioMareaBuque,
                    numeroMareaBuque: et.numeroMareaBuque,
                    comentarios: et.comentarios,
                });

                for (const l of et.lances) {
                    totalLances++;
                    lancesData.push({
                        loteId: lote.id,
                        id: l.id,
                        etapaId: et.id,
                        nroLance: l.nroLance,
                        arteId: resolucion.artes.get(l.arteId) ?? null,
                        presenciado: l.presenciado,
                        fecha: parseFechaDate(l.fecha),
                        horaIni: l.horaIni,
                        fechaFin: parseFechaDate(l.fechaFin),
                        horaFin: l.horaFin,
                        gradosLatIni: l.gradosLatIni,
                        minutosLatIniX100: l.minutosLatIniX100,
                        gradosLonIni: l.gradosLonIni,
                        minutosLonIniX100: l.minutosLonIniX100,
                        gradosLatFin: l.gradosLatFin,
                        minutosLatFinX100: l.minutosLatFinX100,
                        gradosLonFin: l.gradosLonFin,
                        minutosLonFinX100: l.minutosLonFinX100,
                        profundidadIniX10: l.profundidadIniX10,
                        profundidadFinX10: l.profundidadFinX10,
                        rumboGrados: l.rumboGrados,
                        estadoTiempoCodigo: l.estadoTiempoCodigo,
                        estadoMarCodigo: l.estadoMarCodigo,
                        vientoDireccion: l.vientoDireccion,
                        vientoVelocidadX10: l.vientoVelocidadX10,
                        temperaturaAireX10: l.temperaturaAireX10,
                        temperaturaSuperficieX10: l.temperaturaSuperficieX10,
                        temperaturaFondoX10: l.temperaturaFondoX10,
                        presionX10: l.presionX10,
                        unidadPresion: l.unidadPresion,
                        capturaTotalG: l.capturaTotalG,
                        descarteTotalG: l.descarteTotalG,
                        comentarios: l.comentarios,
                    });

                    if (l.arrastre) {
                        arrastresData.push({
                            loteId: lote.id,
                            lanceId: l.id,
                            redId: l.arrastre.redId,
                            numeroRedes: l.arrastre.numeroRedes,
                            velocidadX10: l.arrastre.velocidadX10,
                            cableFiladoM: l.arrastre.cableFiladoM,
                            aberturaVerticalX10: l.arrastre.aberturaVerticalX10,
                            distanciaAlasX10: l.arrastre.distanciaAlasX10,
                            distanciaPortonesX10: l.arrastre.distanciaPortonesX10,
                            profundidadArteX10: l.arrastre.profundidadArteX10,
                            espantapajaros: l.arrastre.espantapajaros,
                        });
                    }

                    if (l.palangre) {
                        palangresLanceData.push({
                            loteId: lote.id,
                            lanceId: l.id,
                            fechaFinFilado: parseFechaDate(l.palangre.fechaFinFilado),
                            horaFinFilado: l.palangre.horaFinFilado,
                            gradosLatFinFilado: l.palangre.gradosLatFinFilado,
                            minutosLatFinFiladoX100: l.palangre.minutosLatFinFiladoX100,
                            gradosLonFinFilado: l.palangre.gradosLonFinFilado,
                            minutosLonFinFiladoX100: l.palangre.minutosLonFinFiladoX100,
                            profundidadFinFiladoM: l.palangre.profundidadFinFiladoM,
                            fechaVirado: parseFechaDate(l.palangre.fechaVirado),
                            horaIniVirado: l.palangre.horaIniVirado,
                            gradosLatIniVirado: l.palangre.gradosLatIniVirado,
                            minutosLatIniViradoX100: l.palangre.minutosLatIniViradoX100,
                            gradosLonIniVirado: l.palangre.gradosLonIniVirado,
                            minutosLonIniViradoX100: l.palangre.minutosLonIniViradoX100,
                            profundidadIniViradoM: l.palangre.profundidadIniViradoM,
                            rumboViradoGrados: l.palangre.rumboViradoGrados,
                            palangreId: l.palangre.palangreId,
                            largoLineaMadreM: l.palangre.largoLineaMadreM,
                            tramosLineaMadre: l.palangre.tramosLineaMadre,
                            anzuelosTotal: l.palangre.anzuelosTotal,
                            anzuelosConCarnada: l.palangre.anzuelosConCarnada,
                            anzuelosSinCarnada: l.palangre.anzuelosSinCarnada,
                            carnada: l.palangre.carnada,
                        });
                    }

                    for (const cap of l.capturas) {
                        capturasData.push({
                            loteId: lote.id,
                            id: cap.id,
                            lanceId: l.id,
                            numeroOrden: cap.numeroOrden,
                            especieId: resolucion.especies.get(cap.especieId) ?? null,
                            tipoDatoCaptura: cap.tipoDatoCaptura,
                            datoCapturaX100: cap.datoCapturaX100,
                            tipoDatoDescarte: cap.tipoDatoDescarte,
                            datoDescarteX100: cap.datoDescarteX100,
                            piezas: cap.piezas,
                        });
                    }

                    for (const m of l.muestras) {
                        totalMuestras++;
                        muestrasData.push({
                            loteId: lote.id,
                            id: m.id,
                            lanceId: l.id,
                            especieId: resolucion.especies.get(m.especieId) ?? null,
                            numeroOrden: m.numeroOrden,
                            tipo: m.tipo,
                            origen: m.origen,
                            pesoMuestraG: m.pesoMuestraG,
                            pesoBrutoG: m.pesoBrutoG,
                            mareaProductoId: m.mareaProductoId,
                            categoria: m.categoria,
                            pesoMachosG: m.pesoMachosG,
                            pesoHembrasG: m.pesoHembrasG,
                            pesoDescartadoG: m.pesoDescartadoG,
                            ejemplaresDescartados: m.ejemplaresDescartados,
                            unidadTalla: m.unidadTalla,
                            modoMedicion: m.modoMedicion,
                            intervaloX10: m.intervaloX10,
                            discriminaSexo: m.discriminaSexo,
                            hayIndeterminados: m.hayIndeterminados,
                            conEstadio: m.conEstadio,
                            cargaPorEjemplares: m.cargaPorEjemplares,
                            ejemplaresPorKg: m.ejemplaresPorKg,
                            comentarios: m.comentarios,
                        });

                        for (const f of m.frecuencias) {
                            tallasData.push({
                                loteId: lote.id,
                                id: f.id,
                                muestraId: m.id,
                                tallaX10: f.tallaX10,
                                machos: f.machos,
                                hembras: f.hembras,
                                indeterminados: f.indeterminados,
                                langostinoMachosMaduros: f.langostinoMachosMaduros,
                                langostinoHembrasMaduras: f.langostinoHembrasMaduras,
                                langostinoHembrasImpregnadas: f.langostinoHembrasImpregnadas,
                            });
                        }

                        for (const est of m.frecuenciasEstadio) {
                            estadiosData.push({
                                loteId: lote.id,
                                id: est.id,
                                muestraId: m.id,
                                tallaX10: est.tallaX10,
                                sexo: est.sexo,
                                estadio: est.estadio,
                                cantidad: est.cantidad,
                            });
                        }

                        for (const ej of m.ejemplares) {
                            totalEjemplares++;
                            submuestrasData.push({
                                loteId: lote.id,
                                id: ej.id,
                                muestraId: m.id,
                                nroEjemplar: ej.nroEjemplar,
                                sexo: ej.sexo,
                                estadio: ej.estadio,
                                largoTotalMm: ej.largoTotalMm,
                                largoEstandarMm: ej.largoEstandarMm,
                                pesoTotalGX10: ej.pesoTotalGX10,
                                pesoGonadaGX10: ej.pesoGonadaGX10,
                                pesoHigadoGX10: ej.pesoHigadoGX10,
                                pesoEvisceradoGX10: ej.pesoEvisceradoGX10,
                                replecionGastrica: ej.replecionGastrica,
                                edad: ej.edad,
                                comentarios: ej.comentarios,
                            });

                            for (const cg of ej.contenidoGastrico) {
                                contenidosData.push({
                                    loteId: lote.id,
                                    id: cg.id,
                                    ejemplarId: ej.id,
                                    grupoCodigo: cg.grupoCodigo,
                                    porcentajeX10: cg.porcentajeX10,
                                    piezas: cg.piezas,
                                    comentarios: cg.comentarios,
                                });
                            }
                        }
                    }
                }

                for (const prod of et.produccion) {
                    totalProducciones++;
                    produccionesData.push({
                        loteId: lote.id,
                        id: prod.id,
                        etapaId: et.id,
                        fecha: parseFechaDate(prod.fecha),
                        numeroOrden: prod.numeroOrden,
                        mareaProductoId: prod.mareaProductoId,
                        categoria: prod.categoria,
                        cajas: prod.cajas,
                        bolsas: prod.bolsas,
                        piezas: prod.piezas,
                        pesoG: prod.pesoG,
                        lanceId: prod.lanceId,
                        operarios: prod.operarios,
                        comentarios: prod.comentarios,
                    });
                }
            }

            if (etapasData.length > 0) await tx.impEtapaObservada.createMany({ data: etapasData });
            if (lancesData.length > 0) await tx.impLance.createMany({ data: lancesData });
            if (arrastresData.length > 0) await tx.impLanceArrastre.createMany({ data: arrastresData });
            if (palangresLanceData.length > 0) await tx.impLancePalangre.createMany({ data: palangresLanceData });
            if (capturasData.length > 0) await tx.impCaptura.createMany({ data: capturasData });
            if (muestrasData.length > 0) await tx.impMuestra.createMany({ data: muestrasData });
            if (tallasData.length > 0) await tx.impMuestraDetalleTalla.createMany({ data: tallasData });
            if (estadiosData.length > 0) await tx.impMuestraDetalleEstadio.createMany({ data: estadiosData });
            if (submuestrasData.length > 0) await tx.impSubmuestra.createMany({ data: submuestrasData });
            if (contenidosData.length > 0) await tx.impItemContenidoGastrico.createMany({ data: contenidosData });
            if (produccionesData.length > 0) await tx.impProduccion.createMany({ data: produccionesData });

            if (mareaJson.remanentes.length > 0) {
                await tx.impRemanenteProduccion.createMany({
                    data: mareaJson.remanentes.map((r: any) => ({
                        loteId: lote.id,
                        id: r.id,
                        fecha: parseFechaDate(r.fecha),
                        especieId: resolucion.especies.get(r.especieId) ?? null,
                        remanenteG: r.remanenteG,
                    })),
                });
            }

            if (mareaJson.ficha) {
                const f = mareaJson.ficha;
                await tx.impFichaBuque.create({
                    data: {
                        loteId: lote.id,
                        id: f.id,
                        bandera: f.bandera,
                        puertoRegistro: f.puertoRegistro,
                        matricula: f.matricula,
                        senalDistintiva: f.senalDistintiva,
                        empresa: f.empresa,
                        numeroTripulantes: f.numeroTripulantes,
                        esloraX100: f.esloraX100,
                        mangaX100: f.mangaX100,
                        puntalX100: f.puntalX100,
                        trbX100: f.trbX100,
                        trnX100: f.trnX100,
                        motorPrincipalHp: f.motorPrincipalHp,
                        motorPrincipalMarca: f.motorPrincipalMarca,
                        auxiliaresKw: f.auxiliaresKw,
                        auxiliaresNumero: f.auxiliaresNumero,
                        auxiliaresMarca: f.auxiliaresMarca,
                        bodegaM3X10: f.bodegaM3X10,
                        bodegaTnX10: f.bodegaTnX10,
                        sistemaFrio: f.sistemaFrio,
                        sistemaFrioNumero: f.sistemaFrioNumero,
                        capacidadFrioTnDiaX10: f.capacidadFrioTnDiaX10,
                        sistemaCamaras: f.sistemaCamaras,
                        cantidadCajones: f.cantidadCajones,
                        valCondiciones: f.valCondiciones,
                        valAcceso: f.valAcceso,
                        valOficiales: f.valOficiales,
                        valTripulacion: f.valTripulacion,
                        valObservaciones: f.valObservaciones,
                    },
                });
            }

            if (mareaJson.equipos.length > 0) {
                await tx.impEquipoBuque.createMany({
                    data: mareaJson.equipos.map((eq: any) => ({
                        loteId: lote.id,
                        id: eq.id,
                        tipo: eq.tipo,
                        marca: eq.marca,
                        modelo: eq.modelo,
                        cantidad: eq.cantidad,
                        observaciones: eq.observaciones,
                    })),
                });
            }

            if (mareaJson.pozos.length > 0) {
                const piezasData: Prisma.ImpPiezaPozoCreateManyInput[] = [];
                const cotasData: Prisma.ImpCotaPozoCreateManyInput[] = [];
                const croquisData: Prisma.ImpCroquisPozoCreateManyInput[] = [];

                await tx.impPozoBuque.createMany({
                    data: mareaJson.pozos.map((pz: any) => ({
                        loteId: lote.id,
                        id: pz.id,
                        geometria: pz.geometria,
                        cubicajeM3X100: pz.cubicajeM3X100,
                        toneladasX10: pz.toneladasX10,
                        cajonesTotales: pz.cajonesTotales,
                    })),
                });

                for (const pz of mareaJson.pozos) {
                    for (const pi of pz.piezas || []) {
                        piezasData.push({
                            loteId: lote.id,
                            id: pi.id,
                            pozoId: pz.id,
                            orden: pi.orden,
                            nombre: pi.nombre,
                            tipoFigura: pi.tipoFigura,
                            operacion: pi.operacion,
                            largo: pi.largo,
                            ancho: pi.ancho,
                            alto: pi.alto,
                            baseA: pi.baseA,
                            baseB: pi.baseB,
                            diametroD: pi.diametroD,
                            diametroDMenor: pi.diametroDMenor,
                            desvioLargo: pi.desvioLargo,
                            desvioAncho: pi.desvioAncho,
                            posX: pi.posX,
                            posY: pi.posY,
                            posZ: pi.posZ,
                            rotX: pi.rotX,
                            rotY: pi.rotY,
                            rotZ: pi.rotZ,
                            fijada: pi.fijada,
                        });
                    }
                    for (const ct of pz.cotas || []) {
                        cotasData.push({
                            loteId: lote.id,
                            id: ct.id,
                            pozoId: pz.id,
                            ax: ct.ax,
                            ay: ct.ay,
                            az: ct.az,
                            bx: ct.bx,
                            by: ct.by,
                            bz: ct.bz,
                            eje: ct.eje,
                        });
                    }
                    if (pz.croquis) {
                        croquisData.push({
                            loteId: lote.id,
                            id: pz.croquis.id,
                            pozoId: pz.id,
                            nombre: pz.croquis.nombre,
                            tipo: pz.croquis.tipo,
                            datos: Buffer.from(pz.croquis.datos, 'base64'),
                        });
                    }
                }

                if (piezasData.length > 0) await tx.impPiezaPozo.createMany({ data: piezasData });
                if (cotasData.length > 0) await tx.impCotaPozo.createMany({ data: cotasData });
                if (croquisData.length > 0) await tx.impCroquisPozo.createMany({ data: croquisData });
            }

            if (mareaJson.cajones.length > 0) {
                await tx.impCajonBuque.createMany({
                    data: mareaJson.cajones.map((cj: any) => ({
                        loteId: lote.id,
                        id: cj.id,
                        nombre: cj.nombre,
                        cubicajeM3X10000: cj.cubicajeM3X10000,
                        pesoKgX10: cj.pesoKgX10,
                    })),
                });
            }

            if (mareaJson.informe) {
                const inf = mareaJson.informe;
                await tx.impInformeMarea.create({
                    data: {
                        loteId: lote.id,
                        id: inf.id,
                        descripcionArtes: inf.descripcionArtes,
                        operatoria: inf.operatoria,
                        tratamientoCaptura: inf.tratamientoCaptura,
                        origenDatos: inf.origenDatos,
                        metodologiaEstimacion: inf.metodologiaEstimacion,
                        metodologiaMuestreo: inf.metodologiaMuestreo,
                        planta: inf.planta,
                        comentariosFinales: inf.comentariosFinales,
                    },
                });
            }

            if (mareaJson.bitacora.length > 0) {
                await tx.impNotaBitacora.createMany({
                    data: mareaJson.bitacora.map((b: any) => ({
                        loteId: lote.id,
                        id: b.id,
                        fecha: parseFechaDate(b.fecha),
                        texto: b.texto,
                    })),
                });
            }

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

            return {
                loteId: lote.id,
                archivoId: archivo.id,
                conteo: {
                    etapas: mareaJson.etapas.length,
                    lances: totalLances,
                    especies: catalogosJson.especies.length,
                    muestras: totalMuestras,
                    ejemplares: totalEjemplares,
                    producciones: totalProducciones,
                },
            };
        });

        // Nivel 4: Evaluación de reglas de negocio (no bloquea la recepción)
        const validacion = await this.validacionService.validarLote(loteId);

        const resumen = {
            ...conteo,
            errores: validacion.resumen.totalErrores,
            advertencias: validacion.resumen.totalAdvertencias,
        };

        await this.prisma.loteImportacion.update({
            where: { id: loteId },
            data: { resumenIngesta: resumen as unknown as Prisma.InputJsonValue },
        });

        this.logger.log(`Lote ${loteId} importado para marea ${mareaId}: ${conteo.lances} lances, ${resumen.errores} errores, ${resumen.advertencias} advertencias.`);

        return {
            loteId,
            archivoId,
            sha256,
            resumen,
            pendientesConciliacion: resolucion.pendientes,
            validacion,
        };
    }

    /**
     * Resuelve equivalencias de catálogos contra SIGMA usando `CatalogoEquivalencia` y claves naturales.
     */
    private async resolverCatalogos(catalogosJson: any) {
        const equivalencias = await this.prisma.catalogoEquivalencia.findMany();
        const eqMap = new Map<string, string>(equivalencias.map(e => [`${e.entidad}:${e.obsUuid}`, e.sigmaId]));

        const [especies, puertos, productos, buques] = await Promise.all([
            this.prisma.especie.findMany({ select: { id: true, codigoInidep: true, nombreCientifico: true, nombreVulgar: true } }),
            this.prisma.puerto.findMany({ select: { id: true, codigoInterno: true, nombre: true } }),
            this.prisma.productoPesquero.findMany({ select: { id: true, codigo: true } }),
            this.prisma.buque.findMany({ select: { id: true, matricula: true, nombreBuque: true } }),
        ]);

        const pendientes: ItemPendienteConciliacion[] = [];

        const mapArtes = new Map<string, string>();
        for (const a of catalogosJson.artes || []) {
            const sigmaId = eqMap.get(`arte:${a.id}`);
            if (sigmaId) mapArtes.set(a.id, sigmaId);
            else pendientes.push({ entidad: 'arte', obsUuid: a.id, descripcion: a.nombre, claveSugerida: a.tipo });
        }

        const mapEspecies = new Map<string, string>();
        for (const e of catalogosJson.especies || []) {
            let sigmaId = eqMap.get(`especie:${e.id}`);
            if (!sigmaId && e.codigoInidep) {
                sigmaId = especies.find(es => es.codigoInidep === e.codigoInidep)?.id;
            }
            if (!sigmaId) {
                sigmaId = especies.find(
                    es =>
                        normalizarTexto(es.nombreCientifico) === normalizarTexto(e.nombreCientifico) ||
                        normalizarTexto(es.nombreVulgar) === normalizarTexto(e.nombreVulgar),
                )?.id;
            }
            if (sigmaId) mapEspecies.set(e.id, sigmaId);
            else pendientes.push({ entidad: 'especie', obsUuid: e.id, descripcion: `${e.nombreVulgar} (${e.nombreCientifico})`, claveSugerida: e.codigoInidep });
        }

        const mapPuertos = new Map<string, string>();
        for (const p of catalogosJson.puertos || []) {
            let sigmaId = eqMap.get(`puerto:${p.id}`);
            if (!sigmaId && p.codigo) {
                sigmaId = puertos.find(ps => ps.codigoInterno?.trim() === p.codigo.trim())?.id;
            }
            if (!sigmaId) {
                sigmaId = puertos.find(ps => normalizarTexto(ps.nombre) === normalizarTexto(p.nombre))?.id;
            }
            if (sigmaId) mapPuertos.set(p.id, sigmaId);
            else pendientes.push({ entidad: 'puerto', obsUuid: p.id, descripcion: p.nombre, claveSugerida: p.codigo });
        }

        const mapProductos = new Map<string, string>();
        for (const pr of catalogosJson.productos || []) {
            let sigmaId = eqMap.get(`producto:${pr.id}`);
            if (!sigmaId) {
                sigmaId = productos.find(ps => ps.codigo === pr.codigo)?.id;
            }
            if (sigmaId) mapProductos.set(pr.id, sigmaId);
            else pendientes.push({ entidad: 'producto', obsUuid: pr.id, descripcion: pr.codigo, claveSugerida: pr.codigo });
        }

        const mapBuques = new Map<string, string>();
        for (const b of catalogosJson.buques || []) {
            let sigmaId = eqMap.get(`buque:${b.id}`);
            if (!sigmaId && b.matricula) {
                sigmaId = buques.find(bs => normalizarTexto(bs.matricula) === normalizarTexto(b.matricula))?.id;
            }
            if (!sigmaId) {
                sigmaId = buques.find(bs => normalizarTexto(bs.nombreBuque) === normalizarTexto(b.nombre))?.id;
            }
            if (sigmaId) mapBuques.set(b.id, sigmaId);
            else pendientes.push({ entidad: 'buque', obsUuid: b.id, descripcion: b.nombre, claveSugerida: b.matricula });
        }

        return {
            artes: mapArtes,
            especies: mapEspecies,
            puertos: mapPuertos,
            productos: mapProductos,
            buques: mapBuques,
            pendientes,
        };
    }

    /**
     * Guarda equivalencias elegidas manualmente y actualiza referencias pendientes en el lote.
     */
    async conciliarCatalogos(loteId: string, dto: ConciliarCatalogosDto) {
        const lote = await this.prisma.loteImportacion.findUnique({ where: { id: loteId } });
        if (!lote) {
            throw new NotFoundException('No se encontró el lote de importación.');
        }

        for (const eq of dto.equivalencias) {
            await this.prisma.catalogoEquivalencia.upsert({
                where: { entidad_obsUuid: { entidad: eq.entidad, obsUuid: eq.obsUuid } },
                create: {
                    entidad: eq.entidad,
                    obsUuid: eq.obsUuid,
                    sigmaId: eq.sigmaId,
                    claveNatural: eq.claveNatural ?? null,
                },
                update: {
                    sigmaId: eq.sigmaId,
                    claveNatural: eq.claveNatural ?? null,
                },
            });
        }

        const validacion = await this.validacionService.validarLote(loteId);
        return { ok: true, validacion };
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
