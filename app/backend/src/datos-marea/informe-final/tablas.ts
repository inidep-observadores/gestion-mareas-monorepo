/** Las tablas del informe de arrastre, con las columnas y los anchos de ControlMareas. */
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
