import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
    Hallazgo,
    validarMarea,
    validarEtapas,
    validarCierre,
    validarFechaEnEtapa,
    validarLance,
    validarArrastre,
    validarRedDelLance,
    validarNumeroRedes,
    validarPalangre,
    validarPalangreDelLance,
    validarCapturas,
    calcularCapturas,
    validarMuestra,
    validarSubmuestra,
    validarCargaPorEjemplares,
    validarMareaProducto,
    validarRegistroProduccion,
    validarRegistroLangostino,
    validarRegistroBolsas,
    balanceDiario,
    balanceAcumulado,
    validarPozo,
    validarCajon,
    instante,
} from '../obs-domain';

export type ModuloCorreccion = 'marea' | 'lances' | 'muestras' | 'produccion' | 'buque';

export interface HallazgoUbicado extends Hallazgo {
    tabla: string;
    modulo: ModuloCorreccion;
    registroId?: string;
    lanceId?: string;
    muestraId?: string;
    nroLance?: number;
    especieNombre?: string;
    fecha?: string;
    etiqueta?: string;
    aceptada?: boolean;
    comentarioAceptacion?: string;
}

export interface ResultadoValidacionLote {
    loteId: string;
    errores: HallazgoUbicado[];
    advertencias: HallazgoUbicado[];
    resumen: {
        totalErrores: number;
        totalAdvertencias: number;
        advertenciasPendientes: number;
        aptoParaConsolidar: boolean;
    };
}

function fmtFecha(d: Date | string | null | undefined): string {
    if (!d) return '';
    if (typeof d === 'string') return d.slice(0, 10);
    return d.toISOString().slice(0, 10);
}

@Injectable()
export class ValidacionMareaService {
    constructor(private readonly prisma: PrismaService) {}

    /**
     * Evalúa todas las reglas de negocio (OBS 2027 + auditoría ControlMareas) sobre un lote en staging (`import.*`).
     */
    async validarLote(loteId: string): Promise<ResultadoValidacionLote> {
        const lote = await this.prisma.loteImportacion.findUnique({
            where: { id: loteId },
            include: {
                marea: { include: { buque: true } },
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
                detallesTalla: true,
                detallesEstadio: true,
                submuestras: { orderBy: { nroEjemplar: 'asc' } },
                contenidosGastricos: true,
                producciones: { orderBy: [{ fecha: 'asc' }, { numeroOrden: 'asc' }] },
                remanentes: true,
                fichaBuque: true,
                pozosBuque: true,
                cajonesBuque: true,
                informeMarea: true,
                advertenciasAceptadas: true,
            },
        });

        if (!lote) {
            return {
                loteId,
                errores: [{ codigo: 'SYS-001', nivel: 'error', modulo: 'marea', mensaje: 'No se encontró el lote de importación.', tabla: 'lotes_importacion', registroId: loteId }],
                advertencias: [],
                resumen: { totalErrores: 1, totalAdvertencias: 0, advertenciasPendientes: 0, aptoParaConsolidar: false },
            };
        }

        const moduloDeTabla = (tabla: string): ModuloCorreccion => {
            if (tabla === 'imp_lances' || tabla === 'imp_lances_arrastre' || tabla === 'imp_lances_palangre' || tabla === 'imp_capturas') return 'lances';
            if (tabla === 'imp_muestras' || tabla === 'imp_submuestras' || tabla === 'imp_muestras_detalle_talla') return 'muestras';
            if (tabla === 'imp_producciones' || tabla === 'imp_remanentes_produccion') return 'produccion';
            if (tabla === 'imp_fichas_buque' || tabla === 'imp_pozos_buque' || tabla === 'imp_cajones_buque' || tabla === 'imp_informes_marea' || tabla === 'imp_notas_bitacora') return 'buque';
            return 'marea';
        };

        const hallazgos: HallazgoUbicado[] = [];
        const pushHallazgos = (
            lista: Hallazgo[],
            tabla: string,
            registroId?: string,
            nroLance?: number,
            etiqueta?: string,
            extra?: { lanceId?: string; muestraId?: string; especieNombre?: string; fecha?: string; modulo?: ModuloCorreccion },
        ) => {
            const modulo = extra?.modulo ?? moduloDeTabla(tabla);
            for (const h of lista) {
                hallazgos.push({
                    ...h,
                    tabla,
                    modulo,
                    registroId,
                    nroLance,
                    etiqueta,
                    lanceId: extra?.lanceId,
                    muestraId: extra?.muestraId,
                    especieNombre: extra?.especieNombre,
                    fecha: extra?.fecha,
                });
            }
        };

        // Catálogos auxiliares de SIGMA para códigos INIDEP y productos
        const [especiesSigma, productosSigma, artesSigma, relacionesLP] = await Promise.all([
            this.prisma.especie.findMany({ select: { id: true, codigoInidep: true, nombreVulgar: true } }),
            this.prisma.productoPesquero.findMany({ select: { id: true, codigo: true } }),
            this.prisma.artePesca.findMany({ select: { id: true, codigoNumerico: true } }),
            this.prisma.relacionLargoPeso.findMany(),
        ]);

        const especieById = new Map(especiesSigma.map(e => [e.id, e]));
        const productoById = new Map(productosSigma.map(p => [p.id, p]));
        const arteById = new Map(artesSigma.map(a => [a.id, a]));

        // Mapear UUID de arte OBS para que obs-domain reconozca tangones / palangre
        const eqArtes = await this.prisma.catalogoEquivalencia.findMany({ where: { entidad: 'arte' } });
        const obsArteBySigmaId = new Map(eqArtes.map(eq => [eq.sigmaId, eq.obsUuid]));

        const datos = lote.mareaDatos;
        if (!datos) {
            hallazgos.push({
                codigo: 'BR-MAR-000',
                nivel: 'error',
                modulo: 'marea',
                mensaje: 'El lote no contiene cabecera de datos de marea.',
                tabla: 'imp_mareas_datos',
                registroId: lote.id,
            });
            return this.armarResultado(lote.id, hallazgos, lote.advertenciasAceptadas);
        }

        // 1. Marea y Etapas
        const datosMareaObj = {
            anioInidep: lote.marea.anioMarea,
            numeroInidep: lote.marea.nroMarea,
            buqueId: lote.marea.buqueId,
            tipoArte: datos.tipoArte,
            tipoBuque: datos.tipoBuque,
            pesoCajonG: datos.pesoCajonG,
            observador: datos.observador,
            fechaInicio: fmtFecha(datos.fechaInicio),
            fechaFin: fmtFecha(datos.fechaFin) || null,
        };

        const artesMareaObs = lote.artes.map(a => obsArteBySigmaId.get(a.arteId) ?? a.arteId);
        const artesMareaObjetos = artesMareaObs.map(id => ({ id, tipo: datos.tipoArte }));
        pushHallazgos(
            validarMarea(datosMareaObj, { artes: artesMareaObjetos, tieneLances: lote.lances.length > 0 }),
            'imp_mareas_datos',
            lote.id,
        );

        const etapasDomain = lote.etapas.map(e => ({
            id: e.id,
            numero: e.numero,
            fechaZarpada: fmtFecha(e.fechaZarpada),
            fechaArribo: fmtFecha(e.fechaArribo) || null,
        }));
        pushHallazgos(validarEtapas(datosMareaObj, etapasDomain), 'imp_etapas_observadas', lote.id);
        pushHallazgos(validarCierre(etapasDomain), 'imp_etapas_observadas', lote.id);

        // Consistencia: etapas sin lances
        const etapaById = new Map(lote.etapas.map(e => [e.id, e]));
        for (const et of lote.etapas) {
            const cantLancesEt = lote.lances.filter(l => l.etapaId === et.id).length;
            if (cantLancesEt === 0) {
                hallazgos.push({
                    codigo: 'CONS-ETP-001',
                    nivel: 'advertencia',
                    mensaje: `La etapa ${et.numero} no tiene lances registrados.`,
                    tabla: 'imp_etapas_observadas',
                    modulo: 'marea',
                    registroId: et.id,
                    etiqueta: `Etapa ${et.numero}`,
                });
            }
            if (!et.capitan) {
                hallazgos.push({
                    codigo: 'CONS-ETP-002',
                    nivel: 'advertencia',
                    mensaje: `La etapa ${et.numero} no tiene capitán registrado.`,
                    campo: 'capitan',
                    tabla: 'imp_etapas_observadas',
                    modulo: 'marea',
                    registroId: et.id,
                    etiqueta: `Etapa ${et.numero}`,
                });
            }
        }

        // 2. Productos de la marea
        const mareaProductoById = new Map(lote.productos.map(mp => [mp.id, mp]));
        for (const mp of lote.productos) {
            pushHallazgos(
                validarMareaProducto({ factorConversionX100: mp.factorConversionX100, factorBuqueX100: mp.factorBuqueX100 }),
                'imp_mareas_productos',
                mp.id,
            );
        }

        // 3. Lances, Arrastre, Palangre, Capturas, Muestras, Submuestras
        const redById = new Map(lote.redes.map(r => [r.id, r]));
        const palangreById = new Map(lote.palangres.map(p => [p.id, p]));
        const arrastreByLance = new Map(lote.lancesArrastre.map(a => [a.lanceId, a]));
        const palangreByLance = new Map(lote.lancesPalangre.map(p => [p.lanceId, p]));

        let lancePrevio: any;
        let palangrePrevioFinViradoMin: number | null = null;
        let anteriorPalangre: { lance: any; palangre: any } | null = null;

        const redesParaValidar = lote.redes.map(r => ({
            id: r.id,
            arteId: r.arteId ? (obsArteBySigmaId.get(r.arteId) ?? r.arteId) : '',
            nombre: r.nombre,
        }));

        for (const lance of lote.lances) {
            const etapa = etapaById.get(lance.etapaId);
            const fechaLance = fmtFecha(lance.fecha);
            const fechaFinLance = fmtFecha(lance.fechaFin) || null;
            const arteObsId = lance.arteId ? (obsArteBySigmaId.get(lance.arteId) ?? lance.arteId) : '';

            const datosLanceDomain = {
                nroLance: lance.nroLance,
                fecha: fechaLance,
                horaIni: lance.horaIni,
                fechaFin: fechaFinLance,
                horaFin: lance.horaFin,
                gradosLatIni: lance.gradosLatIni,
                minutosLatIniX100: lance.minutosLatIniX100,
                gradosLonIni: lance.gradosLonIni,
                minutosLonIniX100: lance.minutosLonIniX100,
                gradosLatFin: lance.gradosLatFin,
                minutosLatFinX100: lance.minutosLatFinX100,
                gradosLonFin: lance.gradosLonFin,
                minutosLonFinX100: lance.minutosLonFinX100,
                profundidadIniX10: lance.profundidadIniX10,
                profundidadFinX10: lance.profundidadFinX10,
                rumboGrados: lance.rumboGrados,
                vientoDireccion: lance.vientoDireccion,
                vientoVelocidadX10: lance.vientoVelocidadX10,
                temperaturaAireX10: lance.temperaturaAireX10,
                temperaturaSuperficieX10: lance.temperaturaSuperficieX10,
                temperaturaFondoX10: lance.temperaturaFondoX10,
                presionX10: lance.presionX10,
                estadoTiempoCodigo: lance.estadoTiempoCodigo,
                estadoMarCodigo: lance.estadoMarCodigo,
                arteId: arteObsId,
                capturaTotalG: lance.capturaTotalG,
                descarteTotalG: lance.descarteTotalG,
            };

            const etiqLance = `Lance #${lance.nroLance}${fechaLance ? ` (${fechaLance})` : ''}`;
            const otrosNumeros = lote.lances.filter(l => l.id !== lance.id).map(l => l.nroLance);
            pushHallazgos(
                validarLance(datosLanceDomain, {
                    otrosNumeros,
                    anterior: lancePrevio,
                    artesMarea: artesMareaObs,
                    arriboEtapa: etapa ? (fmtFecha(etapa.fechaArribo) || null) : null,
                    palangre: datos.tipoArte === 'palangre',
                }),
                'imp_lances',
                lance.id,
                lance.nroLance,
                etiqLance,
                { lanceId: lance.id, fecha: fechaLance },
            );

            if (etapa && fechaLance) {
                pushHallazgos(
                    validarFechaEnEtapa(fechaLance, {
                        numero: etapa.numero,
                        fechaZarpada: fmtFecha(etapa.fechaZarpada),
                        fechaArribo: fmtFecha(etapa.fechaArribo) || null,
                    }),
                    'imp_lances',
                    lance.id,
                    lance.nroLance,
                    etiqLance,
                    { lanceId: lance.id, fecha: fechaLance },
                );
            }

            lancePrevio = datosLanceDomain;

            // Extensión arrastre
            const arr = arrastreByLance.get(lance.id);
            if (arr) {
                pushHallazgos(
                    validarArrastre(
                        datosLanceDomain,
                        {
                            velocidadX10: arr.velocidadX10,
                            cableFiladoM: arr.cableFiladoM,
                            profundidadArteX10: arr.profundidadArteX10,
                        },
                    ),
                    'imp_lances_arrastre',
                    lance.id,
                    lance.nroLance,
                    etiqLance,
                    { lanceId: lance.id, fecha: fechaLance },
                );
                pushHallazgos(
                    validarRedDelLance({ arteId: arteObsId, redId: arr.redId }, redesParaValidar),
                    'imp_lances_arrastre',
                    lance.id,
                    lance.nroLance,
                    etiqLance,
                    { lanceId: lance.id, fecha: fechaLance },
                );
                pushHallazgos(
                    validarNumeroRedes(arteObsId, arr.numeroRedes),
                    'imp_lances_arrastre',
                    lance.id,
                    lance.nroLance,
                    etiqLance,
                    { lanceId: lance.id, fecha: fechaLance },
                );
            }

            // Extensión palangre (OBS + ControlMareas)
            const pal = palangreByLance.get(lance.id);
            if (pal) {
                const palMarea = pal.palangreId ? palangreById.get(pal.palangreId) : undefined;
                const datosPalangreObj = {
                    fechaFinFilado: fmtFecha(pal.fechaFinFilado) || null,
                    horaFinFilado: pal.horaFinFilado,
                    gradosLatFinFilado: pal.gradosLatFinFilado,
                    minutosLatFinFiladoX100: pal.minutosLatFinFiladoX100,
                    gradosLonFinFilado: pal.gradosLonFinFilado,
                    minutosLonFinFiladoX100: pal.minutosLonFinFiladoX100,
                    profundidadFinFiladoM: pal.profundidadFinFiladoM,
                    fechaVirado: fmtFecha(pal.fechaVirado) || null,
                    horaIniVirado: pal.horaIniVirado,
                    gradosLatIniVirado: pal.gradosLatIniVirado,
                    minutosLatIniViradoX100: pal.minutosLatIniViradoX100,
                    gradosLonIniVirado: pal.gradosLonIniVirado,
                    minutosLonIniViradoX100: pal.minutosLonIniViradoX100,
                    profundidadIniViradoM: pal.profundidadIniViradoM,
                    largoLineaMadreM: pal.largoLineaMadreM,
                    tramosLineaMadre: pal.tramosLineaMadre,
                    anzuelosTotal: pal.anzuelosTotal,
                    anzuelosConCarnada: pal.anzuelosConCarnada,
                    anzuelosSinCarnada: pal.anzuelosSinCarnada,
                };
                pushHallazgos(
                    validarPalangre(datosLanceDomain, datosPalangreObj, anteriorPalangre),
                    'imp_lances_palangre',
                    lance.id,
                    lance.nroLance,
                    etiqLance,
                    { lanceId: lance.id, fecha: fechaLance ?? undefined },
                );
                anteriorPalangre = { lance: datosLanceDomain, palangre: datosPalangreObj };

                pushHallazgos(
                    validarPalangreDelLance(
                        datosPalangreObj,
                        palMarea ? { largoTramoM: palMarea.largoTramoM, anzuelosPorTramo: palMarea.anzuelosPorTramo } : null,
                    ),
                    'imp_lances_palangre',
                    lance.id,
                    lance.nroLance,
                    etiqLance,
                    { lanceId: lance.id, fecha: fechaLance ?? undefined },
                );

                // Regla ControlMareas: solapamiento estricto de palangre (fin virado N vs inicio filado N+1)
                if (fechaLance && lance.horaIni !== null && lance.horaIni !== undefined) {
                    const iniFiladoMin = instante({ fecha: fechaLance, hora: lance.horaIni });
                    if (palangrePrevioFinViradoMin !== null && iniFiladoMin < palangrePrevioFinViradoMin) {
                        hallazgos.push({
                            codigo: 'CM-PAL-001',
                            nivel: 'error',
                            modulo: 'lances',
                            mensaje: `El inicio de filado del lance ${lance.nroLance} es anterior al fin de virado del lance anterior.`,
                            tabla: 'imp_lances_palangre',
                            registroId: lance.id,
                            lanceId: lance.id,
                            nroLance: lance.nroLance,
                            etiqueta: etiqLance,
                            fecha: fechaLance,
                            campo: 'horaIni',
                        });
                    }
                }
                if (fechaFinLance && lance.horaFin !== null && lance.horaFin !== undefined) {
                    palangrePrevioFinViradoMin = instante({ fecha: fechaFinLance, hora: lance.horaFin });
                }
            }

            // Capturas del lance
            const capturasLance = lote.capturas.filter(c => c.lanceId === lance.id);
            if (capturasLance.length === 0) {
                hallazgos.push({
                    codigo: 'CONS-CAP-001',
                    nivel: 'advertencia',
                    modulo: 'lances',
                    mensaje: `El lance ${lance.nroLance} no tiene capturas registradas.`,
                    tabla: 'imp_capturas',
                    registroId: lance.id,
                    lanceId: lance.id,
                    nroLance: lance.nroLance,
                    etiqueta: etiqLance,
                    fecha: fechaLance ?? undefined,
                });
            } else {
                const itemsCaptura = capturasLance.map(c => ({
                    especieId: c.especieId ?? '',
                    tipoDatoCaptura: c.tipoDatoCaptura,
                    datoCapturaX100: c.datoCapturaX100,
                    tipoDatoDescarte: c.tipoDatoDescarte,
                    datoDescarteX100: c.datoDescarteX100,
                    piezas: c.piezas,
                }));
                pushHallazgos(
                    validarCapturas(itemsCaptura, {
                        capturaTotalG: lance.capturaTotalG,
                        tipoArte: datos.tipoArte,
                        nombreEspecie: (id) => especieById.get(id)?.nombreVulgar,
                        codigoEspecie: (id) => especieById.get(id)?.codigoInidep ?? undefined,
                    }),
                    'imp_capturas',
                    lance.id,
                    lance.nroLance,
                    `${etiqLance} · Capturas`,
                    { lanceId: lance.id, fecha: fechaLance ?? undefined },
                );
            }

            // Muestras y submuestras del lance
            const muestrasLance = lote.muestras.filter(m => m.lanceId === lance.id);
            const calcCapturas = calcularCapturas(
                capturasLance.map(c => ({
                    especieId: c.especieId ?? '',
                    tipoDatoCaptura: c.tipoDatoCaptura,
                    datoCapturaX100: c.datoCapturaX100,
                    tipoDatoDescarte: c.tipoDatoDescarte,
                    datoDescarteX100: c.datoDescarteX100,
                    piezas: c.piezas,
                })),
                lance.capturaTotalG,
            );

            for (const muestra of muestrasLance) {
                const freqs = lote.detallesTalla.filter(f => f.muestraId === muestra.id);
                const estadios = lote.detallesEstadio.filter(e => e.muestraId === muestra.id);
                const ejems = lote.submuestras.filter(s => s.muestraId === muestra.id);
                const espInfo = muestra.especieId ? especieById.get(muestra.especieId) : undefined;
                const capIdx = capturasLance.findIndex(c => c.especieId === muestra.especieId);
                const capturaEspecieG = capIdx >= 0 ? calcCapturas.items[capIdx]?.capturaG : null;

                const espNombreMuestra = espInfo?.nombreVulgar ?? 'Sin especie';
                const etiqMuestra = `${etiqLance} · Muestra #${muestra.numeroOrden} (${espNombreMuestra})`;

                pushHallazgos(
                    validarMuestra(
                        {
                            especieId: muestra.especieId ?? '',
                            origen: muestra.origen,
                            pesoMuestraG: muestra.pesoMuestraG,
                            pesoBrutoG: muestra.pesoBrutoG,
                            mareaProductoId: muestra.mareaProductoId,
                            categoria: muestra.categoria,
                            pesoMachosG: muestra.pesoMachosG,
                            pesoHembrasG: muestra.pesoHembrasG,
                            pesoDescartadoG: muestra.pesoDescartadoG,
                            ejemplaresDescartados: muestra.ejemplaresDescartados,
                            intervaloX10: muestra.intervaloX10,
                            discriminaSexo: muestra.discriminaSexo,
                            conEstadio: muestra.conEstadio,
                            cargaPorEjemplares: muestra.cargaPorEjemplares,
                        },
                        freqs,
                        {
                            codigoEspecie: espInfo?.codigoInidep ?? undefined,
                            especieConCaptura: capIdx >= 0,
                            capturaEspecieG,
                        },
                        estadios.filter(e => e.sexo === 1 || e.sexo === 2).map(e => ({
                            tallaX10: e.tallaX10,
                            sexo: e.sexo as 1 | 2,
                            estadio: e.estadio,
                            cantidad: e.cantidad,
                        })),
                    ),
                    'imp_muestras',
                    muestra.id,
                    lance.nroLance,
                    etiqMuestra,
                    { lanceId: lance.id, muestraId: muestra.id, especieNombre: espNombreMuestra, fecha: fechaLance ?? undefined },
                );

                if (ejems.length > 0) {
                    const ejemsDomain = ejems.map(e => ({
                        nroEjemplar: e.nroEjemplar,
                        sexo: e.sexo,
                        estadio: e.estadio,
                        largoTotalMm: e.largoTotalMm,
                        largoEstandarMm: e.largoEstandarMm,
                        pesoTotalGX10: e.pesoTotalGX10,
                        pesoGonadaGX10: e.pesoGonadaGX10,
                        pesoHigadoGX10: e.pesoHigadoGX10,
                        pesoEvisceradoGX10: e.pesoEvisceradoGX10,
                        replecionGastrica: e.replecionGastrica,
                        edad: e.edad,
                        contenidoGastrico: lote.contenidosGastricos
                            .filter(cg => cg.ejemplarId === e.id)
                            .map(cg => ({ grupoCodigo: cg.grupoCodigo, porcentajeX10: cg.porcentajeX10, piezas: cg.piezas })),
                    }));

                    pushHallazgos(
                        validarSubmuestra(ejemsDomain, {
                            tipoMuestra: muestra.tipo,
                            pesoMuestraG: muestra.pesoMuestraG,
                        }),
                        'imp_submuestras',
                        muestra.id,
                        lance.nroLance,
                        `${etiqMuestra} · Submuestra`,
                        { lanceId: lance.id, muestraId: muestra.id, especieNombre: espNombreMuestra, fecha: fechaLance ?? undefined },
                    );

                    if (muestra.cargaPorEjemplares) {
                        pushHallazgos(
                            validarCargaPorEjemplares(ejemsDomain, {
                                unidadTalla: muestra.unidadTalla as 'mm' | 'cm',
                                modoMedicion: muestra.modoMedicion,
                                intervaloX10: muestra.intervaloX10,
                                discriminaSexo: muestra.discriminaSexo,
                                conEstadio: muestra.conEstadio,
                            }),
                            'imp_submuestras',
                            muestra.id,
                            lance.nroLance,
                            `${etiqMuestra} · Submuestra`,
                            { lanceId: lance.id, muestraId: muestra.id, especieNombre: espNombreMuestra, fecha: fechaLance ?? undefined },
                        );
                    }
                }
            }
        }

        // 4. Producción y balance diario/acumulado
        for (const prod of lote.producciones) {
            const mp = mareaProductoById.get(prod.mareaProductoId);
            const codProd = mp?.productoId ? (productoById.get(mp.productoId)?.codigo ?? '') : '';
            const espObj = mp?.especieId ? especieById.get(mp.especieId) : undefined;
            const espInidep = espObj?.codigoInidep ?? '';
            const espNombreProd = espObj?.nombreVulgar ?? 'Sin especie';
            const fechaProd = fmtFecha(prod.fecha);
            const etiqProd = `Producción ${fechaProd} (${espNombreProd}${codProd ? ` - ${codProd}` : ''})`;

            pushHallazgos(
                validarRegistroProduccion({
                    fecha: fechaProd,
                    mareaProductoId: prod.mareaProductoId,
                    categoria: prod.categoria,
                    pesoG: prod.pesoG,
                    lanceId: prod.lanceId,
                }),
                'imp_producciones',
                prod.id,
                undefined,
                etiqProd,
                { especieNombre: espNombreProd, fecha: fechaProd },
            );

            if (espInidep === '5139030101' && datos.tipoBuque !== 'fresquero') {
                pushHallazgos(
                    validarRegistroLangostino({ categoria: prod.categoria, cajas: prod.cajas }, codProd),
                    'imp_producciones',
                    prod.id,
                    undefined,
                    etiqProd,
                    { especieNombre: espNombreProd, fecha: fechaProd },
                );
            }
            if (espInidep === '7218280201') {
                pushHallazgos(
                    validarRegistroBolsas({ categoria: prod.categoria, bolsas: prod.bolsas, piezas: prod.piezas }, codProd),
                    'imp_producciones',
                    prod.id,
                    undefined,
                    etiqProd,
                    { especieNombre: espNombreProd, fecha: fechaProd },
                );
            }
        }

        // Balance captura vs producción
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
            const fechaRef = datos.tipoArte === 'palangre' && pal?.fechaVirado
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
            const mp = mareaProductoById.get(p.mareaProductoId);
            return {
                fecha: fmtFecha(p.fecha),
                especieId: mp?.especieId ?? '',
                pesoG: p.pesoG ?? 0,
                factorConversionX100: mp?.factorConversionX100 ?? 100,
            };
        });

        if (datos.tipoArte === 'palangre') {
            const bal = balanceAcumulado(capturasDelDia, produccionDelDia);
            for (const fila of bal) {
                const nomEsp = especieById.get(fila.especieId)?.nombreVulgar ?? 'Especie';
                pushHallazgos(
                    fila.hallazgos,
                    'imp_producciones',
                    undefined,
                    undefined,
                    `Balance acumulado (${nomEsp})`,
                    { especieNombre: nomEsp },
                );
            }
        } else if (capturasDelDia.length > 0 && produccionDelDia.length > 0) {
            const remanentes = lote.remanentes.map(r => ({
                fecha: fmtFecha(r.fecha),
                especieId: r.especieId ?? '',
                remanenteG: r.remanenteG,
            }));
            const bal = balanceDiario(capturasDelDia, produccionDelDia, remanentes);
            for (const fila of bal) {
                const nomEsp = especieById.get(fila.especieId)?.nombreVulgar ?? 'Especie';
                pushHallazgos(
                    fila.hallazgos,
                    'imp_producciones',
                    undefined,
                    undefined,
                    `Balance ${fila.fecha} (${nomEsp})`,
                    { especieNombre: nomEsp, fecha: fila.fecha },
                );
            }
        }

        // 5. Pozos, cajones y consistencia de marea
        lote.pozosBuque.forEach((pozo, idx) => {
            pushHallazgos(
                validarPozo({
                    geometria: pozo.geometria,
                    cubicajeM3X100: pozo.cubicajeM3X100,
                    toneladasX10: pozo.toneladasX10,
                    cajonesTotales: pozo.cajonesTotales,
                }, idx),
                'imp_pozos_buque',
                pozo.id,
                undefined,
                `Pozo #${idx + 1}`,
            );
        });

        lote.cajonesBuque.forEach((cajon, idx) => {
            pushHallazgos(
                validarCajon({
                    nombre: cajon.nombre,
                    cubicajeM3X10000: cajon.cubicajeM3X10000,
                    pesoKgX10: cajon.pesoKgX10,
                }, idx),
                'imp_cajones_buque',
                cajon.id,
                undefined,
                `Cajón "${cajon.nombre || idx + 1}"`,
            );
        });

        if (!lote.fichaBuque) {
            hallazgos.push({
                codigo: 'CONS-MAR-001',
                nivel: 'advertencia',
                modulo: 'buque',
                mensaje: 'La marea no contiene ficha técnica relevada del buque.',
                tabla: 'imp_fichas_buque',
                etiqueta: 'Ficha del buque',
            });
        }
        if (lote.muestras.length === 0) {
            hallazgos.push({
                codigo: 'CONS-MAR-002',
                nivel: 'advertencia',
                modulo: 'muestras',
                mensaje: 'La marea no contiene muestras biológicas registradas.',
                tabla: 'imp_muestras',
                etiqueta: 'Muestras biológicas',
            });
        }
        if (!lote.informeMarea) {
            hallazgos.push({
                codigo: 'CONS-MAR-003',
                nivel: 'advertencia',
                modulo: 'buque',
                mensaje: 'La marea no contiene textos del informe final.',
                tabla: 'imp_informes_marea',
                etiqueta: 'Informe de marea',
            });
        }

        // Suprimir unused warning si arteById no se usó directamente aquí
        void arteById;

        return this.armarResultado(lote.id, hallazgos, lote.advertenciasAceptadas);
    }

    private armarResultado(
        loteId: string,
        hallazgos: HallazgoUbicado[],
        aceptadas: Array<{ codigoRegla: string; tabla: string; registroId: string | null; campo: string | null; comentario: string }>,
    ): ResultadoValidacionLote {
        const errores: HallazgoUbicado[] = [];
        const advertencias: HallazgoUbicado[] = [];

        for (const h of hallazgos) {
            if (h.nivel === 'error') {
                errores.push(h);
            } else {
                const match = aceptadas.find(
                    a =>
                        a.codigoRegla === h.codigo &&
                        a.tabla === h.tabla &&
                        (a.registroId ?? null) === (h.registroId ?? null) &&
                        (a.campo ?? null) === (h.campo ?? null),
                );
                advertencias.push({
                    ...h,
                    aceptada: !!match,
                    comentarioAceptacion: match?.comentario,
                });
            }
        }

        const advertenciasPendientes = advertencias.filter(a => !a.aceptada).length;

        return {
            loteId,
            errores,
            advertencias,
            resumen: {
                totalErrores: errores.length,
                totalAdvertencias: advertencias.length,
                advertenciasPendientes,
                aptoParaConsolidar: errores.length === 0,
            },
        };
    }
}
