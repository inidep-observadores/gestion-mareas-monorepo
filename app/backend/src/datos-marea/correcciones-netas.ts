import * as crypto from 'crypto';
import { Registro, claveDe, indexar } from './armado-marea';
import { modelos } from './volcado-marea';

/**
 * Lo que cambió en SIGMA respecto de lo que entregó el observador, como lo pide el contrato: a lo sumo una fila por
 * registro y campo. Sale de comparar la marea recibida con la actual y no de sumar los pasos del registro de cambios:
 * lo que se corrige y se vuelve atrás no figura.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface CorreccionNeta {
    id: string;
    origen: 'SIGMA';
    momento: string;
    entidad: string;
    accion: 'alta' | 'modificacion' | 'baja';
    registroId: string;
    campo: string | null;
    anterior: string | null;
    nuevo: string | null;
}

/** Cuándo se tocó por última vez un registro (y uno de sus campos); los contenedores van del más cercano al más lejano. */
export type MomentoDe = (registro: Registro, campo: string | null, contenedores: Registro[]) => string;

const mismoDato = (a: CorreccionNeta, b: Omit<CorreccionNeta, 'id' | 'origen' | 'momento'>) =>
    a.accion === b.accion && a.anterior === b.anterior && a.nuevo === b.nuevo;
const claveCorreccion = (c: { entidad: string; registroId: string; campo: string | null }) => `${claveDe(c.entidad, c.registroId)}:${c.campo ?? ''}`;

/** Siempre el mismo para el mismo dato de la misma marea: exportar dos veces da el mismo archivo. */
function idDe(mareaId: string, clave: string): string {
    const h = crypto.createHash('sha256').update(`${mareaId}|${clave}`).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Datos propios de un registro, sin los que contiene. */
function campos({ nodo, objeto }: Registro): string[] {
    if (!nodo) return [];
    const aparte = new Set(['id', 'calculado', 'artes', 'especiesFrecuentes', ...Object.keys(nodo.hijos ?? {})]);
    return Object.keys(objeto).filter((c) => !aparte.has(c));
}

/** Un archivo de una versión anterior no trae todos los datos: el que falta queda vacío, o en «no». */
function valor({ nodo, objeto }: Registro, campo: string): any {
    if (campo in objeto) return objeto[campo];
    return modelos.get(nodo!.modelo)!.tipos.get(campo) === 'Boolean' ? false : null;
}

export function correccionesNetas(recibida: any, actual: any, momentoDe: MomentoDe): CorreccionNeta[] {
    // Una marea ya devuelta trae las correcciones anteriores: se deshacen para volver a lo que entregó el observador
    const original = structuredClone(recibida);
    const previas = new Map<string, CorreccionNeta>((recibida.correcciones ?? []).map((c: CorreccionNeta) => [claveCorreccion(c), c]));
    const lugaresPrevios = new Map<string, string>();
    const registros = indexar(original);
    for (const c of previas.values()) {
        const registro = registros.get(claveDe(c.entidad, c.registroId));
        if (!registro) continue;
        if (c.accion === 'alta') registro.quitar();
        if (c.accion !== 'modificacion') continue;
        // Si el observador lo cambió después, el valor que cuenta es el suyo
        if (c.campo === registro.nodo?.padre) {
            if (JSON.stringify(registro.padreId) === c.nuevo) lugaresPrevios.set(claveDe(c.entidad, c.registroId), JSON.parse(c.anterior!));
        } else if (JSON.stringify(registro.objeto[c.campo!]) === c.nuevo) {
            registro.objeto[c.campo!] = JSON.parse(c.anterior!);
        }
    }

    const antes = indexar(original);
    const ahora = indexar(actual);
    const correcciones: CorreccionNeta[] = [];

    const contenedores = (registro: Registro, indice: Map<string, Registro>) => {
        const cadena: Registro[] = [];
        for (let p = registro.padre && indice.get(registro.padre); p; p = p.padre && indice.get(p.padre)) cadena.push(p);
        return cadena;
    };
    const anotar = (registro: Registro, indice: Map<string, Registro>, accion: CorreccionNeta['accion'], campo: string | null, anterior: string | null, nuevo: string | null) => {
        const dato = { entidad: registro.entidad, accion, registroId: registro.id, campo, anterior, nuevo };
        const clave = claveCorreccion(dato);
        const previa = previas.get(clave);
        correcciones.push(
            previa && mismoDato(previa, dato)
                ? previa
                : { id: idDe(actual.id, clave), origen: 'SIGMA', momento: momentoDe(registro, campo, contenedores(registro, indice)), ...dato },
        );
    };

    for (const [clave, viejo] of antes) {
        const nuevo = ahora.get(clave);
        if (!nuevo) {
            // Lo que se borró con su contenedor va dentro de él
            if (viejo.padre && ahora.has(viejo.padre)) anotar(viejo, antes, 'baja', null, JSON.stringify(viejo.objeto), null);
            continue;
        }
        const padreAnterior = lugaresPrevios.get(clave) ?? viejo.padreId;
        if (viejo.nodo?.padre && viejo.nodo.modelo && viejo.objeto.id && padreAnterior !== nuevo.padreId) {
            anotar(nuevo, ahora, 'modificacion', viejo.nodo.padre, JSON.stringify(padreAnterior), JSON.stringify(nuevo.padreId));
        }
        for (const campo of campos(nuevo)) {
            const [a, b] = [JSON.stringify(valor(viejo, campo)), JSON.stringify(nuevo.objeto[campo])];
            if (a !== b) anotar(nuevo, ahora, 'modificacion', campo, a, b);
        }
    }
    for (const [clave, nuevo] of ahora) {
        // Lo que se agregó dentro de algo agregado ya está en los datos
        if (!antes.has(clave) && nuevo.padre && antes.has(nuevo.padre)) anotar(nuevo, ahora, 'alta', null, null, null);
    }
    // Una baja anterior no se puede deshacer en el árbol: sigue en pie mientras el registro no vuelva
    for (const c of previas.values()) {
        if (c.accion === 'baja' && !ahora.has(claveDe(c.entidad, c.registroId)) && !antes.has(claveDe(c.entidad, c.registroId))) correcciones.push(c);
    }
    return correcciones.sort((a, b) => (a.id < b.id ? -1 : 1));
}
