import { CODIGO_ILLEX } from '../obs-domain/calamar';
import { calcularCurvas, relacionesDeMarea } from './curva-largo-peso';

const CATALOGO = [{ sexo: 0, paramA: '0.011', paramB: '3.15', tipoMedida: 'LM' }];

/** `n` ejemplares de un sexo que siguen P = a·L^b (L en cm). */
const ejemplares = (n: number, sexo: number, a = 0.02, b = 2.9) =>
    Array.from({ length: n }, (_, i) => {
        const mm = 150 + (i % 100);
        return { muestraId: 'm', sexo, largoTotalMm: mm, pesoTotalGX10: Math.round(a * (mm / 10) ** b * 10) };
    });

const marea = (submuestras: unknown[], muestra = {}) => {
    const tablas: Record<string, unknown[]> = {
        ImpMareaDatos: [{ tipoArte: 'poteras' }],
        ImpMuestra: [{ id: 'm', especieId: 'illex', origen: 0, modoMedicion: 1, ...muestra }],
        ImpSubmuestra: submuestras,
    };
    return (modelo: string) => tablas[modelo] ?? [];
};

describe('Curva largo-peso de la marea', () => {
    it('ajusta cada sexo con sus ejemplares', () => {
        const [machos, hembras] = calcularCurvas(marea([...ejemplares(150, 1), ...ejemplares(150, 2, 0.01, 3.1)]), 'illex', CATALOGO)!;
        expect(Number(machos.paramB)).toBeCloseTo(2.9, 2);
        expect(Number(machos.paramA)).toBeCloseTo(0.02, 3);
        expect(Number(hembras.paramB)).toBeCloseTo(3.1, 2);
        expect(machos.diferenciaPct).not.toBeNull();
    });

    it('con menos de 100 ejemplares de un sexo usa el catálogo', () => {
        const [machos, hembras] = calcularCurvas(marea([...ejemplares(99, 1), ...ejemplares(100, 2)]), 'illex', CATALOGO)!;
        expect(machos).toMatchObject({ paramA: null, paramB: null, usados: 99 });
        expect(hembras.paramA).not.toBeNull();
    });

    it('aparta los errores de carga y no se corre con ellos', () => {
        const malos = ejemplares(5, 1).map((e) => ({ ...e, pesoTotalGX10: e.pesoTotalGX10 * 10 }));
        const [machos] = calcularCurvas(marea([...ejemplares(200, 1), ...malos]), 'illex', CATALOGO)!;
        expect(machos).toMatchObject({ usados: 200, apartados: 5 });
        expect(Number(machos.paramB)).toBeCloseTo(2.9, 2);
    });

    it('descarta una curva con un exponente que no es creíble', () => {
        const [machos] = calcularCurvas(marea(ejemplares(150, 1, 5, 1.2)), 'illex', CATALOGO)!;
        expect(machos.paramA).toBeNull();
    });

    it('no calcula nada sin ejemplares de calamar', () => {
        expect(calcularCurvas(marea(ejemplares(150, 1), { especieId: 'otra' }), 'illex', CATALOGO)).toBeNull();
    });

    it('solo entrega las curvas que sirven, y solo para el calamar', () => {
        const guardadas = JSON.stringify(calcularCurvas(marea([...ejemplares(150, 1), ...ejemplares(10, 2)]), 'illex', CATALOGO));
        expect(relacionesDeMarea(guardadas, CODIGO_ILLEX)).toEqual([expect.objectContaining({ sexo: 1, tipoMedida: 'LM', propia: true })]);
        expect(relacionesDeMarea(guardadas, '999')).toEqual([]);
        expect(relacionesDeMarea(null, CODIGO_ILLEX)).toEqual([]);
    });
});
