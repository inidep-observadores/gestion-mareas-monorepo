import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import Ajv2020, { ErrorObject, ValidateFunction } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { EntidadCatalogo } from './volcado-marea';

/**
 * Lectura y verificación del archivo de marea de OBS 2027 (`obs2027.marea`), sin tocar la base.
 * El contrato está en packages/obs-domain/contrato; schemas/ es una copia generada.
 */
export const FORMATO = 'obs2027.marea';
/** La versión 1 no lleva firma: no se puede saber si el archivo es el que exportó OBS 2027. */
const VERSION_MINIMA = 2;
/** La que escribe SIGMA, aunque la marea haya llegado en una anterior. */
export const VERSION_ACTUAL = 5;

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ArchivoMarea {
    formato: string;
    version: number;
    generado: string;
    aplicacion: { nombre: string; version: string };
    catalogos: Record<'buques' | 'especies' | 'relacionesLargoPeso' | 'puertos' | 'artes' | 'productos', any[]>;
    marea: any;
    firma: string;
}

/** Los catálogos que recibió una marea, cada fila con su equivalente en SIGMA (null: falta conciliar). */
export type CatalogosDelLote = ArchivoMarea['catalogos'];

export const CLAVE_DEL_ARCHIVO: Record<EntidadCatalogo, 'especies' | 'puertos' | 'artes' | 'productos'> = {
    especie: 'especies',
    puerto: 'puertos',
    arte: 'artes',
    producto: 'productos',
};

let validadores: Map<number, ValidateFunction> | undefined;

/** El JSON Schema de la última versión del formato. */
export const esquemaActual = (): any => JSON.parse(fs.readFileSync(path.join(__dirname, 'schemas', 'marea.schema.json'), 'utf-8'));

/** Un validador por versión del formato: el número lo dice el propio esquema. */
function validadoresPorVersion(): Map<number, ValidateFunction> {
    if (validadores) return validadores;
    const carpeta = path.join(__dirname, 'schemas');
    const ajv = new Ajv2020({ allErrors: true, strict: false, verbose: true });
    addFormats(ajv);
    validadores = new Map(
        fs
            .readdirSync(carpeta)
            .filter((f) => f.endsWith('.json'))
            .map((f) => JSON.parse(fs.readFileSync(path.join(carpeta, f), 'utf-8')))
            .map((esquema): [number, ValidateFunction] => [esquema.properties.version.const, ajv.compile(esquema)]),
    );
    return validadores;
}

/** HMAC-SHA256 del archivo sin su firma, como JSON compacto y con las claves en el orden en que vinieron. */
export function firmarArchivo(archivo: object, clave: string): string {
    const { firma: _, ...contenido } = archivo as Record<string, unknown>;
    return crypto.createHmac('sha256', clave).update(JSON.stringify(contenido)).digest('hex');
}

function firmaValida(archivo: any, clave: string): boolean {
    if (typeof archivo.firma !== 'string') return false;
    const esperada = Buffer.from(firmarArchivo(archivo, clave));
    const recibida = Buffer.from(archivo.firma);
    return esperada.length === recibida.length && crypto.timingSafeEqual(esperada, recibida);
}

/**
 * Un código numérico que no está en su lista (una repleción gástrica 4) es un dato a corregir y no un archivo mal
 * formado: OBS 2027 los admite al traer mareas del sistema anterior y los señala con su regla.
 */
function esCodigoFueraDeLista({ keyword, params, data }: ErrorObject): boolean {
    return keyword === 'enum' && Number.isInteger(data) && params.allowedValues.some((v: unknown) => typeof v === 'number');
}

/** Se detiene en el primer nivel que falle. Las reglas de datos no se miran acá: no impiden recibir la marea. */
export function leerArchivoDeMarea(buffer: Buffer, clave: string | undefined): ArchivoMarea {
    let archivo: any;
    try {
        archivo = JSON.parse(buffer.toString('utf-8').replace(/^\uFEFF/, ''));
    } catch {
        throw new BadRequestException('El archivo no es una marea de OBS 2027 o está dañado. Solicite que lo exporten nuevamente.');
    }
    if (archivo?.formato !== FORMATO || !Number.isInteger(archivo.version)) {
        throw new BadRequestException('El archivo no es una marea exportada por OBS 2027.');
    }
    const validar = validadoresPorVersion().get(archivo.version);
    if (archivo.version < VERSION_MINIMA) {
        throw new BadRequestException(
            'El archivo se exportó con una versión anterior de OBS 2027 que ya no se admite. Solicite que actualicen la aplicación y exporten la marea nuevamente.',
        );
    }
    if (!validar) {
        throw new BadRequestException(
            `El archivo se exportó con una versión de OBS 2027 más nueva que la que admite SIGMA (formato ${archivo.version}). Comuníquese con el administrador.`,
        );
    }
    if (!clave) {
        throw new InternalServerErrorException('SIGMA no tiene configurada la clave para verificar los archivos de OBS 2027. Comuníquese con el administrador.');
    }
    if (!firmaValida(archivo, clave)) {
        throw new BadRequestException('El archivo está dañado o fue modificado después de exportarlo. Solicite que lo exporten nuevamente desde OBS 2027.');
    }
    const errores = erroresDeFormato(archivo);
    if (errores.length) {
        const detalles = errores.slice(0, 5).map((e) => `${e.instancePath || '/'} ${e.message}`).join('; ');
        throw new BadRequestException(`El archivo no cumple el formato ${archivo.version} de OBS 2027: ${detalles}`);
    }
    const problema = problemaDeReferencias(archivo);
    if (problema?.tipo === 'repetido') {
        throw new BadRequestException(`El archivo tiene registros repetidos en «${problema.dato}» (${problema.id}).`);
    }
    if (problema) {
        throw new BadRequestException(`El archivo está incompleto: «${problema.dato}» apunta a un registro que no contiene (${problema.id}).`);
    }
    return archivo;
}

export function erroresDeFormato(archivo: { version: number }): ErrorObject[] {
    const validar = validadoresPorVersion().get(archivo.version)!;
    validar(archivo);
    return (validar.errors ?? []).filter((e) => !esCodigoFueraDeLista(e));
}

/** Los identificadores no se repiten y todo lo que apunta a otro registro lo encuentra dentro del archivo. */
export function problemaDeReferencias({ catalogos, marea }: ArchivoMarea): { tipo: 'repetido' | 'falta'; dato: string; id: string } | null {
    const ids = (filas: any[]) => new Set<string>(filas.map((f) => f.id));
    const lances = marea.etapas.flatMap((e: any) => e.lances);
    const destinos: Record<string, Set<string>> = {
        buqueId: ids(catalogos.buques),
        especieId: ids(catalogos.especies),
        especieObjetivoId: ids(catalogos.especies),
        puertoZarpadaId: ids(catalogos.puertos),
        puertoArriboId: ids(catalogos.puertos),
        arteId: ids(catalogos.artes),
        productoId: ids(catalogos.productos),
        redId: ids(marea.redes),
        palangreId: ids(marea.palangres),
        mareaProductoId: ids(marea.productos),
        lanceId: ids(lances),
    };
    const vistos = new Map<string, Set<string>>();
    let problema: ReturnType<typeof problemaDeReferencias> = null;

    const recorrer = (fila: any, parte: string) => {
        if (fila.id) {
            const deLaParte = vistos.get(parte) ?? vistos.set(parte, new Set()).get(parte)!;
            if (deLaParte.has(fila.id)) problema ??= { tipo: 'repetido', dato: parte, id: fila.id };
            deLaParte.add(fila.id);
        }
        for (const [clave, valor] of Object.entries<any>(fila)) {
            if (Array.isArray(valor)) valor.filter((v) => v && typeof v === 'object').forEach((v) => recorrer(v, clave));
            else if (valor && typeof valor === 'object') recorrer(valor, clave);
            else if (valor && destinos[clave] && !destinos[clave].has(valor)) {
                problema ??= { tipo: 'falta', dato: `${parte}.${clave}`, id: valor };
            }
        }
    };
    // Los historiales pueden nombrar registros que ya no existen
    const { cambios: _c, correcciones: _k, ...datos } = marea;
    recorrer(datos, 'marea');
    for (const arteId of marea.artes) {
        if (!destinos.arteId.has(arteId)) problema ??= { tipo: 'falta', dato: 'marea.artes', id: arteId };
    }
    return problema;
}
