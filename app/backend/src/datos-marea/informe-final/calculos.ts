/** Cálculos del informe final, portados de ControlMareas (MareaReportService y MareaSummaryService). Funciones puras. */
import { TALLA_JUVENIL_CM } from '../../obs-domain';
import type { CapturaInforme, EspecieInforme, EtapaInforme, FrecuenciaInforme, LanceInforme, ProduccionInforme } from './tipos';

export const CODIGO_LANGOSTINO = '5139030101';
export const CODIGO_MERLUZA_COMUN = '7210040101';
/** Ejemplares mínimos para informar una distribución de tallas, y para separarla por sexo. */
export const MINIMO_EJEMPLARES = 10;
/** Parte de la producción a partir de la cual una especie es objetivo (o secundaria de una etapa). */
export const UMBRAL_PRODUCCION = 0.2;

const suma = <T>(filas: T[], valor: (f: T) => number) => filas.reduce((s, f) => s + valor(f), 0);
const distintos = <T>(filas: T[]) => new Set(filas).size;

export const diasDePesca = (lances: LanceInforme[]) => distintos(lances.map((l) => l.fecha));
export const porcentaje = (parte: number, total: number) => (total > 0 ? (parte * 100) / total : 0);

const capturas = (lances: LanceInforme[]) => lances.flatMap((l) => l.capturas);
export const capturaKg = (lances: LanceInforme[]) => suma(capturas(lances), (c) => c.capturaKg);
export const descarteKg = (lances: LanceInforme[]) => suma(capturas(lances), (c) => c.descarteKg);

function agrupar<T>(filas: T[], clave: (f: T) => string): Map<string, T[]> {
    const grupos = new Map<string, T[]>();
    for (const fila of filas) {
        const k = clave(fila);
        const grupo = grupos.get(k);
        if (grupo) grupo.push(fila);
        else grupos.set(k, [fila]);
    }
    return grupos;
}

/** Totales de un conjunto de lances: una fila de tabla, sea de especie, de área o el total. */
export interface FilaPesca {
    capturaKg: number;
    descarteKg: number;
    porcentajeDescarte: number;
    piezas: number;
    lances: number;
    dias: number;
    horas: number;
    anzuelos: number;
    capturaPorMilAnzuelos: number;
    /** Calamar */
    kgPorLineaHora: number;
    piezasPorMilAnzuelos: number;
}

function filaPesca(lances: LanceInforme[], items: CapturaInforme[]): FilaPesca {
    const captura = suma(items, (c) => c.capturaKg);
    const descarte = suma(items, (c) => c.descarteKg);
    const piezas = suma(items, (c) => c.piezas);
    const anzuelos = suma(lances, (l) => l.anzuelos ?? 0);
    const lineaHoras = suma(lances, (l) => (l.lineas ?? 0) * l.horas);
    return {
        capturaKg: captura,
        descarteKg: descarte,
        porcentajeDescarte: porcentaje(descarte, captura),
        piezas,
        lances: lances.length,
        dias: diasDePesca(lances),
        horas: suma(lances, (l) => l.horas),
        anzuelos,
        kgPorLineaHora: lineaHoras > 0 ? captura / lineaHoras : 0,
        capturaPorMilAnzuelos: anzuelos > 0 ? (captura * 1000) / anzuelos : 0,
        piezasPorMilAnzuelos: anzuelos > 0 ? (piezas * 1000) / anzuelos : 0,
    };
}

export interface TablaPesca<T> {
    filas: (T & FilaPesca)[];
    total: FilaPesca;
}

export function tablaEspecies(lances: LanceInforme[]): TablaPesca<{ especie: EspecieInforme }> {
    const items = lances.flatMap((lance) => lance.capturas.map((c) => ({ ...c, lance })));
    const filas = [...agrupar(items, (i) => i.especie.id).values()].map((grupo) => ({
        especie: grupo[0].especie,
        ...filaPesca([...new Set(grupo.map((i) => i.lance))], grupo),
    }));
    filas.sort((a, b) => b.capturaKg - a.capturaKg || a.especie.nombreCientifico.localeCompare(b.especie.nombreCientifico));
    return { filas, total: filaPesca(lances, items) };
}

export function tablaAreas(lances: LanceInforme[]): TablaPesca<{ area: string }> {
    const filas = [...agrupar(lances, (l) => l.cuadrado ?? 'S/D')].map(([area, grupo]) => ({
        area,
        ...filaPesca(grupo, capturas(grupo)),
    }));
    filas.sort((a, b) => b.capturaKg - a.capturaKg || a.area.localeCompare(b.area));
    return { filas, total: filaPesca(lances, capturas(lances)) };
}

export interface FilaProduccion {
    especie: EspecieInforme;
    producto: string;
    categoria: string | null;
    kg: number;
    blocks: number;
    /** Todos los factores usados con ese producto (ControlMareas mostraba solo el primero) */
    factores: number[];
}

export function tablaProduccion(produccion: ProduccionInforme[]): FilaProduccion[] {
    const grupos = agrupar(produccion, (p) => JSON.stringify([p.especie.id, p.producto, p.categoria]));
    return [...grupos.values()]
        .map((grupo) => ({
            especie: grupo[0].especie,
            producto: grupo[0].producto,
            categoria: grupo[0].categoria,
            kg: suma(grupo, (p) => p.kg),
            blocks: suma(grupo, (p) => p.blocks ?? 0),
            factores: [...new Set(grupo.flatMap((p) => (p.factor === null ? [] : [p.factor])))],
        }))
        .sort((a, b) => b.kg - a.kg);
}

export interface Estadisticas {
    n: number;
    media: number;
    desvio: number;
    /** Parte de la muestra que representa la fila, de 0 a 100 */
    porcentaje: number;
    sumaX: number;
    /** Suma de cuadrados. ControlMareas informaba (ΣX)² / (N − 1); se corrigió por decisión del 27/12/2026. */
    sumaX2: number;
    porcentajeJuveniles: number | null;
}

function estadisticas(
    frecuencias: FrecuenciaInforme[],
    cantidad: (f: FrecuenciaInforme) => number,
    totalMuestra: number,
    limite: number | null,
): Estadisticas {
    const n = suma(frecuencias, cantidad);
    const sumaX = suma(frecuencias, (f) => f.talla * cantidad(f));
    const media = n > 0 ? sumaX / n : 0;
    const desvios = suma(frecuencias, (f) => (f.talla - media) ** 2 * cantidad(f));
    return {
        n,
        media,
        desvio: n > 1 ? Math.sqrt(desvios / (n - 1)) : 0,
        porcentaje: porcentaje(n, totalMuestra),
        sumaX,
        sumaX2: suma(frecuencias, (f) => f.talla ** 2 * cantidad(f)),
        porcentajeJuveniles:
            limite === null ? null : porcentaje(suma(frecuencias.filter((f) => f.talla < limite), cantidad), n),
    };
}

export interface DistribucionTallas {
    especie: EspecieInforme;
    descarte: boolean;
    unidad: 'cm' | 'mm';
    /** Talla de juvenil, en la unidad de la distribución; null si la especie no la tiene */
    tallaJuvenil: number | null;
    /** true: sin sexos, o alguno con menos de 10 ejemplares; se informa solo el total */
    soloTotal: boolean;
    filas: ({ sexo: 'Machos' | 'Hembras' | 'Indeterminado' | 'Total' } & Estadisticas)[];
    /** Frecuencia relativa de cada talla, sobre el total de la muestra, para el gráfico */
    curva: FrecuenciaInforme[];
}

const ejemplares = (f: FrecuenciaInforme) => f.machos + f.hembras + f.indeterminados;

export const unidadDeTalla = (codigoInidep: string | null): 'cm' | 'mm' =>
    codigoInidep === CODIGO_LANGOSTINO || codigoInidep === '5702150101' ? 'mm' : 'cm';

/** Una distribución por especie y tipo de muestra, ordenadas por los kilos capturados de la especie. */
export function distribucionesTallas(lances: LanceInforme[]): DistribucionTallas[] {
    const kilos = new Map(tablaEspecies(lances).filas.map((f) => [f.especie.id, f.capturaKg]));
    const grupos = agrupar(lances.flatMap((l) => l.muestras), (m) => `${m.especie.id}|${m.descarte ? 1 : 0}`);

    const distribuciones = [...grupos.values()].flatMap((muestras) => {
        const especie = muestras[0].especie;
        const porTalla = agrupar(muestras.flatMap((m) => m.frecuencias), (f) => String(f.talla));
        const tallas = [...porTalla.values()]
            .map((f) => ({
                talla: f[0].talla,
                machos: suma(f, (x) => x.machos),
                hembras: suma(f, (x) => x.hembras),
                indeterminados: suma(f, (x) => x.indeterminados),
            }))
            .sort((a, b) => a.talla - b.talla);

        const total = suma(tallas, ejemplares);
        if (total < MINIMO_EJEMPLARES) return [];

        const machos = suma(tallas, (f) => f.machos);
        const hembras = suma(tallas, (f) => f.hembras);
        const soloTotal =
            machos + hembras === 0 ||
            (especie.codigoInidep !== CODIGO_LANGOSTINO && (machos < MINIMO_EJEMPLARES || hembras < MINIMO_EJEMPLARES));

        const unidad = unidadDeTalla(especie.codigoInidep);
        // La talla de juvenil es de largo total y está en cm
        const limiteCm = muestras.every((m) => m.modoMedicion === 0) ? TALLA_JUVENIL_CM[especie.codigoInidep ?? ''] : undefined;
        const limite = limiteCm === undefined ? null : unidad === 'mm' ? limiteCm * 10 : limiteCm;

        const fila = (sexo: DistribucionTallas['filas'][number]['sexo'], cantidad: (f: FrecuenciaInforme) => number) => ({
            sexo,
            ...estadisticas(tallas, cantidad, total, limite),
        });
        // Sin separar sexos, los ejemplares van juntos como indeterminados
        const porSexo = soloTotal
            ? [fila('Indeterminado', ejemplares)]
            : [fila('Machos', (f) => f.machos), fila('Hembras', (f) => f.hembras), fila('Indeterminado', (f) => f.indeterminados)];

        return [
            {
                especie,
                descarte: muestras[0].descarte,
                unidad,
                tallaJuvenil: limite,
                soloTotal,
                filas: [...porSexo, fila('Total', ejemplares)],
                curva: tallas.map((f) => ({
                    talla: f.talla,
                    machos: porcentaje(f.machos, total),
                    hembras: porcentaje(f.hembras, total),
                    indeterminados: porcentaje(f.indeterminados, total),
                })),
            },
        ];
    });

    return distribuciones.sort(
        (a, b) =>
            (kilos.get(b.especie.id) ?? 0) - (kilos.get(a.especie.id) ?? 0) ||
            a.especie.nombreCientifico.localeCompare(b.especie.nombreCientifico) ||
            Number(a.descarte) - Number(b.descarte),
    );
}

// ---------------------------------------------------------------------------
// Resumen
// ---------------------------------------------------------------------------

export interface EspecieResumen {
    especie: EspecieInforme;
    capturaKg: number;
    descarteKg: number;
}

function especieResumen(especie: EspecieInforme, lances: LanceInforme[]): EspecieResumen {
    const items = capturas(lances).filter((c) => c.especie.id === especie.id);
    return { especie, capturaKg: suma(items, (c) => c.capturaKg), descarteKg: suma(items, (c) => c.descarteKg) };
}

/** Especies con al menos el 20 % de la producción, de mayor a menor captura. */
function especiesProducidas(produccion: ProduccionInforme[]): EspecieInforme[] {
    const total = suma(produccion, (p) => p.kg);
    if (total <= 0) return [];
    return [...agrupar(produccion, (p) => p.especie.id).values()]
        .filter((grupo) => suma(grupo, (p) => p.kg) / total >= UMBRAL_PRODUCCION)
        .map((grupo) => grupo[0].especie);
}

export interface EtapaResumen {
    etapa: EtapaInforme;
    capturaKg: number;
    descarteKg: number;
    lances: number;
    dias: number;
    cuadrados: string[];
    masLances: { cuadrado: string; lances: number; capturaKg: number } | null;
    mayorCaptura: { cuadrado: string; lances: number; capturaKg: number } | null;
    objetivo: EspecieResumen | null;
    secundarias: EspecieResumen[];
}

export function resumirEtapa(etapa: EtapaInforme): EtapaResumen {
    const cuadrados = [...agrupar(etapa.lances.filter((l) => l.cuadrado !== null), (l) => l.cuadrado!)].map(
        ([cuadrado, grupo]) => ({ cuadrado, lances: grupo.length, capturaKg: capturaKg(grupo) }),
    );
    const masLances = [...cuadrados].sort((a, b) => b.lances - a.lances || b.capturaKg - a.capturaKg)[0] ?? null;
    const mayorCaptura = [...cuadrados].sort((a, b) => b.capturaKg - a.capturaKg)[0] ?? null;

    const objetivo = etapa.especieObjetivo;
    const producidas = new Set(especiesProducidas(etapa.produccion).map((e) => e.id));
    const especies = new Map(capturas(etapa.lances).map((c) => [c.especie.id, c.especie]));
    const secundarias = [...especies.values()]
        .filter((e) => e.id !== objetivo?.id)
        .filter(
            (e) =>
                producidas.has(e.id) ||
                (objetivo?.codigoInidep === CODIGO_LANGOSTINO && e.codigoInidep === CODIGO_MERLUZA_COMUN),
        )
        .map((e) => especieResumen(e, etapa.lances))
        .filter((e) => e.capturaKg > 0)
        .sort((a, b) => b.capturaKg - a.capturaKg);

    return {
        etapa,
        capturaKg: capturaKg(etapa.lances),
        descarteKg: descarteKg(etapa.lances),
        lances: etapa.lances.length,
        dias: diasDePesca(etapa.lances),
        cuadrados: cuadrados.map((c) => c.cuadrado).sort(),
        masLances,
        mayorCaptura,
        objetivo: objetivo ? especieResumen(objetivo, etapa.lances) : null,
        secundarias,
    };
}

export interface Viaje {
    numero: number;
    fechaInicio: string;
    fechaFin: string;
    etapas: EtapaResumen[];
}

/**
 * Cada etapa es un viaje, salvo que haya prospección y falten puertos intermedios: entonces un viaje reúne las etapas
 * desde una zarpada hasta un arribo.
 */
export function viajes(etapas: EtapaResumen[]): Viaje[] {
    const agruparEtapas =
        etapas.some((e) => e.etapa.tipo === 'EP') && etapas.some((e) => !e.etapa.puertoZarpada || !e.etapa.puertoArribo);
    const grupos: EtapaResumen[][] = [];
    let abierto: EtapaResumen[] | null = null;
    for (const e of etapas) {
        if (!agruparEtapas || !abierto || e.etapa.puertoZarpada) grupos.push((abierto = []));
        abierto.push(e);
        if (e.etapa.puertoArribo) abierto = null;
    }
    return grupos.map((grupo, i) => ({
        numero: i + 1,
        fechaInicio: grupo[0].etapa.fechaZarpada,
        fechaFin: grupo[grupo.length - 1].etapa.fechaArribo ?? grupo[grupo.length - 1].etapa.fechaZarpada,
        etapas: grupo,
    }));
}

export interface MuestrasEspecie {
    especie: EspecieInforme;
    captura: number;
    descarte: number;
}

export interface ResumenMarea {
    viajes: Viaje[];
    capturaKg: number;
    descarteKg: number;
    lances: number;
    dias: number;
    objetivos: EspecieResumen[];
    muestras: MuestrasEspecie[];
}

export function resumirMarea(etapas: EtapaInforme[]): ResumenMarea {
    const ordenadas = [...etapas].sort((a, b) => a.fechaZarpada.localeCompare(b.fechaZarpada) || a.numero - b.numero);
    const lances = ordenadas.flatMap((e) => e.lances);
    const muestras = [...agrupar(lances.flatMap((l) => l.muestras), (m) => m.especie.id).values()]
        .map((grupo) => ({
            especie: grupo[0].especie,
            captura: grupo.filter((m) => !m.descarte).length,
            descarte: grupo.filter((m) => m.descarte).length,
        }))
        .sort((a, b) => b.captura - a.captura || b.descarte - a.descarte);

    return {
        viajes: viajes(ordenadas.map(resumirEtapa)),
        capturaKg: capturaKg(lances),
        descarteKg: descarteKg(lances),
        lances: lances.length,
        dias: diasDePesca(lances),
        objetivos: especiesProducidas(ordenadas.flatMap((e) => e.produccion))
            .map((e) => especieResumen(e, lances))
            .sort((a, b) => b.capturaKg - a.capturaKg),
        muestras,
    };
}
