import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { aJson } from './armado-marea';
import { ENTIDADES, Entidad, MODELO_ARTES, entidadDeTabla, leerValor, modeloDe, seGuardaConSuContenedor, tablaDe, valorInicial } from './campos-editables';
import { convertir, modelos } from './volcado-marea';

/**
 * Corrige una marea en memoria: recibe todas sus filas, aplica una operación (un formulario, una baja, una acción masiva)
 * y dice qué cambió, fila por fila. Quien lo usa guarda esa diferencia en la base y en el historial; deshacer la operación
 * es aplicar la misma diferencia al revés. No conoce la base de datos.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Fila = Record<string, any>;
export type Estado = Map<string, Map<string, Fila>>;

export interface CambioDeFila {
    accion: 'alta' | 'modificacion' | 'baja';
    tabla: string;
    registroId: string;
    /** Solo en las modificaciones: una por dato. */
    campo: string | null;
    /** Valores en la forma del archivo; en altas y bajas, la fila completa. */
    anterior: any;
    nuevo: any;
}

/** Datos que apuntan a otro registro de la marea, además del que lo contiene. */
const REFERENCIAS: { modelo: string; campo: string; a: string }[] = [
    { modelo: 'ImpLanceArrastre', campo: 'redId', a: 'ImpRed' },
    { modelo: 'ImpLancePalangre', campo: 'palangreId', a: 'ImpPalangre' },
    { modelo: 'ImpProduccion', campo: 'mareaProductoId', a: 'ImpMareaProducto' },
    { modelo: 'ImpProduccion', campo: 'lanceId', a: 'ImpLance' },
    { modelo: 'ImpMuestra', campo: 'mareaProductoId', a: 'ImpMareaProducto' },
    { modelo: 'ImpLance', campo: 'arteId', a: MODELO_ARTES },
    { modelo: 'ImpRed', campo: 'arteId', a: MODELO_ARTES },
];
/** Número que ordena los registros dentro de su contenedor, y desde cuál empieza. */
const ORDEN: Record<string, [string, number]> = {
    ImpCaptura: ['numeroOrden', 0],
    ImpPiezaPozo: ['orden', 0],
    ImpMuestra: ['numeroOrden', 1],
    ImpSubmuestra: ['nroEjemplar', 1],
    ImpProduccion: ['numeroOrden', 1],
};
const EXTENSION: Record<string, string> = { arrastre: 'arrastre', palangre: 'palangre', poteras: 'potera' };

const SINGULAR: Record<string, string> = {
    marea: 'datos de la marea', productos: 'producto de la marea', categoriasBlock: 'categoría de block', redes: 'red', palangres: 'palangre',
    poteras: 'arte de poteras', lamparas: 'lámpara', etapas: 'etapa', lances: 'lance', arrastre: 'datos de arrastre', palangre: 'datos de palangre',
    potera: 'datos de poteras', capturas: 'captura', muestras: 'muestra', frecuencias: 'talla', frecuenciasEstadio: 'talla por estadío',
    ejemplares: 'ejemplar', contenidoGastrico: 'contenido gástrico', produccion: 'producción', jornadasSinPesca: 'día sin pesca',
    remanentes: 'declarado sin procesar', ficha: 'ficha del buque', equipos: 'equipo', pozos: 'pozo', piezas: 'pieza del pozo', cotas: 'cota del pozo',
    croquis: 'croquis del pozo', cajones: 'cajón', informe: 'informe', bitacora: 'nota de la bitácora',
};
export const enSingular = (entidad: string) => SINGULAR[entidad] ?? entidad;

const iguales = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);
const enTexto = (fecha: Date) => fecha.toISOString().slice(0, 10).split('-').reverse().join('/');
const enumerar = (textos: string[]) => {
    const unicos = [...new Set(textos)];
    const lista = unicos.length > 5 ? [...unicos.slice(0, 5), `${unicos.length - 5} más`] : unicos;
    return lista.length > 1 ? `${lista.slice(0, -1).join(', ')} y ${lista.at(-1)}` : lista[0];
};

export const claveDeFila = (modelo: string, fila: Fila): string =>
    modelo === MODELO_ARTES ? fila.arteId : modelos.get(modelo)!.tipos.has('id') ? fila.id : (fila.lanceId ?? fila.loteId);

/** La fila en la forma del archivo, para el historial. */
export function filaAJson(modelo: string, fila: Fila): Fila {
    const json: Fila = {};
    for (const [campo, tipo] of modelos.get(modelo)!.tipos) if (campo !== 'loteId') json[campo] = aJson(fila[campo], tipo);
    return json;
}

/** Solo lo que se corrige: los historiales del observador quedan afuera. */
export function estadoDe(filas: Map<string, Fila[]>): Estado {
    const corregibles = [...filas].filter(([modelo]) => modelo === MODELO_ARTES || ENTIDADES.has(modelo));
    return new Map(corregibles.map(([modelo, lista]) => [modelo, new Map(lista.map((f) => [claveDeFila(modelo, f), f]))]));
}

export class MotorCorreccion {
    private readonly ahora: Estado;

    constructor(
        private readonly loteId: string,
        private readonly antes: Estado,
    ) {
        this.ahora = new Map([...antes].map(([modelo, filas]) => [modelo, new Map(filas)]));
    }

    // ── Lectura ─────────────────────────────────────────────────────────────────────────────────────────────

    filas(modelo: string): Fila[] {
        return [...(this.ahora.get(modelo)?.values() ?? [])];
    }

    /** Las filas como estaban antes de la operación. */
    filasAntes(modelo: string): Fila[] {
        return [...(this.antes.get(modelo)?.values() ?? [])];
    }

    fila(modelo: string, id: string): Fila | undefined {
        return this.ahora.get(modelo)?.get(id);
    }

    exigir(modelo: string, id: string): Fila {
        const fila = this.fila(modelo, id);
        if (!fila) throw new NotFoundException(`No se encontró el registro (${enSingular(ENTIDADES.get(modelo)!.nombre)}). Actualice la pantalla.`);
        return fila;
    }

    get marea(): Fila {
        return this.exigir('ImpMareaDatos', this.loteId);
    }

    hijosDe(entidad: Entidad, contenedorId: string): Fila[] {
        const { padre } = entidad.nodo;
        return this.filas(entidad.modelo).filter((f) => !padre || f[padre] === contenedorId);
    }

    /** La etapa en cuyas fechas cae ese día (BR-MAR-008). */
    etapaDe(fecha: Date | null | undefined): Fila | undefined {
        if (!fecha) return undefined;
        return this.filas('ImpEtapaObservada')
            .sort((a, b) => a.numero - b.numero)
            .find((e) => e.fechaZarpada && e.fechaZarpada <= fecha && (!e.fechaArribo || fecha <= e.fechaArribo));
    }

    /** «captura del lance 12», para los mensajes y el historial. */
    nombrar(modelo: string, fila: Fila): string {
        const { nombre, contenedor, nodo } = ENTIDADES.get(modelo)!;
        const que = enSingular(nombre);
        switch (nombre) {
            case 'lances': return `lance ${fila.nroLance}`;
            case 'etapas': return `etapa ${fila.numero}`;
            case 'redes':
            case 'palangres':
            case 'cajones': return `${que} «${fila.nombre}»`;
            case 'pozos': return `${que} «${fila.geometria}»`;
            case 'produccion':
            case 'jornadasSinPesca':
            case 'remanentes':
            case 'bitacora': return fila.fecha ? `${que} del ${enTexto(fila.fecha)}` : que;
        }
        const propio = nombre === 'muestras' ? `${que} ${fila.numeroOrden}` : nombre === 'ejemplares' ? `${que} ${fila.nroEjemplar}` : que;
        const id = nodo.padre && fila[nodo.padre];
        const lugar = contenedor && id && (this.fila(contenedor.modelo, id) ?? this.antes.get(contenedor.modelo)?.get(id));
        return lugar ? `${propio}, ${this.nombrar(contenedor.modelo, lugar)}` : propio;
    }

    // ── Escritura directa: la usan las acciones masivas ─────────────────────────────────────────────────────

    poner(modelo: string, id: string, datos: Fila): void {
        this.ahora.get(modelo)!.set(id, { ...this.exigir(modelo, id), ...datos });
    }

    private agregar(modelo: string, fila: Fila): void {
        const filas = this.ahora.get(modelo) ?? new Map<string, Fila>();
        this.ahora.set(modelo, filas.set(claveDeFila(modelo, fila), fila));
    }

    private quitar(modelo: string, id: string): void {
        this.ahora.get(modelo)?.delete(id);
    }

    /** Copia un registro con otros datos y devuelve el id de la copia. */
    duplicar(modelo: string, fila: Fila, datos: Fila): string {
        const id = crypto.randomUUID();
        this.agregar(modelo, { ...fila, ...datos, id });
        return id;
    }

    // ── Guardar un formulario ───────────────────────────────────────────────────────────────────────────────

    /**
     * Crea o modifica un registro con lo que contiene. Las partes que llegan como lista la reemplazan: lo que falta se
     * borra. Los datos que no se mandan quedan como estaban.
     */
    guardar(tabla: string, id: string | null, contenedorId: string | null, datos: Fila): string {
        const entidad = entidadDeTabla(tabla);
        if (!entidad || entidad.nombre === 'croquis') throw new BadRequestException(`La tabla «${tabla}» no se puede corregir.`);
        const extension = !entidad.lista && entidad.contenedor;
        // De la ficha, el informe y las poteras hay uno solo por marea
        const actual = id ?? (entidad.lista || extension ? null : (this.filas(entidad.modelo).map((f) => claveDeFila(entidad.modelo, f))[0] ?? null));
        // Los blocks de un lance de poteras se cargan con él, pero son registros de producción
        if (entidad.nombre === 'lances' && this.marea.tipoArte === 'poteras' && datos.potera?.blocks !== undefined) {
            const { blocks, ...potera } = datos.potera;
            const lanceId = this.escribir(entidad, actual, contenedorId, { ...datos, potera });
            this.guardarBlocks(lanceId, blocks);
            return lanceId;
        }
        return this.escribir(entidad, actual, contenedorId, datos);
    }

    /** Deja los blocks del lance como llegaron. Con `pesoBlockG` vacío va el peso de su clasificación. */
    private guardarBlocks(lanceId: string, blocks: any): void {
        if (!Array.isArray(blocks)) throw new BadRequestException('La lista de blocks no es válida.');
        const lance = this.exigir('ImpLance', lanceId);
        const libres = this.filas('ImpProduccion').filter((r) => r.lanceId === lanceId && r.cajas && r.categoria);
        let orden = Math.max(0, ...this.filas('ImpProduccion').filter((r) => r.etapaId === lance.etapaId).map((r) => r.numeroOrden));
        for (const b of blocks) {
            const clase = this.filas('ImpCategoriaBlock').find((c) => c.mareaProductoId === b?.mareaProductoId && c.categoria === b.categoria);
            if (!clase) throw new BadRequestException(`La clasificación «${b?.categoria}» no está entre los blocks de la marea.`);
            if (!Number.isInteger(b.cajas) || b.cajas <= 0) throw new BadRequestException('Cantidad de blocks no válida.');
            const peso: number = b.pesoBlockG ?? clase.pesoBlockG;
            const i = libres.findIndex((r) => r.mareaProductoId === b.mareaProductoId && r.categoria === b.categoria);
            const [mismo] = i < 0 ? [] : libres.splice(i, 1);
            const lugar = { etapaId: lance.etapaId, fecha: lance.fecha };
            if (mismo) {
                // Un registro que no cambia conserva su peso, aunque no sea múltiplo exacto
                const igual = mismo.cajas === b.cajas && Math.round((mismo.pesoG ?? 0) / mismo.cajas) === peso;
                this.poner('ImpProduccion', mismo.id, { ...lugar, cajas: b.cajas, pesoG: igual ? mismo.pesoG : b.cajas * peso });
            } else {
                this.agregar('ImpProduccion', {
                    loteId: this.loteId, id: crypto.randomUUID(), ...lugar, numeroOrden: ++orden, mareaProductoId: b.mareaProductoId, categoria: b.categoria,
                    cajas: b.cajas, bolsas: null, piezas: null, pesoG: b.cajas * peso, lanceId, operarios: null, comentarios: null,
                });
            }
        }
        for (const r of libres) this.quitar('ImpProduccion', r.id);
    }

    private escribir(entidad: Entidad, id: string | null, contenedorId: string | null, datos: Fila): string {
        const { modelo, nodo, contenedor } = entidad;
        const { tipos } = modelos.get(modelo)!;
        const actual = id ? this.exigir(modelo, id) : null;
        const propios: Fila = {};
        const partes: [Entidad, any][] = [];
        let artes: string[] | undefined;
        const problemas: { campo: string; mensaje: string }[] = [];

        for (const [clave, valor] of Object.entries(datos)) {
            const parte = entidad.hijos[clave];
            if (clave === 'id') continue;
            // Un lance solo lleva los datos propios del arte de su marea
            if (entidad.nombre === 'lances' && Object.values(EXTENSION).includes(clave) && clave !== EXTENSION[this.marea.tipoArte]) {
                problemas.push({ campo: clave, mensaje: 'no corresponde al arte de la marea' });
                continue;
            }
            if (clave === 'artes' && entidad.nombre === 'marea') artes = valor;
            else if (parte && seGuardaConSuContenedor(parte)) partes.push([parte, valor]);
            else if (clave in entidad.campos) {
                // Lo que no cambia no se revisa: puede haber llegado incompleto
                if (actual && iguales(aJson(actual[clave], tipos.get(clave)!), valor ?? null)) continue;
                try {
                    propios[clave] = convertir(leerValor(entidad, clave, valor), tipos.get(clave)!);
                } catch (motivo) {
                    if (typeof motivo !== 'string') throw motivo;
                    problemas.push({ campo: clave, mensaje: motivo });
                }
            } else problemas.push({ campo: clave, mensaje: 'no se puede corregir' });
        }

        const faltan: Fila = {};
        if (!actual) {
            for (const campo of tipos.keys()) {
                if (campo in propios || campo === 'loteId' || campo === 'id' || campo === nodo.padre || campo === ORDEN[modelo]?.[0]) continue;
                const inicial = campo in entidad.campos ? valorInicial(entidad, campo) : null;
                if (inicial === undefined) {
                    if (!problemas.some((p) => p.campo === campo)) problemas.push({ campo, mensaje: 'es obligatorio' });
                } else faltan[campo] = inicial;
            }
        }
        if (problemas.length) {
            const donde = actual ? this.nombrar(modelo, actual) : enSingular(entidad.nombre);
            const lista = problemas.map((p) => `el dato «${p.campo}» ${p.mensaje}`).join('; ');
            throw new BadRequestException({ message: `No se puede guardar (${donde}): ${lista}.`, campos: problemas });
        }
        if (entidad.nombre === 'marea' && propios.tipoArte && this.filas('ImpLance').length) {
            throw new ConflictException('No se puede cambiar el tipo de arte de una marea que tiene lances.');
        }

        let filaId: string;
        if (actual) {
            filaId = id!;
            const cambia = contenedorId && nodo.padre && actual[nodo.padre] !== contenedorId;
            if (cambia) {
                if (!entidad.lista || !contenedor) throw new BadRequestException('Este registro no se puede pasar a otro lugar.');
                this.exigir(contenedor.modelo, contenedorId);
                propios[nodo.padre!] = contenedorId;
                if (ORDEN[modelo] && !(ORDEN[modelo][0] in propios)) propios[ORDEN[modelo][0]] = this.siguiente(entidad, contenedorId);
            } else if (nodo.padre === 'etapaId' && propios.fecha) {
                // La etapa sale de la fecha. Si no cae en ninguna, lo señala la validación
                propios.etapaId = this.etapaDe(propios.fecha)?.id ?? actual.etapaId;
            }
            if (modelo === 'ImpCategoriaBlock' && propios.pesoBlockG) this.repesarBlocks(actual, propios.pesoBlockG);
            if (modelo === 'ImpCategoriaBlock' && propios.categoria) this.renombrarCategoria(actual, propios.categoria);
            if (Object.keys(propios).length) this.poner(modelo, filaId, propios);
        } else {
            const fila: Fila = { loteId: this.loteId, ...faltan, ...propios };
            if (nodo.padre) {
                const padreId = contenedorId ?? (nodo.padre === 'etapaId' ? this.etapaDe(propios.fecha)?.id : undefined);
                if (!padreId) {
                    throw new BadRequestException(
                        nodo.padre === 'etapaId' ? 'La fecha no cae dentro de ninguna etapa de la marea. Revise la fecha o las etapas.' : `Falta indicar a qué registro pertenece (${enSingular(entidad.nombre)}).`,
                    );
                }
                this.exigir(contenedor!.modelo, padreId);
                fila[nodo.padre] = padreId;
                const [orden] = ORDEN[modelo] ?? [];
                if (orden && !(orden in fila)) fila[orden] = this.siguiente(entidad, padreId);
            }
            if (tipos.has('id')) fila.id = crypto.randomUUID();
            this.agregar(modelo, fila);
            filaId = claveDeFila(modelo, fila);
            const extension = modelo === 'ImpLance' && EXTENSION[this.marea.tipoArte];
            if (extension && !datos[extension]) partes.push([entidad.hijos[extension], {}]);
        }

        if (artes) this.cambiarArtes(artes);
        for (const [parte, valor] of partes) {
            if (parte.lista) this.sincronizar(parte, filaId, valor);
            else if (valor) this.escribir(parte, this.fila(parte.modelo, filaId) ? filaId : null, filaId, valor);
            else if (this.fila(parte.modelo, filaId)) this.quitar(parte.modelo, filaId);
        }
        return filaId;
    }

    private siguiente(entidad: Entidad, contenedorId: string): number {
        const [campo, primero] = ORDEN[entidad.modelo];
        return Math.max(primero - 1, ...this.hijosDe(entidad, contenedorId).map((f) => f[campo])) + 1;
    }

    /** Deja la lista como llegó. Un registro sin id que ya estaba (la misma talla, la misma especie) conserva el suyo. */
    private sincronizar(entidad: Entidad, contenedorId: string, lista: any): void {
        if (!Array.isArray(lista) || lista.some((x) => !x || typeof x !== 'object')) throw new BadRequestException(`La lista de «${entidad.nombre}» no es válida.`);
        const { modelo, nodo } = entidad;
        const { tipos } = modelos.get(modelo)!;
        const libres = new Map(this.hijosDe(entidad, contenedorId).map((f) => [f.id as string, f]));
        const ids = lista.map((item): string | null => {
            if (!item.id) return null;
            if (!libres.delete(item.id)) throw new BadRequestException(`Uno de los registros de «${entidad.nombre}» ya no existe o está repetido. Actualice la pantalla.`);
            return item.id;
        });
        lista.forEach((item, i) => {
            if (ids[i] || !nodo.unico?.every((c) => item[c] !== undefined && item[c] !== null)) return;
            const mismo = [...libres.values()].find((f) => nodo.unico!.every((c) => iguales(aJson(f[c], tipos.get(c)!), item[c])));
            if (!mismo) return;
            ids[i] = mismo.id;
            libres.delete(mismo.id);
        });
        for (const id of libres.keys()) this.borrar(entidad, id);
        lista.forEach((item, i) => this.escribir(entidad, ids[i], contenedorId, item));
    }

    private cambiarArtes(artes: any): void {
        if (!Array.isArray(artes) || !artes.length || artes.some((a) => typeof a !== 'string')) throw new BadRequestException('Elija al menos un arte de pesca.');
        const nuevas = new Set<string>(artes);
        for (const { arteId } of this.filas(MODELO_ARTES)) {
            if (nuevas.has(arteId)) continue;
            this.exigirSinUso('el arte de pesca', this.usosDe(MODELO_ARTES, arteId), 'quitar');
            this.quitar(MODELO_ARTES, arteId);
        }
        for (const arteId of nuevas) if (!this.fila(MODELO_ARTES, arteId)) this.agregar(MODELO_ARTES, { loteId: this.loteId, arteId });
    }

    /** Lo producido y lo muestreado con una categoría la sigue cuando cambia de nombre. */
    private renombrarCategoria(categoria: Fila, nombre: string): void {
        for (const { modelo, fila } of this.conCategoria(categoria)) this.poner(modelo, fila.id, { categoria: nombre });
    }

    /** Un peso de block nuevo recalcula lo producido con el anterior. */
    private repesarBlocks(categoria: Fila, pesoBlockG: number): void {
        for (const { modelo, fila } of this.conCategoria(categoria)) {
            if (modelo === 'ImpProduccion' && fila.cajas && fila.pesoG === fila.cajas * categoria.pesoBlockG) this.poner(modelo, fila.id, { pesoG: fila.cajas * pesoBlockG });
        }
    }

    private conCategoria({ mareaProductoId, categoria }: Fila) {
        return ['ImpProduccion', 'ImpMuestra'].flatMap((modelo) =>
            this.filas(modelo).filter((f) => f.mareaProductoId === mareaProductoId && f.categoria === categoria).map((fila) => ({ modelo, fila })),
        );
    }

    // ── Borrar ──────────────────────────────────────────────────────────────────────────────────────────────

    /** Borra un registro con lo que contiene. Devuelve cuánto se pierde con él, por parte de la marea. */
    eliminar(tabla: string, id: string): Record<string, number> {
        const entidad = entidadDeTabla(tabla);
        if (!entidad || entidad.nombre === 'marea' || entidad.nombre === 'croquis' || (!entidad.lista && entidad.contenedor)) {
            throw new BadRequestException(`Un registro de «${tabla}» no se puede eliminar.`);
        }
        const perdidas = this.borrar(entidad, id);
        delete perdidas[entidad.nombre];
        return perdidas;
    }

    private borrar(entidad: Entidad, id: string): Record<string, number> {
        const { modelo } = entidad;
        const fila = this.exigir(modelo, id);
        this.exigirSinUso(this.nombrar(modelo, fila), this.usosDe(modelo, id), 'eliminar');

        const perdidas: Record<string, number> = {};
        const quitar = (e: Entidad, f: Fila) => {
            const suId = claveDeFila(e.modelo, f);
            for (const hijo of Object.values(e.hijos)) if (hijo.nodo.padre || e.modelo !== 'ImpMareaDatos') for (const h of this.hijosDe(hijo, suId)) quitar(hijo, h);
            this.quitar(e.modelo, suId);
            perdidas[e.nombre] = (perdidas[e.nombre] ?? 0) + 1;
        };
        quitar(entidad, fila);

        if (modelo === 'ImpLance') {
            // En poteras los blocks son del lance; en las demás artes, la producción queda como la del día
            const delLance = this.filas('ImpProduccion').filter((p) => p.lanceId === id);
            const esPoteras = this.marea.tipoArte === 'poteras';
            for (const p of delLance) {
                if (esPoteras) this.quitar('ImpProduccion', p.id);
                else this.poner('ImpProduccion', p.id, { lanceId: null });
            }
            if (delLance.length) perdidas[esPoteras ? 'produccion' : 'produccionSinLance'] = delLance.length;
        }
        if (modelo === 'ImpMareaProducto') this.reactivarFactor(fila);
        return perdidas;
    }

    /** Si se quita el factor en uso de un producto, vuelve a valer el último de los anteriores. */
    private reactivarFactor({ especieId, productoId }: Fila): void {
        const quedan = this.filas('ImpMareaProducto').filter((p) => p.especieId === especieId && p.productoId === productoId);
        if (quedan.length && quedan.every((p) => p.enDesuso)) this.poner('ImpMareaProducto', quedan.at(-1)!.id, { enDesuso: false });
    }

    private exigirSinUso(que: string, usos: string[], accion: string): void {
        if (usos.length) throw new ConflictException(`No se puede ${accion} ${que}: se usa en ${enumerar(usos)}.`);
    }

    /** Dónde se usa un registro que no se puede borrar mientras tanto. */
    private usosDe(modelo: string, id: string): string[] {
        if (modelo === 'ImpCategoriaBlock') return this.conCategoria(this.exigir(modelo, id)).map((u) => this.nombrar(u.modelo, u.fila));
        if (modelo === 'ImpEtapaObservada') {
            return ['ImpLance', 'ImpProduccion', 'ImpJornadaSinPesca'].flatMap((m) => this.filas(m).filter((f) => f.etapaId === id).map((f) => this.nombrar(m, f)));
        }
        if (modelo === 'ImpLance') return [];
        return REFERENCIAS.filter((r) => r.a === modelo).flatMap((r) =>
            this.filas(r.modelo).filter((f) => f[r.campo] === id).map((f) => {
                // De las extensiones interesa el lance
                const lance = f.id ? undefined : this.fila('ImpLance', f.lanceId);
                return lance ? this.nombrar('ImpLance', lance) : this.nombrar(r.modelo, f);
            }),
        );
    }

    // ── Resultado ───────────────────────────────────────────────────────────────────────────────────────────

    /** Lo que la operación dejaría mal enlazado o repetido. Lo que ya venía así no cuenta. */
    conflictos(): string[] {
        const antes = this.sinDestino(this.antes);
        const mensajes = [...this.sinDestino(this.ahora)].filter(([clave]) => !antes.has(clave)).map(([, m]) => m);

        for (const { modelo, nodo } of ENTIDADES.values()) {
            if (!nodo.unico) continue;
            const { tipos } = modelos.get(modelo)!;
            const grupos = new Map<string, Fila[]>();
            for (const fila of this.filas(modelo)) {
                if (nodo.unico.some((c) => fila[c] === null)) continue;
                const clave = JSON.stringify([nodo.padre && fila[nodo.padre], ...nodo.unico.map((c) => aJson(fila[c], tipos.get(c)!))]);
                grupos.set(clave, [...(grupos.get(clave) ?? []), fila]);
            }
            for (const grupo of grupos.values()) {
                if (grupo.length < 2) continue;
                const tocada = grupo.find((f) => this.antes.get(modelo)?.get(f.id) !== f);
                if (tocada) mensajes.push(`${this.nombrar(modelo, tocada)}: quedaría repetido`);
            }
        }
        return [...new Set(mensajes)];
    }

    private sinDestino(estado: Estado): Map<string, string> {
        const sueltos = new Map<string, string>();
        const revisar = (modelo: string, campo: string, destino: string) => {
            for (const [id, fila] of estado.get(modelo) ?? []) {
                if (fila[campo] && !estado.get(destino)?.has(fila[campo])) {
                    const falta = destino === MODELO_ARTES ? 'su arte no es uno de los de la marea' : `apunta a un registro que no existe (${enSingular(ENTIDADES.get(destino)!.nombre)})`;
                    sueltos.set(`${modelo}|${id}|${campo}|${fila[campo]}`, `${this.nombrar(modelo, fila)}: ${falta}`);
                }
            }
        };
        for (const { modelo, nodo, contenedor } of ENTIDADES.values()) if (contenedor) revisar(modelo, nodo.padre!, contenedor.modelo);
        for (const { modelo, campo, a } of REFERENCIAS) revisar(modelo, campo, a);
        return sueltos;
    }

    /** Qué cambió, dato por dato. */
    cambios(): CambioDeFila[] {
        const cambios: CambioDeFila[] = [];
        for (const [modelo, filas] of this.ahora) {
            const tabla = tablaDe(modelo);
            const previas = this.antes.get(modelo) ?? new Map<string, Fila>();
            for (const [registroId, fila] of previas) {
                if (!filas.has(registroId)) cambios.push({ accion: 'baja', tabla, registroId, campo: null, anterior: filaAJson(modelo, fila), nuevo: null });
            }
            for (const [registroId, fila] of filas) {
                const previa = previas.get(registroId);
                if (previa === fila) continue;
                const nuevo = filaAJson(modelo, fila);
                if (!previa) {
                    cambios.push({ accion: 'alta', tabla, registroId, campo: null, anterior: null, nuevo });
                    continue;
                }
                const anterior = filaAJson(modelo, previa);
                for (const campo of Object.keys(nuevo)) {
                    if (!iguales(anterior[campo], nuevo[campo])) cambios.push({ accion: 'modificacion', tabla, registroId, campo, anterior: anterior[campo], nuevo: nuevo[campo] });
                }
            }
        }
        return cambios;
    }

    /** Vuelve atrás los cambios de una operación. No se puede si después se tocó alguno de sus datos. */
    deshacer(cambios: CambioDeFila[]): void {
        const pisados: string[] = [];
        for (const { accion, tabla, registroId, campo, anterior, nuevo } of cambios) {
            const modelo = modeloDe(tabla)!;
            const { tipos } = modelos.get(modelo)!;
            const fila = this.fila(modelo, registroId);
            const nombre = (f: Fila) => (modelo === MODELO_ARTES ? 'arte de pesca' : this.nombrar(modelo, f));
            if (accion === 'baja') {
                const repuesta = Object.fromEntries(Object.entries(anterior as Fila).map(([c, v]) => [c, convertir(v, tipos.get(c)!)]));
                if (fila) pisados.push(nombre(fila));
                else this.agregar(modelo, { loteId: this.loteId, ...repuesta });
                continue;
            }
            const actual = fila && filaAJson(modelo, fila);
            const intacto = actual && (accion === 'alta' ? Object.entries(nuevo as Fila).every(([c, v]) => iguales(actual[c], v)) : iguales(actual[campo!], nuevo));
            if (!intacto) pisados.push(fila ? nombre(fila) : enSingular(ENTIDADES.get(modelo)?.nombre ?? 'arte de pesca'));
            else if (accion === 'alta') this.quitar(modelo, registroId);
            else this.poner(modelo, registroId, { [campo!]: convertir(anterior, tipos.get(campo!)!) });
        }
        const enlazados = pisados.length ? [] : this.conflictos();
        if (pisados.length || enlazados.length) {
            throw new ConflictException(`No se puede deshacer porque hay cambios posteriores sobre lo mismo (${enumerar([...pisados, ...enlazados])}). Deshaga primero los más recientes.`);
        }
    }
}
