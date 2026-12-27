import * as fs from 'fs';
import * as path from 'path';
import { firmarArchivo, leerArchivoDeMarea } from './archivo-marea';
import { Equivalencias, modeloDeTabla, volcarMarea } from './volcado-marea';

/* eslint-disable @typescript-eslint/no-explicit-any */
const RAIZ = path.join(__dirname, '..', '..', '..', '..');
const EJEMPLO = fs.readFileSync(path.join(RAIZ, 'packages', 'obs-domain', 'contrato', 'ejemplo-marea.json'), 'utf-8');
const CLAVE = 'clave-de-prueba';

const ejemplo = (): any => JSON.parse(EJEMPLO);
/** El archivo como lo exportaría OBS 2027 con la clave de prueba. */
const exportar = (archivo: any) => Buffer.from(JSON.stringify({ ...archivo, firma: firmarArchivo(archivo, CLAVE) }, null, 2));
const leer = (archivo: any) => leerArchivoDeMarea(exportar(archivo), CLAVE);

describe('Lectura del archivo de marea', () => {
    it('acepta un archivo auténtico, también con BOM', () => {
        expect(leer(ejemplo()).version).toBe(5);
        expect(leerArchivoDeMarea(Buffer.concat([Buffer.from('\uFEFF'), exportar(ejemplo())]), CLAVE).version).toBe(5);
    });

    it.each([
        ['texto suelto', '{no-json'],
        ['JSON nulo', 'null'],
        ['otro formato', JSON.stringify({ formato: 'otro', version: 5 })],
        ['sin versión', JSON.stringify({ formato: 'obs2027.marea' })],
    ])('rechaza lo que no es una marea: %s', (_, contenido) => {
        expect(() => leerArchivoDeMarea(Buffer.from(contenido), CLAVE)).toThrow(/no es una marea/);
    });

    it('rechaza la versión 1, que no lleva firma, y las posteriores a la última conocida', () => {
        expect(() => leer({ ...ejemplo(), version: 1 })).toThrow(/versión anterior/);
        expect(() => leer({ ...ejemplo(), version: 6 })).toThrow(/más nueva/);
    });

    it('rechaza un archivo modificado, sin firma o firmado con otra clave', () => {
        const alterado = JSON.parse(exportar(ejemplo()).toString());
        alterado.marea.observador += ' ';
        expect(() => leerArchivoDeMarea(Buffer.from(JSON.stringify(alterado)), CLAVE)).toThrow(/modificado/);
        const { firma: _, ...sinFirma } = ejemplo();
        expect(() => leerArchivoDeMarea(Buffer.from(JSON.stringify(sinFirma)), CLAVE)).toThrow(/modificado/);
        expect(() => leerArchivoDeMarea(exportar(ejemplo()), 'otra')).toThrow(/modificado/);
    });

    it('avisa si falta configurar la clave', () => {
        expect(() => leerArchivoDeMarea(exportar(ejemplo()), undefined)).toThrow(/no tiene configurada la clave/);
    });

    it('rechaza lo que no cumple el esquema de su versión', () => {
        const archivo = ejemplo();
        delete archivo.marea.tipoArte;
        expect(() => leer(archivo)).toThrow(/no cumple el formato 5/);
    });

    it('recibe un código fuera de su lista, que es un dato a corregir', () => {
        const archivo = ejemplo();
        const muestras = archivo.marea.etapas.flatMap((e: any) => e.lances).flatMap((l: any) => l.muestras);
        const ejemplar = muestras.flatMap((m: any) => m.ejemplares)[0];
        ejemplar.replecionGastrica = 4;
        expect(leer(archivo).version).toBe(5);
        ejemplar.replecionGastrica = 'llena';
        expect(() => leer(archivo)).toThrow(/no cumple el formato/);
    });

    it('rechaza identificadores repetidos y referencias que no están en el archivo', () => {
        const repetido = ejemplo();
        repetido.marea.etapas.push(repetido.marea.etapas[0]);
        expect(() => leer(repetido)).toThrow(/repetidos en «etapas»/);
        const incompleto = ejemplo();
        incompleto.catalogos.especies = [];
        expect(() => leer(incompleto)).toThrow(/está incompleto/);
    });
});

describe('Volcado a las tablas de trabajo', () => {
    const todas = (archivo: any): Equivalencias => {
        const mapa = (filas: any[]) => new Map(filas.map((f) => [f.id, `sigma-${f.id}`]));
        const { especies, puertos, artes, productos } = archivo.catalogos;
        return { especie: mapa(especies), puerto: mapa(puertos), arte: mapa(artes), producto: mapa(productos) };
    };

    it('traduce los catálogos, conserva los identificadores y no deja nada pendiente', () => {
        const archivo = ejemplo();
        const { filas, pendientes } = volcarMarea(archivo.marea, 'lote', todas(archivo));
        expect(pendientes).toEqual([]);
        const lances = archivo.marea.etapas.flatMap((e: any) => e.lances.map((l: any) => ({ id: l.id, etapaId: e.id })));
        expect(filas.get('ImpLance')).toEqual(lances.map((l: any) => expect.objectContaining({ ...l, loteId: 'lote' })));
        for (const captura of filas.get('ImpCaptura')!) expect(captura.especieId).toMatch(/^sigma-/);
        expect(filas.get('ImpEtapaObservada')![0].fechaZarpada).toBeInstanceOf(Date);
    });

    it('anota cada dato que apunta a un catálogo sin equivalente', () => {
        const archivo = ejemplo();
        const equivalencias = todas(archivo);
        const [arte] = archivo.marea.artes;
        const captura = archivo.marea.etapas[0].lances[0].capturas[0];
        equivalencias.especie.delete(captura.especieId);
        equivalencias.arte.delete(arte);
        const { filas, pendientes } = volcarMarea(archivo.marea, 'lote', equivalencias);
        expect(pendientes).toContainEqual({
            tabla: 'imp_capturas', registroId: captura.id, campo: 'especieId', entidad: 'especie', obsUuid: captura.especieId,
        });
        expect(pendientes).toContainEqual({ tabla: 'imp_mareas_artes', registroId: arte, campo: 'arteId', entidad: 'arte', obsUuid: arte });
        expect(filas.get('ImpCaptura')!.find((c) => c.id === captura.id)!.especieId).toBeNull();
    });

    it('no pierde en silencio un dato sin columna', () => {
        const archivo = ejemplo();
        archivo.marea.etapas[0].lances[0].datoNuevo = 1;
        expect(() => volcarMarea(archivo.marea, 'lote', todas(archivo))).toThrow(/datoNuevo/);
    });

    it('sabe qué registro completar al conciliar', () => {
        expect(modeloDeTabla('imp_capturas')).toEqual({ delegado: 'impCaptura', clave: 'id' });
        expect(modeloDeTabla('imp_etapas_observadas').delegado).toBe('impEtapaObservada');
    });
});
