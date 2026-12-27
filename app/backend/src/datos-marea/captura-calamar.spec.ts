import { recalcularCalamar } from './captura-calamar';
import { Estado, Fila, MotorCorreccion } from './motor-correccion';

const LOTE = 'lote';
const ILLEX = 'illex';
const fecha = new Date('2026-03-02T00:00:00.000Z');
const catalogo = { illexId: ILLEX, codigoProducto: (id: string) => id };

/** Un potero con un lance: 10 blocks de vaina de 10 kg y su captura ya calculada (200 kg). */
function potero(): Estado {
    const tabla = (...filas: Fila[]) => new Map(filas.map((f) => [f.id ?? f.lanceId ?? f.loteId, f]));
    return new Map([
        ['ImpMareaDatos', tabla({ loteId: LOTE, tipoArte: 'poteras' })],
        ['ImpLance', tabla({ loteId: LOTE, id: 'l', etapaId: 'e', fecha, nroLance: 1, descarteTotalG: null, capturaTotalG: 200_000 })],
        ['ImpMareaProducto', tabla({ loteId: LOTE, id: 'p', especieId: ILLEX, productoId: 'VAINA', factorConversionX100: 200 })],
        ['ImpCategoriaBlock', tabla({ loteId: LOTE, id: 'c', mareaProductoId: 'p', categoria: 'S', pesoBlockG: 10_000 })],
        ['ImpProduccion', tabla({ loteId: LOTE, id: 'r', etapaId: 'e', lanceId: 'l', fecha, numeroOrden: 1, mareaProductoId: 'p', categoria: 'S', cajas: 10, pesoG: 100_000 })],
        ['ImpCaptura', tabla({ loteId: LOTE, id: 'k', lanceId: 'l', especieId: ILLEX, numeroOrden: 0, tipoDatoCaptura: 0, datoCapturaX100: 20_000, tipoDatoDescarte: 0, datoDescarteX100: 0 })],
    ]);
}

const corregir = (hacer: (m: MotorCorreccion) => unknown) => {
    const motor = new MotorCorreccion(LOTE, potero());
    hacer(motor);
    recalcularCalamar(motor, catalogo);
    return motor;
};

describe('Captura de calamar al corregir', () => {
    it('no toca un lance cuyos datos no cambiaron', () => {
        expect(corregir((m) => m.poner('ImpLance', 'l', { capturaTotalG: 1 })).fila('ImpLance', 'l')!.capturaTotalG).toBe(1);
    });

    it('sigue a los blocks del lance', () => {
        const m = corregir((motor) => motor.guardar('imp_lances', 'l', null, { potera: { blocks: [{ mareaProductoId: 'p', categoria: 'S', cajas: 20 }] } }));
        expect(m.fila('ImpProduccion', 'r')!.pesoG).toBe(200_000);
        expect(m.fila('ImpCaptura', 'k')!.datoCapturaX100).toBe(40_000);
        expect(m.fila('ImpLance', 'l')!.capturaTotalG).toBe(400_000);
    });

    it('sigue al peso del block de la clasificación', () => {
        const m = corregir((motor) => motor.guardar('imp_categorias_block', 'c', null, { pesoBlockG: 12_000 }));
        expect(m.fila('ImpLance', 'l')!.capturaTotalG).toBe(240_000);
    });

    it('quita la captura de un lance que se queda sin blocks', () => {
        const m = corregir((motor) => motor.guardar('imp_lances', 'l', null, { potera: { blocks: [] } }));
        expect(m.filas('ImpCaptura')).toEqual([]);
        expect(m.fila('ImpLance', 'l')!.capturaTotalG).toBeNull();
    });
});
