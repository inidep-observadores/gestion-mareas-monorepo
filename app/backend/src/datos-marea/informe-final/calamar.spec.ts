import { describirPoteras, madurez, parrafoEsfuerzo, resumenBlocks } from './calamar';
import type { EtapaInforme, LanceInforme } from './tipos';

const illex = { id: 'i', codigoInidep: '5702150101', nombreCientifico: 'Illex argentinus', nombreVulgar: 'Calamar' };

describe('Informe de calamar', () => {
    it('describe las poteras con lo cargado', () => {
        const texto = describirPoteras({
            maquinasSimples: null,
            maquinasDobles: 40,
            poterasPorLinea: 1,
            distanciaM: 1.2,
            lamparas: [{ ubicacion: 'cubierta', cantidad: 150, color: 'blancas', potenciaKw: 2 }],
        });
        expect(texto).toBe(
            'El buque operó con 40 máquinas dobles. Cada línea llevó 1 potera, separadas 1,20 m entre sí. Lámparas de cubierta: 150 blancas de 2 kW.',
        );
        expect(describirPoteras(null)).toBeNull();
    });

    it('cuenta las horas y los días sin pesca por motivo', () => {
        const etapa = {
            lances: [{ horas: 8 } as LanceInforme, { horas: 2.5 } as LanceInforme],
            diasSinPesca: [
                { fecha: '2026-03-01', nota: 'navegando' },
                { fecha: '2026-03-02', nota: 'navegando' },
                { fecha: '2026-03-03', nota: 'en_puerto' },
            ],
        } as EtapaInforme;
        expect(parrafoEsfuerzo([etapa])[0].texto).toBe('Horas de pesca: 10,50. Hubo 3 días sin pesca (en puerto: 1, navegando: 2).');
    });

    it('arma la madurez por estadío y sexo', () => {
        const lance = {
            muestras: [{ especie: illex, estadios: [{ sexo: 1, estadio: 7 }, { sexo: 2, estadio: 8 }, { sexo: 2, estadio: 8 }] }],
        } as unknown as LanceInforme;
        const [m] = madurez([lance]);
        expect(m.filas).toHaveLength(8);
        expect(m.filas[6]).toEqual({ estadio: 7, machos: 1, hembras: 0 });
        expect(m.filas[7]).toEqual({ estadio: 8, machos: 0, hembras: 2 });
        expect(m.total).toEqual({ machos: 1, hembras: 2 });
    });

    it('resume los blocks por producto y clasificación', () => {
        const block = (tallas: [number, number][]) => ({
            producto: 'ENTERO',
            categoria: 'S',
            tallas: tallas.map(([talla, cantidad]) => ({ talla, cantidad })),
        });
        expect(resumenBlocks([block([[20, 2]]), block([[22, 2]])])).toEqual([
            { producto: 'ENTERO', categoria: 'S', blocks: 2, ejemplares: 4, media: 21, minimo: 20, maximo: 22 },
        ]);
    });
});
