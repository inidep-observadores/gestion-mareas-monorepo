import * as fs from 'fs';
import * as path from 'path';
import { CatalogosDeReglas, HallazgoDeMarea, revisarMarea } from './reglas-marea';
import { armarResultado } from './validacion-marea.service';

/* eslint-disable @typescript-eslint/no-explicit-any */
const RAIZ = path.resolve(__dirname, '../../../..');
const REALES = path.join(RAIZ, 'test-data/obs2027');
const HOY = '2026-12-27';
const leer = (ruta: string) => JSON.parse(fs.readFileSync(ruta, 'utf-8'));

const grupos = new Set<string>(leer(path.join(RAIZ, 'app/backend/prisma/data/obs2027-catalogos.json')).GrupoContenidoGastrico.map((g: any) => g.codigo));
const ejemplo = () => leer(path.join(RAIZ, 'packages/obs-domain/contrato/ejemplo-marea.json'));

const catalogosDe = ({ especies, productos, relacionesLargoPeso }: any): CatalogosDeReglas => ({
    especie: (id) => especies.find((e: any) => e.id === id),
    producto: (id) => productos.find((p: any) => p.id === id)?.codigo,
    relaciones: (codigo) => relacionesLargoPeso.filter((r: any) => r.codigoEspecie === codigo),
    gruposContenido: grupos,
});
const revisar = (archivo: any) => revisarMarea(archivo.marea, catalogosDe(archivo.catalogos), HOY);

interface Esperado {
    /** Informe de consistencia de OBS 2027. */
    consistencia: { nivel: string; mensaje: string }[];
    /** Errores con los que OBS 2027 no deja guardar cada registro. */
    errores: Record<string, string[]>;
}

const RESUMEN_DE_EJEMPLARES = /^\d+ ejemplar(es)? tienen? datos para revisar$/;
/** OBS 2027 los avisa solo en el formulario, no en su informe de consistencia. */
const SOLO_EN_FORMULARIO = ['BR-SUB-003', 'BR-SUB-009', 'BR-SUB-013', 'BR-FIC-003', 'BR-FIC-004', 'BR-RED-005', 'BR-POZ-003'];
/** Errores que OBS 2027 redacta distinto al guardar que en el informe, o que mira desde otro registro. */
const OTRA_REDACCION: [RegExp, string[]][] = [
    [/no cae dentro de ninguna etapa de la marea/, ['BR-MAR-008']],
    [/tiene lances fuera de las nuevas fechas/, ['BR-MAR-008']],
    [/^Ya hay producción de /, ['BR-PRO-004']],
    // En langostino el peso sale de las cajas: sin ellas, falta
    [/^(Falta el peso:|El peso cargado es .*;) debe ser mayor que 0$/, ['BR-PRO-001', 'BR-PRO-009']],
    // SIGMA agrega la fecha a este mensaje
    [/^La fecha no cae en ninguna etapa\.$/, ['BR-MAR-008']],
];

const contar = (mensajes: string[]) => {
    const n: Record<string, number> = {};
    for (const m of [...mensajes].sort()) n[m] = (n[m] ?? 0) + 1;
    return n;
};

function comparar(hallazgos: HallazgoDeMarea[], { consistencia, errores }: Esperado): void {
    const errorDe = new Set(hallazgos.filter((h) => h.nivel === 'error').map((h) => h.mensaje));
    // BR-PRO-004 y BR-CAL-012 son errores que el informe de OBS 2027 muestra como advertencia
    const avisosDeObs = consistencia.filter((i) => i.nivel === 'advertencia' && !RESUMEN_DE_EJEMPLARES.test(i.mensaje) && !errorDe.has(i.mensaje));
    const avisos = hallazgos.filter((h) => h.nivel === 'advertencia' && h.tabla !== 'imp_submuestras' && !SOLO_EN_FORMULARIO.includes(h.codigo));
    expect(contar(avisos.map((h) => h.mensaje))).toEqual(contar(avisosDeObs.map((i) => i.mensaje)));

    const obligados = [...consistencia.filter((i) => i.nivel === 'error').map((i) => i.mensaje), ...Object.values(errores).flat()];
    const sinInformar = obligados.filter(
        (m) => !errorDe.has(m) && !OTRA_REDACCION.some(([texto, codigos]) => texto.test(m) && hallazgos.some((h) => codigos.includes(h.codigo))),
    );
    expect(sinInformar).toEqual([]);
}

describe('Validación de la marea contra OBS 2027', () => {
    const casos: (Esperado & { cambios: [string, unknown][] })[] = leer(path.join(__dirname, 'fixtures/consistencia-obs2027.json'));

    it.each(casos.map((c, i) => [i, c] as const))('informa lo mismo que OBS 2027 en la marea de ejemplo, variante %i', (_, caso) => {
        const archivo = ejemplo();
        for (const [ruta, valor] of caso.cambios) {
            const pasos = ruta.split('.');
            const ultimo = pasos.pop()!;
            pasos.reduce((o, p) => o[p], archivo.marea)[ultimo] = valor;
        }
        comparar(revisar(archivo).hallazgos, caso);
    });

    const reales = fs.existsSync(REALES) ? fs.readdirSync(REALES).filter((f) => f.endsWith('.marea.json')) : [];
    const conEsperado = reales.filter((f) => fs.existsSync(path.join(REALES, 'esperado', f)));
    if (conEsperado.length) {
        it.each(conEsperado)('informa lo mismo que OBS 2027 en %s', (f) => {
            comparar(revisar(leer(path.join(REALES, f))).hallazgos, leer(path.join(REALES, 'esperado', f)));
        });
    } else {
        it.todo('informa lo mismo que OBS 2027 en las mareas reales (copiarlas en test-data/obs2027, con el resultado de OBS en «esperado»)');
    }

    it('cada problema dice en qué tabla, módulo y registro está', () => {
        for (const archivo of [ejemplo(), ...reales.map((f) => leer(path.join(REALES, f)))]) {
            for (const h of revisar(archivo).hallazgos) {
                expect(h).toMatchObject({ tabla: expect.stringMatching(/^imp_/), modulo: expect.any(String), etiqueta: expect.any(String) });
                if (!['imp_fichas_buque', 'imp_informes_marea'].includes(h.tabla)) expect(h.registroId).toBeTruthy();
            }
        }
    });

    it('revisa una marea con catálogos sin conciliar y con fechas sin cargar', () => {
        const archivo = ejemplo();
        const vaciar = (o: any) => {
            for (const k of Object.keys(o)) {
                if (o[k] && typeof o[k] === 'object') vaciar(o[k]);
                else if (/^(especieId|productoId|arteId|fecha)$/.test(k)) o[k] = null;
            }
        };
        vaciar(archivo.marea.etapas);
        vaciar(archivo.marea.productos);
        const codigos = new Set(revisar(archivo).hallazgos.map((h) => h.codigo));
        for (const codigo of ['BR-LAN-003', 'BR-LAN-015', 'BR-CAP-001', 'BR-PRO-001']) expect(codigos).toContain(codigo);
    });

    it('informa aparte el virado y el filado superpuestos (CM-PAL-001), que OBS 2027 admite', () => {
        const archivo = ejemplo();
        archivo.marea.tipoArte = 'palangre';
        const lances = archivo.marea.etapas.flatMap((e: any) => e.lances);
        const [uno] = lances;
        Object.assign(uno, { fecha: '2026-03-01', horaIni: 60, fechaFin: '2026-03-02', horaFin: 600 });
        archivo.marea.etapas[0].lances = [uno, { ...uno, id: 'otro', nroLance: uno.nroLance + 1, fecha: '2026-03-02', horaIni: 300, capturas: [], muestras: [] }];
        const { hallazgos, propios } = revisar(archivo);
        expect(propios.map((h) => [h.codigo, h.lanceId])).toEqual([['CM-PAL-001', 'otro']]);
        expect(hallazgos.some((h) => h.codigo === 'CM-PAL-001')).toBe(false);
    });
});

describe('Advertencias aceptadas', () => {
    const aviso = (mensaje: string): HallazgoDeMarea => ({ codigo: 'BR-CAL-017', nivel: 'advertencia', mensaje, tabla: 'imp_mareas_datos', modulo: 'muestras', registroId: 'm' });
    const aceptada = { codigoRegla: 'BR-CAL-017', tabla: 'imp_mareas_datos', registroId: 'm', campo: null, mensaje: 'Entero S: 4 de 5', comentario: 'No hubo más' };

    it('vale solo para esa advertencia, y deja de valer si el dato cambia', () => {
        const { advertencias, resumen } = armarResultado('l', [aviso('Entero S: 4 de 5'), aviso('Entero M: 1 de 5')], [], [aceptada]);
        expect(advertencias.map((a) => a.comentarioAceptacion)).toEqual(['No hubo más', undefined]);
        expect(resumen).toMatchObject({ totalAdvertencias: 2, advertenciasPendientes: 1 });
        expect(armarResultado('l', [aviso('Entero S: 3 de 5')], [], [aceptada]).resumen.advertenciasPendientes).toBe(1);
    });
});
