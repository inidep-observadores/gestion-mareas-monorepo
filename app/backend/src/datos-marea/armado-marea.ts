import { calcularCapturas } from '../obs-domain';
import { esquemaActual } from './archivo-marea';
import { ARBOL, CATALOGO_DE_CAMPO, EntidadCatalogo, Nodo, modelos } from './volcado-marea';

/**
 * Lo inverso del volcado: arma el árbol de una marea a partir de las filas de `import.imp_*`.
 *
 * Las claves y su orden salen del contrato de OBS 2027, así que un dato nuevo del formato se exporta sin tocar esto.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Propiedades = Record<string, any>;

/** Propiedades de un objeto del JSON Schema, atravesando listas y anulables. Null si es un dato simple. */
export function propiedadesDe(esquema: any): Propiedades | null {
    const opcion = (esquema.anyOf ?? esquema.oneOf)?.find((s: any) => s.type !== 'null');
    if (opcion) return propiedadesDe(opcion);
    if (esquema.items) return propiedadesDe(esquema.items);
    return esquema.properties ?? null;
}

let esquema: any;
export const propiedadesDeLaMarea = (): Propiedades => propiedadesDe((esquema ??= esquemaActual()).properties.marea)!;
export const propiedadesDeCatalogo = (catalogo: string): Propiedades =>
    propiedadesDe((esquema ??= esquemaActual()).properties.catalogos.properties[catalogo])!;

export const esLista = (s: any): boolean => s.type === 'array';

export function aJson(valor: any, tipo: string): any {
    if (valor === null || valor === undefined) return null;
    if (tipo === 'DateTime') return (valor as Date).toISOString().slice(0, 10);
    if (tipo === 'Bytes') return Buffer.from(valor).toString('base64');
    return valor;
}

const comparar = (a: any, b: any): number => (a === b ? 0 : a === null ? -1 : b === null ? 1 : a < b ? -1 : 1);

function ordenar(registros: any[], campos: string[] = []): any[] {
    return registros.sort((a, b) => {
        for (const campo of [...campos, 'id']) {
            const orden = comparar(a[campo], b[campo]);
            if (orden) return orden;
        }
        return 0;
    });
}

export interface OrigenDeMarea {
    /** Lo que no está en las tablas de trabajo: id de OBS 2027, año, número, buque, artes y especies frecuentes. */
    cabecera: Record<string, any>;
    filas: Map<string, Record<string, any>[]>;
    /** Id de catálogo de OBS 2027 que corresponde a uno de SIGMA. `recibido` es el que traía ese dato en el archivo. */
    traducir: (entidad: EntidadCatalogo, sigmaId: string, recibido: string | undefined) => string;
    /** La marea como llegó, para reconocer los datos que no cambiaron. Solo hace falta para exportarla. */
    recibida?: any;
}

export function armarMarea({ cabecera, filas, traducir, recibida }: OrigenDeMarea): any {
    const recibidos = recibida ? indexar(recibida) : new Map<string, Registro>();
    const porPadre = new Map<Nodo, Map<string, any[]>>();
    const hijosDe = (nodo: Nodo, id: string): any[] => {
        let grupos = porPadre.get(nodo);
        if (!grupos) {
            grupos = new Map();
            for (const fila of filas.get(nodo.modelo) ?? []) {
                const clave = nodo.padre ? fila[nodo.padre] : '';
                const grupo = grupos.get(clave);
                if (grupo) grupo.push(fila);
                else grupos.set(clave, [fila]);
            }
            porPadre.set(nodo, grupos);
        }
        return grupos.get(nodo.padre ? id : '') ?? [];
    };

    const armar = (nodo: Nodo, entidad: string, propiedades: Propiedades, fila: any, idPadre: string): any => {
        const { tipos } = modelos.get(nodo.modelo)!;
        const id: string = fila.id ?? idPadre;
        const recibido = recibidos.get(claveDe(entidad, id))?.objeto;
        const registro: any = {};
        for (const [clave, sub] of Object.entries(propiedades)) {
            const hijo = nodo.hijos?.[clave];
            if (hijo) {
                const armados = hijosDe(hijo, id).map((f) => armar(hijo, clave, propiedadesDe(sub)!, f, id));
                registro[clave] = esLista(sub) ? ordenar(armados, hijo.orden) : (armados[0] ?? null);
            } else if (!nodo.afuera?.includes(clave)) {
                const valor = aJson(fila[clave], tipos.get(clave)!);
                const catalogo = nodo.sinTraducir ? undefined : CATALOGO_DE_CAMPO[clave];
                registro[clave] = catalogo && valor ? traducir(catalogo, valor, recibido?.[clave]) : valor;
            } else {
                registro[clave] = cabecera[clave];
            }
        }
        if (entidad === 'lances') completarCapturas(registro);
        return registro;
    };
    const marea = armar(ARBOL, 'marea', propiedadesDeLaMarea(), hijosDe(ARBOL, '')[0], cabecera.id);
    if (recibida) recuperarIds(marea, recibida);
    return marea;
}

function completarCapturas(lance: any): void {
    const { items } = calcularCapturas(lance.capturas, lance.capturaTotalG);
    lance.capturas.forEach((c: any, i: number) => (c.calculado = { capturaG: items[i].capturaG, descarteG: items[i].descarteG }));
}

/** Un registro del árbol, con dónde está. */
export interface Registro {
    entidad: string;
    id: string;
    nodo: Nodo | null;
    /** Clave del registro que lo contiene; null en la propia marea. */
    padre: string | null;
    padreId: string | null;
    /** El objeto del archivo (en `artes`, el propio identificador). */
    objeto: any;
    /** Lo saca del árbol. */
    quitar: () => void;
}

export const claveDe = (entidad: string, id: string) => `${entidad}:${id}`;

/** Todos los registros de una marea por entidad e id. Los historiales y las especies frecuentes no son datos a corregir. */
export function indexar(marea: any): Map<string, Registro> {
    const registros = new Map<string, Registro>();
    const recorrer = (nodo: Nodo, entidad: string, objeto: any, contenedor: Registro | null, quitar: () => void) => {
        const id: string = objeto.id ?? contenedor!.id;
        const padre = contenedor && claveDe(contenedor.entidad, contenedor.id);
        const registro: Registro = { entidad, id, nodo, padre, padreId: contenedor?.id ?? null, objeto, quitar };
        registros.set(claveDe(entidad, id), registro);
        for (const [clave, hijo] of Object.entries(nodo.hijos ?? {})) {
            if (hijo.sinTraducir) continue;
            const valor = objeto[clave];
            if (Array.isArray(valor)) {
                for (const v of valor) recorrer(hijo, clave, v, registro, () => valor.splice(valor.indexOf(v), 1));
            } else if (valor) recorrer(hijo, clave, valor, registro, () => (objeto[clave] = null));
        }
    };
    recorrer(ARBOL, 'marea', marea, null, () => undefined);
    for (const arteId of marea.artes as string[]) {
        registros.set(claveDe('artes', arteId), {
            entidad: 'artes',
            id: arteId,
            nodo: null,
            padre: claveDe('marea', marea.id),
            padreId: marea.id,
            objeto: arteId,
            quitar: () => marea.artes.splice(marea.artes.indexOf(arteId), 1),
        });
    }
    return registros;
}

const claveUnica = (r: Registro) => JSON.stringify([r.entidad, r.padreId, ...r.nodo!.unico!.map((c) => r.objeto[c])]);

/** Las tallas se guardan borrando y creando: la misma talla de la misma muestra vuelve con el id que le puso OBS 2027. */
function recuperarIds(marea: any, recibida: any): void {
    const actuales = indexar(marea);
    const perdidos = new Map(
        [...indexar(recibida)].filter(([clave, r]) => r.nodo?.seReescribe && !actuales.has(clave)).map(([, r]) => [claveUnica(r), r.id]),
    );
    for (const r of actuales.values()) {
        const id = r.nodo?.seReescribe ? perdidos.get(claveUnica(r)) : undefined;
        if (id) r.objeto.id = id;
        if (id) perdidos.delete(claveUnica(r));
    }
}

/** Nombre de cada parte de la marea, para los mensajes. */
const NOMBRES: Record<string, string> = {
    productos: 'productos de la marea', categoriasBlock: 'categorías de block', redes: 'redes', lamparas: 'lámparas', etapas: 'etapas',
    lances: 'lances', capturas: 'capturas', muestras: 'muestras', frecuencias: 'tallas', frecuenciasEstadio: 'tallas por estadío',
    ejemplares: 'ejemplares', jornadasSinPesca: 'días sin pesca', remanentes: 'declarado sin procesar', bitacora: 'notas de la bitácora',
    produccion: 'producción', palangres: 'palangres', contenidoGastrico: 'contenido gástrico', arrastre: 'datos de arrastre',
    palangre: 'datos de palangre', potera: 'datos de poteras', artes: 'artes de pesca',
};
export const nombreDe = (entidad: string) => NOMBRES[entidad] ?? entidad;

/** «Lance 12 · muestras», para que el usuario encuentre un registro. */
export function ubicar(registros: Map<string, Registro>, registro: Registro): string {
    for (let r: Registro | undefined = registro; r; r = r.padre ? registros.get(r.padre) : undefined) {
        if (r.entidad === 'lances') return r === registro ? `lance ${r.objeto.nroLance}` : `lance ${r.objeto.nroLance}, ${nombreDe(registro.entidad)}`;
    }
    return nombreDe(registro.entidad);
}

/** Registros que OBS 2027 no admite dos veces en el mismo lugar. Un dato sin completar no se repite con otro. */
export function repetidos(registros: Map<string, Registro>): string[] {
    const vistos = new Set<string>();
    const lugares = new Set<string>();
    for (const r of registros.values()) {
        if (!r.nodo?.unico || r.nodo.unico.some((c) => r.objeto[c] === null)) continue;
        const clave = claveUnica(r);
        if (vistos.has(clave)) lugares.add(ubicar(registros, r));
        vistos.add(clave);
    }
    return [...lugares];
}
