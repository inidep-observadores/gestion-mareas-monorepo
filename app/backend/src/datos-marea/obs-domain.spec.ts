import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { calcularCapturas } from '../obs-domain';

const RAIZ = path.resolve(__dirname, '../../../..');
const EJEMPLO = path.join(RAIZ, 'packages/obs-domain/contrato/ejemplo-marea.json');
/** Mareas reales exportadas desde OBS 2027. Tienen datos personales: la carpeta está ignorada por git. */
const REALES = path.join(RAIZ, 'test-data/obs2027');

const mareasReales = fs.existsSync(REALES) ? fs.readdirSync(REALES).filter((f) => f.endsWith('.marea.json')) : [];

/** Compara los cálculos de SIGMA con los que OBS 2027 dejó en el archivo. Devuelve cuántas capturas comparó. */
function compararCalculos(ruta: string): number {
    const { marea } = JSON.parse(fs.readFileSync(ruta, 'utf-8'));
    let comparadas = 0;
    for (const lance of marea.etapas.flatMap((e: any) => e.lances)) {
        const { items } = calcularCapturas(lance.capturas, lance.capturaTotalG);
        lance.capturas.forEach((c: any, i: number) => {
            const { capturaG, descarteG } = items[i];
            expect({ lance: lance.nroLance, i, capturaG, descarteG }).toEqual({
                lance: lance.nroLance,
                i,
                capturaG: c.calculado.capturaG,
                descarteG: c.calculado.descarteG,
            });
            comparadas++;
        });
    }
    return comparadas;
}

describe('Reglas de OBS 2027 (packages/obs-domain)', () => {
    it('el paquete y las copias generadas coinciden con su origen', () => {
        const script = path.join(RAIZ, 'scripts/obs-domain.mjs');
        expect(() => execFileSync(process.execPath, [script, '--verificar'], { stdio: 'pipe' })).not.toThrow();
    });

    it('reproduce los cálculos de captura de la marea de ejemplo (criterio de aceptación 1)', () => {
        expect(compararCalculos(EJEMPLO)).toBeGreaterThan(0);
    });

    if (mareasReales.length) {
        it.each(mareasReales)('reproduce los cálculos de captura de %s', (archivo) => {
            expect(compararCalculos(path.join(REALES, archivo))).toBeGreaterThan(0);
        });
    } else {
        it.todo('reproduce los cálculos de mareas reales (copiarlas en test-data/obs2027)');
    }
});
