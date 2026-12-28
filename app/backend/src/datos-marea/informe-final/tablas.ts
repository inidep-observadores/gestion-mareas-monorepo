/** Las tablas del informe de arrastre y palangre, con las columnas y los anchos de ControlMareas. */
import type { FilaBlocks, Madurez } from './calamar';
import type { DistribucionTallas, FilaPesca, FilaProduccion, TablaPesca } from './calculos';
import { numero } from './narrativa';
import type { EspecieInforme } from './tipos';
import { tabla, type Columna } from './word';

const cifra = (n: number) => numero(n, 2);

const COLUMNAS_PESCA = ['Kilos', 'Descarte', 'Desc.%', 'Lances', 'Días', 'Horas'];

const celdasPesca = (f: FilaPesca) => [
    cifra(f.capturaKg),
    cifra(f.descarteKg),
    cifra(f.porcentajeDescarte),
    numero(f.lances),
    numero(f.dias),
    cifra(f.horas),
];

const columnasPesca = (primera: Columna, anchos: number[]): Columna[] => [
    primera,
    ...COLUMNAS_PESCA.map((titulo, i) => ({ titulo, ancho: anchos[i], derecha: true })),
];

export function tablaEspeciesDocx({ filas, total }: TablaPesca<{ especie: EspecieInforme }>) {
    return tabla(columnasPesca({ titulo: 'Especie', ancho: 33, cursiva: true }, [16, 14, 11, 10, 7, 9]), [
        ...filas.map((f) => ({ celdas: [f.especie.nombreCientifico, ...celdasPesca(f)] })),
        { celdas: ['Totales', ...celdasPesca(total)], negrita: true },
    ]);
}

export function tablaAreasDocx({ filas }: TablaPesca<{ area: string }>) {
    return tabla(
        columnasPesca({ titulo: 'Área', ancho: 18 }, [18, 18, 14, 11, 8, 13]),
        filas.map((f) => ({ celdas: [f.area, ...celdasPesca(f)] })),
    );
}

/** Las tablas de palangre tienen nueve columnas: con la letra de 12 los números se cortan. */
const LETRA_PALANGRE = 9;
const derecha = (titulo: string, ancho: number): Columna => ({ titulo, ancho, derecha: true });

export function tablaEspeciesPalangreDocx({ filas, total }: TablaPesca<{ especie: EspecieInforme }>) {
    const celdas = (f: FilaPesca) => [
        cifra(f.capturaKg),
        numero(f.piezas),
        cifra(f.descarteKg),
        numero(f.lances),
        numero(f.dias),
        cifra(f.horas),
        cifra(f.capturaPorMilAnzuelos),
        cifra(f.piezasPorMilAnzuelos),
    ];
    return tabla(
        [
            { titulo: 'Especie', ancho: 26, cursiva: true },
            derecha('Captura (kg)', 12),
            derecha('Piezas', 8),
            derecha('Descarte (kg)', 11),
            derecha('Lances', 7),
            derecha('Días', 6),
            derecha('Horas', 7),
            derecha('Capt./mil anz.', 11),
            derecha('Pzas./mil anz.', 12),
        ],
        [
            ...filas.map((f) => ({ celdas: [f.especie.nombreCientifico, ...celdas(f)] })),
            { celdas: ['Totales', ...celdas(total)], negrita: true },
        ],
        LETRA_PALANGRE,
    );
}

export function tablaAreasPalangreDocx({ filas, total }: TablaPesca<{ area: string }>) {
    const celdas = (f: FilaPesca) => [
        numero(f.lances),
        numero(f.dias),
        cifra(f.horas),
        cifra(f.capturaKg),
        numero(f.piezas),
        cifra(f.descarteKg),
        cifra(f.capturaPorMilAnzuelos),
        cifra(f.piezasPorMilAnzuelos),
    ];
    return tabla(
        [
            { titulo: 'Área', ancho: 12 },
            derecha('Lances', 8),
            derecha('Días', 7),
            derecha('Horas', 8),
            derecha('Captura (kg)', 14),
            derecha('Piezas', 10),
            derecha('Descarte (kg)', 13),
            derecha('Capt./mil anz.', 14),
            derecha('Pzas./mil anz.', 14),
        ],
        [...filas.map((f) => ({ celdas: [f.area, ...celdas(f)] })), { celdas: ['Totales', ...celdas(total)], negrita: true }],
        LETRA_PALANGRE,
    );
}

const celdasCalamar = (f: FilaPesca) => [...celdasPesca(f), cifra(f.kgPorLineaHora)];
const columnasCalamar = (primera: Columna, anchos: number[]): Columna[] => [
    primera,
    ...[...COLUMNAS_PESCA, 'Kg/línea/h'].map((titulo, i) => derecha(titulo, anchos[i])),
];

export function tablaEspeciesCalamarDocx({ filas, total }: TablaPesca<{ especie: EspecieInforme }>) {
    return tabla(
        columnasCalamar({ titulo: 'Especie', ancho: 28, cursiva: true }, [14, 12, 10, 9, 7, 9, 11]),
        [
            ...filas.map((f) => ({ celdas: [f.especie.nombreCientifico, ...celdasCalamar(f)] })),
            { celdas: ['Totales', ...celdasCalamar(total)], negrita: true },
        ],
        10,
    );
}

export function tablaAreasCalamarDocx({ filas }: TablaPesca<{ area: string }>) {
    return tabla(
        columnasCalamar({ titulo: 'Área', ancho: 14 }, [16, 15, 12, 10, 8, 11, 14]),
        filas.map((f) => ({ celdas: [f.area, ...celdasCalamar(f)] })),
        10,
    );
}

export function tablaProduccionCalamarDocx(filas: FilaProduccion[]) {
    return tabla(
        [
            { titulo: 'Especie', ancho: 34, cursiva: true },
            { titulo: 'Producto', ancho: 20 },
            { titulo: 'Clasificación', ancho: 18 },
            derecha('Blocks', 12),
            derecha('Kilos', 16),
        ],
        filas.map((f) => ({
            celdas: [f.especie.nombreCientifico, f.producto, f.categoria ?? '-', numero(f.blocks), cifra(f.kg)],
        })),
    );
}

export function tablaMadurezDocx({ filas, total }: Madurez) {
    return tabla(
        [{ titulo: 'Estadío', ancho: 40 }, derecha('Machos', 30), derecha('Hembras', 30)],
        [
            ...filas.map((f) => ({ celdas: [numero(f.estadio), numero(f.machos), numero(f.hembras)] })),
            { celdas: ['Total', numero(total.machos), numero(total.hembras)], negrita: true },
        ],
    );
}

export function tablaBlocksDocx(filas: FilaBlocks[]) {
    return tabla(
        [
            { titulo: 'Producto', ancho: 18 },
            { titulo: 'Clasificación', ancho: 18 },
            derecha('Blocks', 11),
            derecha('Ejemplares', 15),
            derecha('LM medio (cm)', 18),
            derecha('Mín.', 10),
            derecha('Máx.', 10),
        ],
        filas.map((f) => ({
            celdas: [f.producto, f.categoria ?? '-', numero(f.blocks), numero(f.ejemplares), cifra(f.media), cifra(f.minimo), cifra(f.maximo)],
        })),
        11,
    );
}

export function tablaProduccionDocx(filas: FilaProduccion[]) {
    return tabla(
        [
            { titulo: 'Especie', ancho: 34, cursiva: true },
            { titulo: 'Producto', ancho: 22 },
            { titulo: 'Categoría', ancho: 15 },
            { titulo: 'Kilos', ancho: 17, derecha: true },
            { titulo: 'Factor', ancho: 12, derecha: true },
        ],
        filas.map((f) => ({
            celdas: [
                f.especie.nombreCientifico,
                f.producto,
                f.categoria ?? '-',
                cifra(f.kg),
                f.factores.length ? f.factores.map(cifra).join(' / ') : '-',
            ],
        })),
    );
}

export function tablaEstadisticasDocx({ filas, tallaJuvenil }: DistribucionTallas) {
    const titulos = ['Media', 'Desv.St', 'Porcent.', 'Suma N', 'Suma X', 'Suma X2'];
    const anchos = tallaJuvenil === null ? [11, 12, 14, 12, 12, 19] : [9, 11, 13, 11, 11, 17];
    const columnas: Columna[] = [
        { titulo: 'Sexo', ancho: tallaJuvenil === null ? 20 : 18 },
        ...titulos.map((titulo, i) => ({ titulo, ancho: anchos[i], derecha: true })),
    ];
    if (tallaJuvenil !== null) columnas.push({ titulo: `%<${tallaJuvenil}`, ancho: 10, derecha: true });
    return tabla(
        columnas,
        filas.map((f) => ({
            celdas: [
                f.sexo,
                cifra(f.media),
                cifra(f.desvio),
                cifra(f.porcentaje),
                numero(f.n),
                numero(f.sumaX),
                numero(f.sumaX2),
                f.porcentajeJuveniles === null ? '' : cifra(f.porcentajeJuveniles),
            ],
            negrita: f.sexo === 'Total',
        })),
    );
}
