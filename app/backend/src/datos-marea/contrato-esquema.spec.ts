import * as fs from 'fs';
import * as path from 'path';

/**
 * El esquema de SIGMA tiene lugar para todo lo que trae una marea de OBS 2027. Si al actualizar el contrato
 * (scripts/obs-domain.mjs) aparece un dato nuevo, estos tests dicen cuál falta y en qué tabla.
 */
const CONTRATO = path.resolve(__dirname, '../../../../packages/obs-domain/contrato');

interface Modelo {
    campos: Record<string, string>;
    unicos: string[];
}

function leerModelos(ruta: string): Record<string, Modelo> {
    const modelos: Record<string, Modelo> = {};
    for (const [, nombre, cuerpo] of fs.readFileSync(ruta, 'utf-8').matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
        const lineas = cuerpo.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//'));
        modelos[nombre] = {
            campos: Object.fromEntries(lineas.filter((l) => !l.startsWith('@@')).map((l) => l.split(/\s+/).slice(0, 2) as [string, string])),
            unicos: lineas.filter((l) => l.startsWith('@@unique')).map((l) => l.replace(/\s/g, '')),
        };
    }
    return modelos;
}

const sigma = leerModelos(path.resolve(__dirname, '../../prisma/schema.prisma'));
const obs = leerModelos(path.join(CONTRATO, 'modelo-sigma.prisma'));
const raiz = JSON.parse(fs.readFileSync(path.join(CONTRATO, 'marea.schema.json'), 'utf-8'));

/** Objeto del JSON Schema en una ruta de propiedades, atravesando $ref, listas y anulables. */
function nodo(...ruta: string[]): Record<string, any> {
    const abrir = (s: any): any => {
        if (s.$ref) return abrir(s.$ref.slice(2).split('/').reduce((o: any, k: string) => o[k], raiz));
        const opcion = (s.anyOf ?? s.oneOf)?.find((x: any) => x.type !== 'null');
        if (opcion) return abrir(opcion);
        return s.items ? abrir(s.items) : s;
    };
    return ruta.reduce((s, clave) => {
        const hijo = s.properties?.[clave];
        if (!hijo) throw new Error(`El contrato no tiene ${ruta.join('.')}`);
        return abrir(hijo);
    }, abrir(raiz)).properties;
}

/** Datos simples de un objeto del contrato: sin objetos ni listas de objetos, que van en su propia tabla. */
const simples = (props: Record<string, any>) =>
    Object.keys(props).filter((k) => {
        const s = props[k];
        const texto = JSON.stringify(s);
        return !s.$ref && !texto.includes('"properties"') && !texto.includes('"$ref"') && s.type !== 'array';
    });

const LANCE = ['marea', 'etapas', 'lances'];
const MUESTRA = [...LANCE, 'muestras'];
const EJEMPLAR = [...MUESTRA, 'ejemplares'];

/** Tabla del área de corrección → dónde está en el archivo, y qué se deja afuera a propósito. */
const TABLAS: Array<[string, string[], string[]?]> = [
    // Año, número y buque son de la marea de SIGMA; el id original se guarda en el lote
    ['ImpMareaDatos', ['marea'], ['id', 'anioInidep', 'numeroInidep', 'buqueId']],
    ['ImpMareaProducto', ['marea', 'productos']],
    ['ImpCategoriaBlock', ['marea', 'productos', 'categoriasBlock']],
    ['ImpRed', ['marea', 'redes']],
    ['ImpPalangre', ['marea', 'palangres']],
    ['ImpArtePoteras', ['marea', 'poteras']],
    ['ImpLamparaPotera', ['marea', 'poteras', 'lamparas']],
    ['ImpEtapaObservada', ['marea', 'etapas']],
    ['ImpJornadaSinPesca', ['marea', 'etapas', 'jornadasSinPesca']],
    ['ImpProduccion', ['marea', 'etapas', 'produccion']],
    ['ImpLance', LANCE],
    ['ImpLanceArrastre', [...LANCE, 'arrastre']],
    ['ImpLancePalangre', [...LANCE, 'palangre']],
    ['ImpLancePotera', [...LANCE, 'potera']],
    ['ImpCaptura', [...LANCE, 'capturas']],
    ['ImpMuestra', MUESTRA],
    ['ImpMuestraDetalleTalla', [...MUESTRA, 'frecuencias']],
    ['ImpMuestraDetalleEstadio', [...MUESTRA, 'frecuenciasEstadio']],
    ['ImpSubmuestra', EJEMPLAR],
    ['ImpItemContenidoGastrico', [...EJEMPLAR, 'contenidoGastrico']],
    ['ImpRemanenteProduccion', ['marea', 'remanentes']],
    ['ImpFichaBuque', ['marea', 'ficha']],
    ['ImpEquipoBuque', ['marea', 'equipos']],
    ['ImpPozoBuque', ['marea', 'pozos']],
    ['ImpPiezaPozo', ['marea', 'pozos', 'piezas']],
    ['ImpCotaPozo', ['marea', 'pozos', 'cotas']],
    ['ImpCroquisPozo', ['marea', 'pozos', 'croquis']],
    ['ImpCajonBuque', ['marea', 'cajones']],
    ['ImpInformeMarea', ['marea', 'informe']],
    ['ImpNotaBitacora', ['marea', 'bitacora']],
    ['ImpCambioDato', ['marea', 'cambios']],
    ['ImpCorreccion', ['marea', 'correcciones']],
];

describe('El esquema de SIGMA cubre el contrato de OBS 2027', () => {
    it.each(TABLAS)('%s guarda todos los datos del archivo', (tabla, ruta, afuera = []) => {
        const campos = simples(nodo(...ruta));
        expect(campos.length).toBeGreaterThan(0);
        expect(campos.filter((c) => !afuera.includes(c) && !(c in sigma[tabla].campos))).toEqual([]);
    });

    it('todas las listas y fichas de la marea tienen su lugar', () => {
        const conTabla = TABLAS.filter(([, r]) => r.length === 2).map(([, r]) => r[1]);
        const aparte = ['artes', 'especiesFrecuentes']; // imp_mareas_artes y el lote
        const marea = nodo('marea');
        const compuestos = Object.keys(marea).filter((k) => !simples(marea).includes(k));
        expect(compuestos.filter((k) => !conTabla.includes(k) && !aparte.includes(k))).toEqual([]);
    });

    it.each(Object.keys(obs))('%s definitiva tiene los campos y claves únicas del modelo de OBS 2027', (nombre) => {
        const { campos, unicos } = sigma[nombre] ?? { campos: {}, unicos: [] };
        expect({
            campos: Object.keys(obs[nombre].campos).filter((c) => !(c in campos)),
            tipos: Object.entries(obs[nombre].campos).filter(([c, t]) => c in campos && campos[c] !== t),
            unicos: obs[nombre].unicos.filter((u) => !unicos.includes(u)),
        }).toEqual({ campos: [], tipos: [], unicos: [] });
    });
});
