import { esLista, propiedadesDe, propiedadesDeLaMarea } from './armado-marea';
import { ARBOL, Nodo, TABLA_ARTES, modelos } from './volcado-marea';

/**
 * Qué se puede corregir y con qué valores. La lista de datos y sus tipos salen del contrato de OBS 2027; los límites,
 * de los formularios de OBS 2027 (apps/desktop/src/shared/esquemas.ts).
 *
 * Acá solo se rechaza lo que no puede ser un dato (una hora 25:00, un texto en un número). Lo que no cumple una regla se
 * guarda y lo señala la validación: corregir una marea lleva a veces varios pasos.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Entidad {
    nodo: Nodo;
    /** Clave en el archivo de la marea. */
    nombre: string;
    modelo: string;
    tabla: string;
    /** El registro que la contiene, si la fila lo indica. */
    contenedor: Entidad | null;
    lista: boolean;
    campos: Record<string, any>;
    hijos: Record<string, Entidad>;
}

export const MODELO_ARTES = 'ImpMareaArte';
/** Partes que se guardan junto con el formulario del registro que las contiene. */
const EN_EL_FORMULARIO = new Set([
    'categoriasBlock', 'lamparas', 'arrastre', 'palangre', 'potera', 'capturas', 'frecuencias', 'frecuenciasEstadio', 'ejemplares',
    'contenidoGastrico', 'piezas', 'cotas',
]);
export const seGuardaConSuContenedor = (e: Entidad) => EN_EL_FORMULARIO.has(e.nombre);

export const ENTIDADES = new Map<string, Entidad>();

function describir(nodo: Nodo, nombre: string, propiedades: Record<string, any>, lista: boolean, contenedor: Entidad | null): Entidad {
    const aparte = new Set(['id', ...(nodo.afuera ?? []), ...Object.keys(nodo.hijos ?? {})]);
    const entidad: Entidad = {
        nodo,
        nombre,
        modelo: nodo.modelo,
        tabla: modelos.get(nodo.modelo)!.tabla,
        contenedor: nodo.padre ? contenedor : null,
        lista,
        campos: Object.fromEntries(Object.entries(propiedades).filter(([c]) => !aparte.has(c))),
        hijos: {},
    };
    ENTIDADES.set(nodo.modelo, entidad);
    for (const [clave, hijo] of Object.entries(nodo.hijos ?? {})) {
        if (hijo.sinTraducir) continue;
        const sub = propiedades[clave];
        entidad.hijos[clave] = describir(hijo, clave, propiedadesDe(sub)!, esLista(sub), entidad);
    }
    return entidad;
}
describir(ARBOL, 'marea', propiedadesDeLaMarea(), false, null);

const POR_TABLA = new Map([...ENTIDADES.values()].map((e) => [e.tabla, e]));
export const entidadDeTabla = (tabla: string) => POR_TABLA.get(tabla);
export const tablaDe = (modelo: string) => (modelo === MODELO_ARTES ? TABLA_ARTES : ENTIDADES.get(modelo)!.tabla);
export const modeloDe = (tabla: string) => (tabla === TABLA_ARTES ? MODELO_ARTES : POR_TABLA.get(tabla)?.modelo);

// ── Valores ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Mínimo y máximo de los enteros, por nombre del dato. Los demás no pueden ser negativos. */
const LIMITES: [RegExp, number, number][] = [
    [/^hora/, 0, 1439],
    [/^minutos(Lat|Lon)/, 0, 5999],
    [/^grados(Lat|Lon)/, 0, 90],
    [/^rumbo/, 0, 359],
    [/^temperatura/, -1000, 1000],
    [/^porcentajeX10$/, 0, 1000],
    [/^(nroLance|numero|nroEjemplar|numeroMareaBuque|tallaX10|intervaloX10)$/, 1, 100_000],
    [/^anioMareaBuque$/, 1900, 2999],
    [/^estadio$/, 1, 9],
    [/^(largoTotalMm|largoEstandarMm|nidamentalMm|hectocotilo.*)$/, 1, 100_000],
];
const ENTERO_MAXIMO = 2_147_483_647;

const LARGO_DE_TEXTO: Record<string, number> = {
    observador: 80, empresa: 80, sistemaFrio: 80, sistemaCamaras: 80, proteccionRelingaInferior: 80, matricula: 30, senalDistintiva: 30,
    modalidad: 30, materialLineaMadre: 30, tipoAnzuelo: 30, carnada: 30, color: 30, categoria: 40, grupoCodigo: 10, comentarios: 500,
    observaciones: 200, valObservaciones: 1000, categorias: 20_000, texto: 20_000,
};
const LARGO_POR_ENTIDAD: Record<string, number> = { informe: 20_000 };

/** Lo que va en un registro nuevo si no se indica. */
const VALORES_INICIALES: Record<string, unknown> = {
    presenciado: true, tipoDatoDescarte: 0, datoDescarteX100: 0, machos: 0, hembras: 0, indeterminados: 0, langostinoMachosMaduros: 0,
    langostinoHembrasMaduras: 0, langostinoHembrasImpregnadas: 0, tipo: 1, origen: 0, unidadTalla: 'cm', modoMedicion: 0, intervaloX10: 10,
    discriminaSexo: true, eje: '',
};

const admiteNulo = (esquema: any) => [esquema.type].flat().includes('null') || !!(esquema.anyOf ?? esquema.oneOf)?.some((s: any) => s.type === 'null');

export function valorInicial(entidad: Entidad, campo: string): unknown {
    const esquema = entidad.campos[campo];
    if (admiteNulo(esquema)) return null;
    if (campo in VALORES_INICIALES && !(campo === 'tipo' && entidad.nombre !== 'muestras')) return VALORES_INICIALES[campo];
    if (esquema.type === 'boolean') return false;
    return esquema.type === 'number' ? 0 : undefined;
}

/** El valor listo para guardar, en la forma del archivo. Lanza un texto con el motivo si no es un dato posible. */
export function leerValor(entidad: Entidad, campo: string, valor: any): any {
    const esquema = entidad.campos[campo];
    const limpio = typeof valor === 'string' ? valor.trim() : valor;
    if (esquema.enum?.includes(limpio)) return limpio;
    if (limpio === null || limpio === undefined || limpio === '') {
        if (admiteNulo(esquema)) return null;
        throw 'es obligatorio';
    }
    if (esquema.enum) throw 'no es una opción válida';
    const tipos: string[] = [esquema.type].flat();
    if (tipos.includes('boolean')) {
        if (typeof limpio !== 'boolean') throw 'debe ser sí o no';
    } else if (tipos.includes('integer')) {
        if (!Number.isInteger(limpio)) throw 'debe ser un número entero';
        const [, minimo, maximo] = LIMITES.find(([patron]) => patron.test(campo)) ?? [null, 0, ENTERO_MAXIMO];
        if (limpio < minimo || limpio > maximo) throw maximo === ENTERO_MAXIMO ? 'no puede ser negativo ni tan grande' : `debe estar entre ${minimo} y ${maximo}`;
    } else if (tipos.includes('number')) {
        if (typeof limpio !== 'number' || !Number.isFinite(limpio)) throw 'debe ser un número';
    } else {
        if (typeof limpio !== 'string') throw 'debe ser un texto';
        if (esquema.pattern) {
            if (!new RegExp(esquema.pattern).test(limpio)) throw 'no es válido';
            // El patrón de la fecha admite un 31 de febrero
            if (/^\d{4}-\d{2}-\d{2}$/.test(limpio) && !esFecha(limpio)) throw 'no es una fecha del calendario';
        } else {
            const maximo = LARGO_POR_ENTIDAD[entidad.nombre] ?? LARGO_DE_TEXTO[campo] ?? 60;
            if (limpio.length > maximo) throw `admite hasta ${maximo} caracteres`;
        }
    }
    return limpio;
}

function esFecha(texto: string): boolean {
    const fecha = new Date(`${texto}T00:00:00.000Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(texto);
}
