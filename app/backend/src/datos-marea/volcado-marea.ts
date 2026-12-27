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

export interface Nodo {
    modelo: Prisma.ModelName;
    /** Columna que lleva el identificador del registro que lo contiene. */
    padre?: string;
    /** Claves del archivo que no van a esta tabla. */
    afuera?: string[];
    /** Los identificadores de catálogo quedan como vinieron (historiales). */
    sinTraducir?: boolean;
    /** Orden de los registros en el archivo, como los escribe OBS 2027. Sin indicarlo, por id. */
    orden?: string[];
    /** Datos que no se repiten entre los registros de un mismo contenedor: OBS 2027 rechaza el archivo si pasa. */
    unico?: string[];
    /** Al guardar se borran y se crean de nuevo: el registro se reconoce por su clave única y no por su id. */
    seReescribe?: boolean;
    hijos?: Record<string, Nodo>;
}

export const ARBOL: Nodo = {
    modelo: 'ImpMareaDatos',
    // Año, número y buque son los de la marea de SIGMA; el resto se guarda en el lote y en imp_mareas_artes
    afuera: ['id', 'anioInidep', 'numeroInidep', 'buqueId', 'artes', 'especiesFrecuentes'],
    hijos: {
        productos: {
            modelo: 'ImpMareaProducto',
            unico: ['especieId', 'productoId', 'factorConversionX100'],
            hijos: { categoriasBlock: { modelo: 'ImpCategoriaBlock', padre: 'mareaProductoId', unico: ['categoria'] } },
        },
        redes: { modelo: 'ImpRed', unico: ['nombre'] },
        palangres: { modelo: 'ImpPalangre' },
        poteras: {
            modelo: 'ImpArtePoteras',
            hijos: { lamparas: { modelo: 'ImpLamparaPotera', orden: ['ubicacion', 'orden'], unico: ['ubicacion', 'orden'] } },
        },
        etapas: {
            modelo: 'ImpEtapaObservada',
            orden: ['numero'],
            unico: ['numero'],
            hijos: {
                lances: {
                    modelo: 'ImpLance',
                    padre: 'etapaId',
                    orden: ['nroLance'],
                    unico: ['nroLance'],
                    hijos: {
                        arrastre: { modelo: 'ImpLanceArrastre', padre: 'lanceId' },
                        palangre: { modelo: 'ImpLancePalangre', padre: 'lanceId' },
                        potera: { modelo: 'ImpLancePotera', padre: 'lanceId' },
                        capturas: { modelo: 'ImpCaptura', padre: 'lanceId', afuera: ['calculado'], orden: ['numeroOrden'], unico: ['especieId'] },
                        muestras: {
                            modelo: 'ImpMuestra',
                            padre: 'lanceId',
                            orden: ['numeroOrden'],
                            unico: ['numeroOrden'],
                            hijos: {
                                frecuencias: {
                                    modelo: 'ImpMuestraDetalleTalla',
                                    padre: 'muestraId',
                                    orden: ['tallaX10'],
                                    unico: ['tallaX10'],
                                    seReescribe: true,
                                },
                                frecuenciasEstadio: {
                                    modelo: 'ImpMuestraDetalleEstadio',
                                    padre: 'muestraId',
                                    orden: ['tallaX10', 'sexo', 'estadio'],
                                    unico: ['tallaX10', 'sexo', 'estadio'],
                                    seReescribe: true,
                                },
                                ejemplares: {
                                    modelo: 'ImpSubmuestra',
                                    padre: 'muestraId',
                                    orden: ['nroEjemplar'],
                                    unico: ['nroEjemplar'],
                                    hijos: { contenidoGastrico: { modelo: 'ImpItemContenidoGastrico', padre: 'ejemplarId' } },
                                },
                            },
                        },
                    },
                },
                produccion: { modelo: 'ImpProduccion', padre: 'etapaId', orden: ['fecha', 'numeroOrden'] },
                jornadasSinPesca: { modelo: 'ImpJornadaSinPesca', padre: 'etapaId', orden: ['fecha'], unico: ['fecha'] },
            },
        },
        remanentes: { modelo: 'ImpRemanenteProduccion', orden: ['fecha', 'especieId'], unico: ['fecha', 'especieId'] },
        ficha: { modelo: 'ImpFichaBuque' },
        equipos: { modelo: 'ImpEquipoBuque' },
        pozos: {
            modelo: 'ImpPozoBuque',
            hijos: {
                piezas: { modelo: 'ImpPiezaPozo', padre: 'pozoId', orden: ['orden'] },
                cotas: { modelo: 'ImpCotaPozo', padre: 'pozoId' },
                croquis: { modelo: 'ImpCroquisPozo', padre: 'pozoId' },
            },
        },
        cajones: { modelo: 'ImpCajonBuque' },
        informe: { modelo: 'ImpInformeMarea' },
        bitacora: { modelo: 'ImpNotaBitacora', orden: ['fecha'], unico: ['fecha'] },
        cambios: { modelo: 'ImpCambioDato', sinTraducir: true },
        correcciones: { modelo: 'ImpCorreccion', sinTraducir: true },
    },
};

/** Un nodo con todos los que cuelgan de él. */
export function nodosDe(nodo: Nodo): Nodo[] {
    return [nodo, ...Object.values(nodo.hijos ?? {}).flatMap(nodosDe)];
}

/** Columnas que apuntan a un catálogo de SIGMA. */
export const CATALOGO_DE_CAMPO: Record<string, EntidadCatalogo> = {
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

export const modelos = new Map<string, Modelo>(
    Prisma.dmmf.datamodel.models.map((m) => [
        m.name,
        {
            tabla: m.dbName ?? m.name,
            tipos: new Map(m.fields.filter((f) => f.kind !== 'object').map((f) => [f.name, f.type])),
        },
    ]),
);

export const nombreDelegado = (modelo: string) => modelo[0].toLowerCase() + modelo.slice(1);

/** Delegado de Prisma y clave de una tabla de importación, a partir de su nombre en la base. */
export function modeloDeTabla(tabla: string): { delegado: string; clave: string } {
    const [nombre, modelo] = [...modelos].find(([, m]) => m.tabla === tabla)!;
    return { delegado: nombreDelegado(nombre), clave: modelo.tipos.has('id') ? 'id' : 'lanceId' };
}

export function convertir(valor: any, tipo: string): any {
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
