/** Piezas de Word comunes al informe: Times New Roman y medidas en puntos, como en ControlMareas. */
import { AlignmentType, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import type { Tramo } from './narrativa';

export const FUENTE = 'Times New Roman';
/** Ancho útil de la plantilla (A4 menos márgenes), en veinteavos de punto. */
const ANCHO_UTIL = 11906 - 1134 - 992;
const GRIS = 'D3D3D3';

export type Alineacion = (typeof AlignmentType)[keyof typeof AlignmentType];

export interface OpcionesParrafo {
    tamano?: number;
    alineacion?: Alineacion;
    antes?: number;
    despues?: number;
}

export function parrafo(tramos: Tramo[], { tamano = 12, alineacion, antes = 0, despues = 0 }: OpcionesParrafo = {}): Paragraph {
    return new Paragraph({
        alignment: alineacion,
        spacing: { before: antes * 20, after: despues * 20 },
        // La marca de párrafo también lleva la letra, para que los renglones vacíos midan lo mismo
        run: { font: FUENTE, size: tamano * 2 },
        children: tramos.map((t) => new TextRun({ text: t.texto, bold: t.negrita, italics: t.cursiva, font: FUENTE, size: tamano * 2 })),
    });
}

export interface Columna {
    titulo: string;
    /** Porcentaje del ancho útil */
    ancho: number;
    derecha?: boolean;
    cursiva?: boolean;
}

export interface Fila {
    celdas: string[];
    negrita?: boolean;
}

/** Tabla con cuadrícula, encabezado gris que se repite en cada hoja. */
export function tabla(columnas: Columna[], filas: Fila[], tamano = 12): Table {
    const total = columnas.reduce((s, c) => s + c.ancho, 0);
    const anchos = columnas.map((c) => Math.round((ANCHO_UTIL * c.ancho) / total));
    const fila = (celdas: string[], encabezado: boolean, negrita: boolean) =>
        new TableRow({
            tableHeader: encabezado,
            children: columnas.map(
                (c, i) =>
                    new TableCell({
                        width: { size: anchos[i], type: WidthType.DXA },
                        shading: encabezado ? { fill: GRIS } : undefined,
                        margins: tamano < 12 ? { left: 40, right: 40 } : { left: 80, right: 80 },
                        children: [
                            parrafo([{ texto: celdas[i] ?? '', negrita, cursiva: c.cursiva && !negrita }], {
                                tamano,
                                alineacion: c.derecha ? AlignmentType.RIGHT : AlignmentType.LEFT,
                            }),
                        ],
                    }),
            ),
        });
    return new Table({
        alignment: AlignmentType.CENTER,
        width: { size: anchos.reduce((s, a) => s + a, 0), type: WidthType.DXA },
        columnWidths: anchos,
        rows: [
            fila(columnas.map((c) => c.titulo), true, true),
            ...filas.map((f) => fila(f.celdas, false, f.negrita ?? false)),
        ],
    });
}
