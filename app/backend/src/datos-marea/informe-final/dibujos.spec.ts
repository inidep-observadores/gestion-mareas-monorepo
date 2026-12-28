import type { DistribucionTallas } from './calculos';
import { curvaDelGrafico, escalasDelGrafico, graficoTallas, seriesDelGrafico } from './grafico-tallas';
import { encuadre, mapaLances } from './mapa-lances';

const distribucion = (datos: Partial<DistribucionTallas> = {}): DistribucionTallas => ({
    especie: { id: 'mer', codigoInidep: '7210040101', nombreCientifico: 'Merluccius hubbsi', nombreVulgar: 'Merluza común' },
    descarte: false,
    unidad: 'cm',
    tallaJuvenil: 35,
    soloTotal: false,
    filas: [],
    curva: [
        { talla: 22, machos: 10, hembras: 20, indeterminados: 0 },
        { talla: 37, machos: 30, hembras: 40, indeterminados: 0 },
    ],
    ...datos,
});
const nombres = (d: DistribucionTallas) => seriesDelGrafico(d).map((s) => s.nombre);

// Leer la costa y dibujar tarda más que los 5 s por defecto si corre toda la suite
jest.setTimeout(30_000);

describe('Gráfico de tallas', () => {
    it('separa machos y hembras, y dibuja el total solo cuando corresponde', () => {
        expect(nombres(distribucion())).toEqual(['Machos', 'Hembras']);
        expect(nombres(distribucion({ soloTotal: true }))).toEqual(['Total']);
        const langostino = { id: 'l', codigoInidep: '5139030101', nombreCientifico: 'Pleoticus muelleri', nombreVulgar: 'Langostino' };
        expect(nombres(distribucion({ especie: langostino }))).toEqual(['Machos', 'Hembras', 'Total']);
    });

    it('redondea las escalas', () => {
        const d = distribucion();
        expect(escalasDelGrafico(d, seriesDelGrafico(d))).toEqual({ minimoX: 20, maximoX: 40, pasoX: 5, maximoY: 50, paso: 10 });
    });

    it('agrupa el calamar en clases de 10 mm, solo para dibujar', () => {
        const calamar = distribucion({
            especie: { id: 'i', codigoInidep: '5702150101', nombreCientifico: 'Illex argentinus', nombreVulgar: 'Calamar' },
            unidad: 'mm',
            curva: [
                { talla: 201, machos: 1, hembras: 0, indeterminados: 0 },
                { talla: 209, machos: 2, hembras: 4, indeterminados: 0 },
                { talla: 210, machos: 3, hembras: 0, indeterminados: 0 },
            ],
        });
        expect(curvaDelGrafico(calamar)).toEqual([
            { talla: 205, machos: 3, hembras: 4, indeterminados: 0 },
            { talla: 215, machos: 3, hembras: 0, indeterminados: 0 },
        ]);
        expect(curvaDelGrafico(distribucion())).toHaveLength(2);
    });

    it('genera la imagen', () => {
        expect(graficoTallas(distribucion()).subarray(1, 4).toString()).toBe('PNG');
    });
});

describe('Mapa de lances', () => {
    it('encuadra en grados pares, llega a 66° O y mide al menos 8° × 4°', () => {
        expect(encuadre([{ latitud: -41.5, longitud: -60.3 }])).toEqual({ oeste: -66, este: -58, sur: -42, norte: -38 });
        expect(
            encuadre([
                { latitud: -39.2, longitud: -55.4 },
                { latitud: -47.1, longitud: -68.3 },
            ]),
        ).toEqual({ oeste: -70, este: -54, sur: -48, norte: -38 });
    });

    it('genera la imagen con las capas', () => {
        const { png, ancho, alto } = mapaLances([{ latitud: -41.5, longitud: -60.3 }]);
        expect(ancho).toBe(1190);
        expect(alto).toBeGreaterThan(500);
        expect(png.subarray(1, 4).toString()).toBe('PNG');
    });
});
