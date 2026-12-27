import * as fs from 'fs';
import * as path from 'path';
import { armarMarea, indexar, propiedadesDe, repetidos } from './armado-marea';
import { correccionesNetas } from './correcciones-netas';
import { Equivalencias, volcarMarea } from './volcado-marea';

/* eslint-disable @typescript-eslint/no-explicit-any */
const RAIZ = path.join(__dirname, '..', '..', '..', '..');
const EJEMPLO = fs.readFileSync(path.join(RAIZ, 'packages', 'obs-domain', 'contrato', 'ejemplo-marea.json'), 'utf-8');
const MOMENTO = '2027-01-15T12:00:00.000Z';
const NUEVO = '11111111-1111-4111-8111-111111111111';

const ejemplo = (): any => JSON.parse(EJEMPLO);
/** Como la entrega el observador la primera vez. */
const primera = (): any => ({ ...ejemplo().marea, correcciones: [] });
const lances = (marea: any): any[] => marea.etapas.flatMap((e: any) => e.lances);
const netas = (recibida: any, actual: any) => correccionesNetas(recibida, actual, () => MOMENTO);

/** Recibe la marea en las tablas de trabajo, deja corregirlas y la arma para devolverla. */
function idaYVuelta(recibida: any, corregir: (filas: Map<string, any[]>) => void = () => undefined): any {
    const { catalogos } = ejemplo();
    const mapa = (filas: any[]) => new Map<string, string>(filas.map((f) => [f.id, `sigma-${f.id}`]));
    const equivalencias: Equivalencias = {
        especie: mapa(catalogos.especies), puerto: mapa(catalogos.puertos), arte: mapa(catalogos.artes), producto: mapa(catalogos.productos),
    };
    const { filas } = volcarMarea(recibida, 'lote', equivalencias);
    corregir(filas as Map<string, any[]>);
    // La base no devuelve las filas en el orden en que se guardaron
    for (const lista of filas.values()) lista.reverse();
    return armarMarea({ cabecera: recibida, filas, traducir: (_, sigmaId) => sigmaId.replace('sigma-', ''), recibida });
}

describe('Armado de la marea para OBS 2027', () => {
    it('sin corregir, vuelve igual que llegó y sin correcciones', () => {
        const recibida = primera();
        const vuelta = idaYVuelta(recibida);
        expect(vuelta).toEqual(recibida);
        expect(netas(recibida, vuelta)).toEqual([]);
    });

    it('conserva las correcciones de una marea ya devuelta', () => {
        const recibida = ejemplo().marea;
        expect(recibida.correcciones.length).toBeGreaterThan(0);
        expect(netas(recibida, idaYVuelta(recibida))).toEqual(recibida.correcciones);
    });

    it('recalcula la captura del lance corregido', () => {
        const recibida = primera();
        const captura = lances(recibida).flatMap((l) => l.capturas).find((c) => c.tipoDatoCaptura === 0);
        const vuelta = idaYVuelta(recibida, (filas) => (filas.get('ImpCaptura')!.find((c) => c.id === captura.id).datoCapturaX100 = 12300));
        expect(lances(vuelta).flatMap((l) => l.capturas).find((c) => c.id === captura.id).calculado.capturaG).toBe(123000);
        // Lo calculado no es una corrección
        expect(netas(recibida, vuelta)).toEqual([
            expect.objectContaining({ entidad: 'capturas', registroId: captura.id, campo: 'datoCapturaX100', nuevo: '12300' }),
        ]);
    });

    it('reconoce las tallas que se guardaron de nuevo con otro identificador', () => {
        const recibida = primera();
        const vuelta = idaYVuelta(recibida, (filas) => filas.get('ImpMuestraDetalleTalla')!.forEach((f, i) => (f.id = NUEVO.slice(0, -4) + String(1000 + i))));
        expect(vuelta).toEqual(recibida);
    });

    it('avisa de lo que OBS 2027 no admite dos veces', () => {
        const marea = primera();
        const lance = lances(marea).find((l) => l.capturas.length);
        expect(repetidos(indexar(marea))).toEqual([]);
        lance.capturas.push({ ...lance.capturas[0], id: NUEVO });
        expect(repetidos(indexar(marea))).toEqual([`lance ${lance.nroLance}, capturas`]);
    });
});

describe('Correcciones netas', () => {
    const base = { origen: 'SIGMA', momento: MOMENTO };

    it('anota el valor del observador y el final, y nada si vuelve al original', () => {
        const recibida = primera();
        const actual = structuredClone(recibida);
        const [lance] = lances(actual);
        const original = lance.capturaTotalG;
        lance.capturaTotalG = 1;
        const [correccion, ...otras] = netas(recibida, actual);
        expect(otras).toEqual([]);
        expect(correccion).toEqual({
            ...base, id: expect.any(String), entidad: 'lances', accion: 'modificacion', registroId: lance.id, campo: 'capturaTotalG',
            anterior: JSON.stringify(original), nuevo: '1',
        });
        expect(netas(recibida, actual)[0].id).toBe(correccion.id);
        lance.capturaTotalG = original;
        expect(netas(recibida, actual)).toEqual([]);
    });

    it('un alta y una baja se anotan una vez, con lo que contienen', () => {
        const recibida = primera();
        const actual = structuredClone(recibida);
        const etapa = actual.etapas.find((e: any) => e.lances.length);
        const [borrado] = etapa.lances.splice(0, 1);
        etapa.lances.push({ ...structuredClone(borrado), id: NUEVO, nroLance: 999 });
        // Lo que copia el lance nuevo también es nuevo
        lances(actual).find((l) => l.id === NUEVO).capturas.forEach((c: any, i: number) => (c.id = NUEVO.slice(0, -1) + (i + 2)));
        lances(actual).find((l) => l.id === NUEVO).muestras = [];
        const correcciones = netas(recibida, actual);
        const deLances = correcciones.filter((c) => c.entidad === 'lances');
        expect(deLances).toHaveLength(2);
        expect(deLances).toContainEqual(expect.objectContaining({ accion: 'alta', registroId: NUEVO, campo: null, anterior: null, nuevo: null }));
        const baja = deLances.find((c) => c.accion === 'baja')!;
        expect(JSON.parse(baja.anterior!)).toEqual(borrado);
        expect(correcciones.filter((c) => ['capturas', 'muestras', 'arrastre'].includes(c.entidad))).toEqual([]);
    });

    it('anota la marea, las artes y el cambio de lance de una muestra', () => {
        const recibida = primera();
        const segundo = { ...structuredClone(lances(recibida)[0]), id: NUEVO, nroLance: 998, capturas: [], muestras: [] };
        recibida.etapas[0].lances.push(segundo);
        const actual = structuredClone(recibida);
        actual.numeroInidep = 7;
        const [arte] = actual.artes.splice(0, 1);
        const origen = lances(actual).find((l) => l.muestras.length);
        const [muestra] = origen.muestras.splice(0, 1);
        lances(actual).find((l) => l.id === NUEVO).muestras.push(muestra);
        const correcciones = netas(recibida, actual);
        expect(correcciones).toHaveLength(3);
        expect(correcciones).toContainEqual(expect.objectContaining({ entidad: 'marea', registroId: actual.id, campo: 'numeroInidep', nuevo: '7' }));
        expect(correcciones).toContainEqual(expect.objectContaining({ entidad: 'artes', accion: 'baja', registroId: arte }));
        expect(correcciones).toContainEqual(
            expect.objectContaining({ entidad: 'muestras', campo: 'lanceId', anterior: JSON.stringify(origen.id), nuevo: JSON.stringify(NUEVO) }),
        );
    });

    describe('en una segunda corrección', () => {
        /** La marea que SIGMA devolvió, con sus correcciones, y que el observador vuelve a entregar. */
        function devuelta(corregir: (marea: any) => void) {
            const actual = primera();
            corregir(actual);
            actual.correcciones = netas(primera(), actual);
            return actual;
        }
        const conCaptura = (valor: number) => (m: any) => (lances(m)[0].capturaTotalG = valor);
        const original = lances(primera())[0].capturaTotalG;

        it('sigue contando desde lo que entregó el observador', () => {
            const recibida = devuelta(conCaptura(1));
            const actual = structuredClone(recibida);
            conCaptura(2)(actual);
            expect(netas(recibida, actual)).toEqual([expect.objectContaining({ anterior: JSON.stringify(original), nuevo: '2' })]);
            conCaptura(original)(actual);
            expect(netas(recibida, actual)).toEqual([]);
        });

        it('si el observador cambió el dato después, cuenta su valor', () => {
            const recibida = devuelta(conCaptura(1));
            conCaptura(5)(recibida);
            const actual = structuredClone(recibida);
            conCaptura(6)(actual);
            expect(netas(recibida, actual)).toEqual([expect.objectContaining({ anterior: '5', nuevo: '6' })]);
        });

        it('conserva altas y bajas, y olvida el alta que se borra', () => {
            const recibida = devuelta((m) => {
                m.bitacora = [{ id: NUEVO, fecha: '2030-01-01', texto: 'Nota' }];
                m.redes = [...m.redes, { ...m.redes[0], id: NUEVO, nombre: 'Agregada' }];
            });
            const altas = recibida.correcciones.filter((c: any) => c.accion === 'alta');
            expect(altas).toHaveLength(2);
            const actual = structuredClone(recibida);
            expect(netas(recibida, actual)).toEqual(recibida.correcciones);
            actual.redes[1].nombre = 'Otra';
            expect(netas(recibida, actual)).toEqual(recibida.correcciones);
            actual.redes.pop();
            expect(netas(recibida, actual)).toEqual(recibida.correcciones.filter((c: any) => c.entidad !== 'redes'));
        });
    });

    it('lo que falta en un archivo de una versión anterior no es una corrección', () => {
        const recibida = primera();
        const actual = structuredClone(recibida);
        recibida.productos.forEach((p: any) => delete p.enDesuso);
        actual.productos.forEach((p: any) => (p.enDesuso = false));
        delete recibida.poteras;
        actual.poteras = null;
        expect(netas(recibida, actual)).toEqual([]);
    });

    it.each([2, 3, 4])('todo lo que no traía la versión %i puede quedar vacío o en «no»', (version) => {
        const leer = (archivo: string) => JSON.parse(fs.readFileSync(path.join(__dirname, 'schemas', archivo), 'utf-8')).properties.marea;
        const revisar = (viejo: any, nuevo: any): string[] => {
            const [antes, ahora] = [propiedadesDe(viejo), propiedadesDe(nuevo)];
            if (!antes || !ahora) return [];
            return Object.entries<any>(ahora).flatMap(([clave, tipo]) => {
                if (clave in antes) return revisar(antes[clave], tipo).map((r) => `${clave}.${r}`);
                const tipos = [tipo.type, ...(tipo.anyOf ?? []).map((t: any) => t.type)].flat();
                return tipos.some((t) => ['null', 'boolean', 'array'].includes(t)) ? [] : [clave];
            });
        };
        expect(revisar(leer(`marea.schema.v${version}.json`), leer('marea.schema.json'))).toEqual([]);
    });
});
