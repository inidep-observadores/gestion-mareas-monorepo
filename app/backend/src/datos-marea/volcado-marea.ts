import { Prisma } from '@prisma/client';

/**
 * Pasa el árbol de un archivo de marea a las filas de las tablas `import.imp_*`.
 *
 * No enumera los campos: los toma del archivo y los convierte según su tipo en el esquema de Prisma. Un dato que no
 * tenga columna corta la importación en lugar de perderse. Lo comprueba también contrato-esquema.spec.ts.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export type EntidadCatalogo = 'especie' | 'puerto' | 'arte' | 'producto';
/** Identificador de OBS 2027 → identificador de SIGMA, por catálogo. */
export type Equivalencias = Record<EntidadCatalogo, Map<string, string>>;

interface Nodo {
    modelo: Prisma.ModelName;
    /** Columna que lleva el identificador del registro que lo contiene. */
    padre?: string;
    /** Claves del archivo que no van a esta tabla. */
    afuera?: string[];
    /** Los identificadores de catálogo quedan como vinieron (historiales). */
    sinTraducir?: boolean;
    hijos?: Record<string, Nodo>;
}

const ARBOL: Nodo = {
    modelo: 'ImpMareaDatos',
    // Año, número y buque son los de la marea de SIGMA; el resto se guarda en el lote y en imp_mareas_artes
    afuera: ['id', 'anioInidep', 'numeroInidep', 'buqueId', 'artes', 'especiesFrecuentes'],
    hijos: {
        productos: {
            modelo: 'ImpMareaProducto',
            hijos: { categoriasBlock: { modelo: 'ImpCategoriaBlock', padre: 'mareaProductoId' } },
        },
        redes: { modelo: 'ImpRed' },
        palangres: { modelo: 'ImpPalangre' },
        poteras: { modelo: 'ImpArtePoteras', hijos: { lamparas: { modelo: 'ImpLamparaPotera' } } },
        etapas: {
            modelo: 'ImpEtapaObservada',
            hijos: {
                lances: {
                    modelo: 'ImpLance',
                    padre: 'etapaId',
                    hijos: {
                        arrastre: { modelo: 'ImpLanceArrastre', padre: 'lanceId' },
                        palangre: { modelo: 'ImpLancePalangre', padre: 'lanceId' },
                        potera: { modelo: 'ImpLancePotera', padre: 'lanceId' },
                        capturas: { modelo: 'ImpCaptura', padre: 'lanceId', afuera: ['calculado'] },
                        muestras: {
                            modelo: 'ImpMuestra',
                            padre: 'lanceId',
                            hijos: {
                                frecuencias: { modelo: 'ImpMuestraDetalleTalla', padre: 'muestraId' },
                                frecuenciasEstadio: { modelo: 'ImpMuestraDetalleEstadio', padre: 'muestraId' },
                                ejemplares: {
                                    modelo: 'ImpSubmuestra',
                                    padre: 'muestraId',
                                    hijos: { contenidoGastrico: { modelo: 'ImpItemContenidoGastrico', padre: 'ejemplarId' } },
                                },
                            },
                        },
                    },
                },
                produccion: { modelo: 'ImpProduccion', padre: 'etapaId' },
                jornadasSinPesca: { modelo: 'ImpJornadaSinPesca', padre: 'etapaId' },
            },
        },
        remanentes: { modelo: 'ImpRemanenteProduccion' },
        ficha: { modelo: 'ImpFichaBuque' },
        equipos: { modelo: 'ImpEquipoBuque' },
        pozos: {
            modelo: 'ImpPozoBuque',
            hijos: {
                piezas: { modelo: 'ImpPiezaPozo', padre: 'pozoId' },
                cotas: { modelo: 'ImpCotaPozo', padre: 'pozoId' },
                croquis: { modelo: 'ImpCroquisPozo', padre: 'pozoId' },
            },
        },
        cajones: { modelo: 'ImpCajonBuque' },
        informe: { modelo: 'ImpInformeMarea' },
        bitacora: { modelo: 'ImpNotaBitacora' },
        cambios: { modelo: 'ImpCambioDato', sinTraducir: true },
        correcciones: { modelo: 'ImpCorreccion', sinTraducir: true },
    },
};

/** Columnas que apuntan a un catálogo de SIGMA. */
const CATALOGO_DE_CAMPO: Record<string, EntidadCatalogo> = {
    especieId: 'especie',
    especieObjetivoId: 'especie',
    puertoZarpadaId: 'puerto',
    puertoArriboId: 'puerto',
    arteId: 'arte',
    productoId: 'producto',
};

export const TABLA_ARTES = 'imp_mareas_artes';

interface Modelo {
    tabla: string;
    tipos: Map<string, string>;
}

const modelos = new Map<string, Modelo>(
    Prisma.dmmf.datamodel.models.map((m) => [
        m.name,
        { tabla: m.dbName ?? m.name, tipos: new Map(m.fields.filter((f) => f.kind !== 'object').map((f) => [f.name, f.type])) },
    ]),
);

export const nombreDelegado = (modelo: string) => modelo[0].toLowerCase() + modelo.slice(1);

/** Delegado de Prisma y clave de una tabla de importación, a partir de su nombre en la base. */
export function modeloDeTabla(tabla: string): { delegado: string; clave: string } {
    const [nombre, modelo] = [...modelos].find(([, m]) => m.tabla === tabla)!;
    return { delegado: nombreDelegado(nombre), clave: modelo.tipos.has('id') ? 'id' : 'lanceId' };
}

function convertir(valor: any, tipo: string): any {
    if (valor === null) return null;
    // Las fechas son las anotadas a bordo, sin zona: medianoche UTC para que la columna DATE guarde ese mismo día
    if (tipo === 'DateTime') return new Date(`${valor}T00:00:00.000Z`);
    if (tipo === 'Bytes') return Buffer.from(valor, 'base64');
    return valor;
}

export interface ReferenciaPendiente {
    tabla: string;
    registroId: string;
    campo: string;
    entidad: EntidadCatalogo;
    obsUuid: string;
}

export interface Volcado {
    /** Filas por modelo de Prisma, listas para `createMany`. */
    filas: Map<Prisma.ModelName, Record<string, any>[]>;
    pendientes: ReferenciaPendiente[];
}

export function volcarMarea(marea: any, loteId: string, equivalencias: Equivalencias): Volcado {
    const filas: Volcado['filas'] = new Map();
    const pendientes: ReferenciaPendiente[] = [];
    const agregar = (modelo: Prisma.ModelName, fila: Record<string, any>) => {
        const lista = filas.get(modelo);
        if (lista) lista.push(fila);
        else filas.set(modelo, [fila]);
    };

    const volcar = (nodo: Nodo, registro: any, idPadre: string) => {
        const { tabla, tipos } = modelos.get(nodo.modelo)!;
        const id: string = registro.id ?? idPadre;
        const fila: Record<string, any> = { loteId };
        if (nodo.padre) fila[nodo.padre] = idPadre;
        for (const [clave, valor] of Object.entries<any>(registro)) {
            const hijo = nodo.hijos?.[clave];
            if (hijo) {
                if (Array.isArray(valor)) valor.forEach((v) => volcar(hijo, v, id));
                else if (valor) volcar(hijo, valor, id);
                continue;
            }
            if (nodo.afuera?.includes(clave)) continue;
            const tipo = tipos.get(clave);
            if (!tipo) throw new Error(`El dato «${clave}» del archivo no tiene columna en ${tabla}.`);
            const entidad = nodo.sinTraducir ? undefined : CATALOGO_DE_CAMPO[clave];
            if (entidad && valor) {
                fila[clave] = equivalencias[entidad].get(valor) ?? null;
                if (!fila[clave]) pendientes.push({ tabla, registroId: id, campo: clave, entidad, obsUuid: valor });
            } else {
                fila[clave] = convertir(valor, tipo);
            }
        }
        agregar(nodo.modelo, fila);
    };
    volcar(ARBOL, marea, marea.id);

    const artes = new Set<string>();
    for (const obsUuid of new Set<string>(marea.artes)) {
        const arteId = equivalencias.arte.get(obsUuid);
        if (arteId) artes.add(arteId);
        else pendientes.push({ tabla: TABLA_ARTES, registroId: obsUuid, campo: 'arteId', entidad: 'arte', obsUuid });
    }
    artes.forEach((arteId) => agregar('ImpMareaArte', { loteId, arteId }));
    return { filas, pendientes };
}
