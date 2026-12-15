import { Injectable, NotFoundException } from '@nestjs/common';
import {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    Header,
    ImageRun,
    Packer,
    PageBreak,
    PageNumber,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
} from 'docx';
import { PrismaService } from '../../prisma/prisma.service';
import { MapaGraficoService } from './mapa-grafico.service';
import { calcularCapturas, cuadricula } from '../../obs-domain';

const FONT = 'Times New Roman';

function fmtFechaAr(d: Date | null | undefined): string {
    if (!d) return '—';
    const iso = d.toISOString().slice(0, 10);
    const [y, m, day] = iso.split('-');
    return `${day}/${m}/${y}`;
}

function fmtNum(n: number, dec = 2): string {
    return n.toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function pTexto(
    texto: string,
    opts: { size?: number; bold?: boolean; italic?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; after?: number; before?: number } = {},
): Paragraph {
    return new Paragraph({
        alignment: opts.align ?? AlignmentType.LEFT,
        spacing: { after: opts.after ?? 120, before: opts.before ?? 0 },
        children: [
            new TextRun({
                text: texto,
                font: FONT,
                size: (opts.size ?? 11) * 2,
                bold: opts.bold,
                italics: opts.italic,
            }),
        ],
    });
}

function celda(texto: string, opts: { bold?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; shading?: string } = {}): TableCell {
    return new TableCell({
        shading: opts.shading ? { fill: opts.shading } : undefined,
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        children: [
            new Paragraph({
                alignment: opts.align ?? AlignmentType.LEFT,
                children: [
                    new TextRun({
                        text: texto,
                        font: FONT,
                        size: 18, // 9pt
                        bold: opts.bold,
                    }),
                ],
            }),
        ],
    });
}

function tablaConEstilo(headers: string[], filas: string[][], alineaciones?: (typeof AlignmentType)[keyof typeof AlignmentType][]): Table {
    const border = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
    return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
            top: border,
            bottom: border,
            left: border,
            right: border,
            insideHorizontal: border,
            insideVertical: border,
        },
        rows: [
            new TableRow({
                tableHeader: true,
                children: headers.map((h, i) =>
                    celda(h, { bold: true, shading: 'E2E8F0', align: alineaciones?.[i] ?? AlignmentType.LEFT }),
                ),
            }),
            ...filas.map(
                fila =>
                    new TableRow({
                        children: fila.map((val, i) =>
                            celda(val, { align: alineaciones?.[i] ?? AlignmentType.LEFT }),
                        ),
                    }),
            ),
        ],
    });
}

@Injectable()
export class InformeWordService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly mapaGrafico: MapaGraficoService,
    ) {}

    async generarInformeWord(mareaId: string, revisorNombre = 'Equipo Técnico SIGMA'): Promise<Buffer> {
        const marea = await this.prisma.marea.findUnique({
            where: { id: mareaId },
            include: {
                buque: true,
                artePrincipal: true,
                pesqueria: true,
                observadorPrincipal: true,
                datos: {
                    include: {
                        artes_marea: { include: { arte: true } },
                        mareaProducto_marea: { include: { especie: true, producto: true } },
                        red_marea: true,
                        palangre_marea: true,
                        etapaObservada_marea: {
                            orderBy: { numero: 'asc' },
                            include: {
                                puertoZarpada: true,
                                puertoArribo: true,
                                lance_etapa: {
                                    orderBy: { nroLance: 'asc' },
                                    include: {
                                        arte: true,
                                        lanceArrastre_lance: true,
                                        lancePalangre_lance: true,
                                        captura_lance: { include: { especie: true } },
                                        muestra_lance: {
                                            include: {
                                                especie: true,
                                                muestraDetalleTalla_muestra: { orderBy: { tallaX10: 'asc' } },
                                            },
                                        },
                                    },
                                },
                                produccion_etapa: true,
                            },
                        },
                        informeMarea_marea: true,
                    },
                },
            },
        });

        if (!marea || !marea.datos) {
            throw new NotFoundException('La marea no tiene datos consolidados para generar el informe.');
        }

        const datos = marea.datos;
        const etapas = datos.etapaObservada_marea;
        const children: (Paragraph | Table)[] = [];

        // ---------------------------------------------------------------------
        // PORTADA
        // ---------------------------------------------------------------------
        children.push(
            pTexto('INSTITUTO NACIONAL DE INVESTIGACIÓN Y DESARROLLO PESQUERO', {
                size: 14,
                bold: true,
                align: AlignmentType.CENTER,
                before: 600,
                after: 200,
            }),
            pTexto('PROGRAMA ADQUISICIÓN DE INFORMACIÓN BIOLÓGICO-PESQUERA Y AMBIENTAL', {
                size: 11,
                align: AlignmentType.CENTER,
                after: 1400,
            }),
            pTexto('INFORME FINAL DE MAREA', {
                size: 20,
                bold: true,
                align: AlignmentType.CENTER,
                after: 300,
            }),
            pTexto(`Marea ${String(marea.nroMarea).padStart(2, '0')} / ${marea.anioMarea}`, {
                size: 16,
                bold: true,
                align: AlignmentType.CENTER,
                after: 200,
            }),
            pTexto(`Buque: ${marea.buque.nombreBuque} (Mat. ${marea.buque.matricula})`, {
                size: 13,
                align: AlignmentType.CENTER,
                after: 1200,
            }),
            pTexto(`Revisor / Responsable: ${revisorNombre}`, {
                size: 12,
                align: AlignmentType.CENTER,
                after: 200,
            }),
            pTexto(`Palabras clave: ${datos.tipoBuque}, ${marea.pesqueria?.nombre ?? datos.tipoArte}`, {
                size: 11,
                italic: true,
                align: AlignmentType.CENTER,
                after: 1600,
            }),
            pTexto(`Mar del Plata, ${new Date().getFullYear()}`, {
                size: 12,
                align: AlignmentType.CENTER,
                after: 200,
            }),
            new Paragraph({ children: [new PageBreak()] }),
        );

        // ---------------------------------------------------------------------
        // CABECERA TÉCNICA (PÁGINA 2)
        // ---------------------------------------------------------------------
        children.push(
            pTexto('INFORME FINAL DE MAREA', { size: 18, bold: true, align: AlignmentType.CENTER, after: 80 }),
            pTexto(revisorNombre, { size: 16, align: AlignmentType.CENTER, after: 80 }),
            pTexto('Programa Adquisición de Información Biológico-Pesquera y Ambiental', {
                size: 12,
                align: AlignmentType.CENTER,
                after: 240,
            }),
            pTexto(`Marea: ${marea.nroMarea}/${marea.anioMarea}`, { size: 14, bold: true, after: 120 }),
        );

        const textoFechas =
            etapas.length > 0
                ? etapas.map(e => `${fmtFechaAr(e.fechaZarpada)} al ${fmtFechaAr(e.fechaArribo)}`).join(', ')
                : `${fmtFechaAr(datos.fechaInicio)} al ${fmtFechaAr(datos.fechaFin)}`;

        const esloraStr = marea.buque.esloraM ? `${fmtNum(Number(marea.buque.esloraM), 2)} m` : '— m';
        const potenciaStr = marea.buque.potenciaHp ? `${marea.buque.potenciaHp} HP` : '— HP';
        const obsNombre = datos.observador || (marea.observadorPrincipal ? `${marea.observadorPrincipal.apellido}, ${marea.observadorPrincipal.nombre}` : '—');

        children.push(
            pTexto(`Fechas de realización: ${textoFechas}`, { size: 14, bold: true, after: 120 }),
            pTexto(`Asistente Investigación Pesquera: ${obsNombre}`, { size: 14, bold: true, after: 120 }),
            pTexto(`Nombre del Buque: ${marea.buque.nombreBuque}. Eslora: ${esloraStr}. Potencia: ${potenciaStr}.`, {
                size: 14,
                bold: true,
                after: 120,
            }),
            pTexto(`Tipo de buque: ${datos.tipoBuque}`, { size: 14, bold: true, after: 200 }),
        );

        // ---------------------------------------------------------------------
        // RESUMEN Y SECCIONES DESCRIPTIVAS
        // ---------------------------------------------------------------------
        const totalLances = etapas.reduce((s, e) => s + e.lance_etapa.length, 0);
        const totalMuestras = etapas.reduce(
            (s, e) => s + e.lance_etapa.reduce((sm, l) => sm + l.muestra_lance.length, 0),
            0,
        );

        children.push(
            pTexto('Resumen', { size: 14, bold: true, after: 100 }),
            pTexto(
                `Durante la marea ${marea.nroMarea}/${marea.anioMarea} realizada a bordo del buque ${marea.buque.nombreBuque} (${datos.tipoBuque}, arte ${datos.tipoArte}) se ejecutaron ${etapas.length} etapa(s) de pesca, registrándose un total de ${totalLances} lances y ${totalMuestras} muestras biológicas.`,
                { size: 10, align: AlignmentType.JUSTIFIED, after: 100 },
            ),
            pTexto('Registro de captura incidental de aves y mamíferos marinos: {Especificar}', { size: 10, after: 60 }),
            pTexto('Aleteo de tiburones: {Especificar}', { size: 10, after: 60 }),
            pTexto('Habitabilidad del buque: {Especificar}', { size: 10, after: 180 }),
            pTexto('Palabras Clave', { size: 12, bold: true, after: 60 }),
            pTexto(`${datos.tipoBuque}, ${marea.pesqueria?.nombre ?? datos.tipoArte}`, { size: 12, after: 180 }),
            pTexto('Descripción artes de pesca', { size: 14, bold: true, after: 80 }),
            pTexto('Denominación y tipo:', { size: 12, italic: true, after: 40 }),
            pTexto(datos.artes_marea.map(a => a.arte.nombre).join(', ') || marea.artePrincipal?.nombre || datos.tipoArte, {
                size: 12,
                after: 100,
            }),
            pTexto('Características generales', { size: 12, italic: true, after: 40 }),
            pTexto(datos.informeMarea_marea?.descripcionArtes ?? '{Describir en base al Modeinfo}', { size: 12, after: 120 }),
            pTexto('Metodología de captura, estimación y producción', { size: 14, bold: true, after: 80 }),
            pTexto(
                [
                    datos.informeMarea_marea?.operatoria,
                    datos.informeMarea_marea?.metodologiaEstimacion,
                    datos.informeMarea_marea?.metodologiaMuestreo,
                ]
                    .filter(Boolean)
                    .join('\n') || '{Describir en base al Modeinfo}',
                { size: 12, after: 200 },
            ),
            pTexto('Resultados obtenidos', { size: 14, bold: true, after: 140 }),
        );

        // ---------------------------------------------------------------------
        // RESULTADOS POR ETAPA
        // ---------------------------------------------------------------------
        const mpById = new Map(datos.mareaProducto_marea.map(mp => [mp.id, mp]));

        for (const etapa of etapas) {
            children.push(
                pTexto(`ETAPA ${etapa.numero} / VIAJE ${etapa.numero}`, { size: 14, bold: true, after: 60 }),
                pTexto(`Del ${fmtFechaAr(etapa.fechaZarpada)} al ${fmtFechaAr(etapa.fechaArribo)}`, {
                    size: 11,
                    italic: true,
                    after: 140,
                }),
            );

            // 1. Captura por especie y 2. Captura por área
            const capPorEspecie = new Map<string, { nombre: string; capturaG: number; descarteG: number }>();
            const capPorArea = new Map<string, { lances: number; capturaG: number }>();
            const lats: number[] = [];
            const lons: number[] = [];

            for (const l of etapa.lance_etapa) {
                const latDec = l.gradosLatIni != null && l.minutosLatIniX100 != null
                    ? -(l.gradosLatIni + l.minutosLatIniX100 / 6000)
                    : null;
                const lonDec = l.gradosLonIni != null && l.minutosLonIniX100 != null
                    ? -(l.gradosLonIni + l.minutosLonIniX100 / 6000)
                    : null;

                let codArea = 'S/D';
                if (latDec !== null && lonDec !== null) {
                    lats.push(latDec);
                    lons.push(lonDec);
                    codArea = cuadricula({
                        latitud: { grados: l.gradosLatIni!, minutosX100: l.minutosLatIniX100! },
                        longitud: { grados: l.gradosLonIni!, minutosX100: l.minutosLonIniX100! },
                    }).codigo;
                }

                const calc = calcularCapturas(
                    l.captura_lance.map(c => ({
                        especieId: c.especieId,
                        tipoDatoCaptura: c.tipoDatoCaptura,
                        datoCapturaX100: c.datoCapturaX100,
                        tipoDatoDescarte: c.tipoDatoDescarte,
                        datoDescarteX100: c.datoDescarteX100,
                        piezas: c.piezas,
                    })),
                    l.capturaTotalG,
                );

                let sumaLanceG = 0;
                l.captura_lance.forEach((c, idx) => {
                    const cg = calc.items[idx]?.capturaG ?? 0;
                    const dg = calc.items[idx]?.descarteG ?? 0;
                    sumaLanceG += cg;
                    const prev = capPorEspecie.get(c.especieId) ?? { nombre: c.especie.nombreVulgar, capturaG: 0, descarteG: 0 };
                    prev.capturaG += cg;
                    prev.descarteG += dg;
                    capPorEspecie.set(c.especieId, prev);
                });

                const areaPrev = capPorArea.get(codArea) ?? { lances: 0, capturaG: 0 };
                areaPrev.lances += 1;
                areaPrev.capturaG += sumaLanceG || (l.capturaTotalG ?? 0);
                capPorArea.set(codArea, areaPrev);
            }

            const totalCapG = Array.from(capPorEspecie.values()).reduce((s, v) => s + v.capturaG, 0);

            children.push(pTexto('Captura por especie', { size: 12, italic: true, after: 80 }));
            if (capPorEspecie.size === 0) {
                children.push(pTexto('No se registraron capturas en esta etapa.', { size: 10, after: 120 }));
            } else {
                const filasEsp = Array.from(capPorEspecie.values())
                    .sort((a, b) => b.capturaG - a.capturaG)
                    .map(e => [
                        e.nombre,
                        fmtNum(e.capturaG / 1000, 1),
                        fmtNum((e.capturaG - e.descarteG) / 1000, 1),
                        fmtNum(e.descarteG / 1000, 1),
                        totalCapG > 0 ? `${fmtNum((e.capturaG / totalCapG) * 100, 1)} %` : '0,0 %',
                    ]);
                children.push(
                    tablaConEstilo(
                        ['Especie', 'Captura (kg)', 'Retenida (kg)', 'Descarte (kg)', '% Total'],
                        filasEsp,
                        [AlignmentType.LEFT, AlignmentType.RIGHT, AlignmentType.RIGHT, AlignmentType.RIGHT, AlignmentType.RIGHT],
                    ),
                    pTexto('', { after: 120 }),
                );
            }

            children.push(pTexto('Captura por área', { size: 12, italic: true, after: 80 }));
            if (capPorArea.size > 0) {
                const totalAreaG = Array.from(capPorArea.values()).reduce((s, v) => s + v.capturaG, 0);
                const filasArea = Array.from(capPorArea.entries())
                    .sort((a, b) => b[1].capturaG - a[1].capturaG)
                    .map(([area, info]) => [
                        area,
                        String(info.lances),
                        fmtNum(info.capturaG / 1000, 1),
                        totalAreaG > 0 ? `${fmtNum((info.capturaG / totalAreaG) * 100, 1)} %` : '0,0 %',
                    ]);
                children.push(
                    tablaConEstilo(
                        ['Cuadrícula', 'Lances', 'Captura (kg)', '% Total'],
                        filasArea,
                        [AlignmentType.LEFT, AlignmentType.RIGHT, AlignmentType.RIGHT, AlignmentType.RIGHT],
                    ),
                    pTexto('', { after: 120 }),
                );
            }

            // 3. Producción
            children.push(pTexto('Producción', { size: 12, italic: true, after: 80 }));
            if (etapa.produccion_etapa.length === 0) {
                children.push(pTexto('No se registraron datos de producción para esta etapa.', { size: 10, after: 120 }));
            } else {
                const prodAgr = new Map<string, { esp: string; prod: string; factor: number; pesoG: number }>();
                for (const p of etapa.produccion_etapa) {
                    const mp = mpById.get(p.mareaProductoId);
                    const esp = mp?.especie.nombreVulgar ?? '—';
                    const prod = mp?.producto.codigo ?? '—';
                    const factor = (mp?.factorConversionX100 ?? 100) / 100;
                    const key = `${esp}|${prod}`;
                    const prev = prodAgr.get(key) ?? { esp, prod, factor, pesoG: 0 };
                    prev.pesoG += p.pesoG ?? 0;
                    prodAgr.set(key, prev);
                }
                const filasProd = Array.from(prodAgr.values()).map(v => [
                    v.esp,
                    v.prod,
                    fmtNum(v.pesoG / 1000, 1),
                    fmtNum(v.factor, 2),
                    fmtNum((v.pesoG * v.factor) / 1000, 1),
                ]);
                children.push(
                    tablaConEstilo(
                        ['Especie', 'Producto', 'Peso Producto (kg)', 'Factor', 'Peso Vivo (kg)'],
                        filasProd,
                        [AlignmentType.LEFT, AlignmentType.LEFT, AlignmentType.RIGHT, AlignmentType.RIGHT, AlignmentType.RIGHT],
                    ),
                    pTexto('', { after: 120 }),
                );
            }

            // 4. Localización del área de pesca (Mapa PNG)
            if (lats.length > 0 && lons.length > 0) {
                children.push(pTexto('Localización del área de pesca', { size: 12, italic: true, after: 80 }));
                const mapaPng = await this.mapaGrafico.renderMapaLancesPng(lats, lons);
                if (mapaPng) {
                    children.push(
                        new Paragraph({
                            alignment: AlignmentType.CENTER,
                            spacing: { after: 160 },
                            children: [
                                new ImageRun({
                                    data: mapaPng,
                                    transformation: { width: 520, height: 340 },
                                    type: 'png',
                                }),
                            ],
                        }),
                    );
                }
            }

            // 5. Distribución de frecuencias de longitudes (Gráficos)
            const tallasPorEspecie = new Map<string, { nombre: string; unidad: string; bins: Map<number, { m: number; h: number; i: number }> }>();
            for (const l of etapa.lance_etapa) {
                for (const m of l.muestra_lance) {
                    if (m.muestraDetalleTalla_muestra.length === 0) continue;
                    const entry = tallasPorEspecie.get(m.especieId) ?? {
                        nombre: m.especie.nombreVulgar,
                        unidad: m.unidadTalla,
                        bins: new Map(),
                    };
                    for (const dt of m.muestraDetalleTalla_muestra) {
                        const bin = entry.bins.get(dt.tallaX10) ?? { m: 0, h: 0, i: 0 };
                        bin.m += dt.machos;
                        bin.h += dt.hembras;
                        bin.i += dt.indeterminados;
                        entry.bins.set(dt.tallaX10, bin);
                    }
                    tallasPorEspecie.set(m.especieId, entry);
                }
            }

            if (tallasPorEspecie.size > 0) {
                children.push(pTexto('Distribución de frecuencias de longitudes', { size: 12, italic: true, after: 80 }));
                for (const espData of tallasPorEspecie.values()) {
                    const tallasOrdenadas = Array.from(espData.bins.keys()).sort((a, b) => a - b);
                    const labels = tallasOrdenadas.map(t => `${t / 10} ${espData.unidad}`);
                    const machos = tallasOrdenadas.map(t => espData.bins.get(t)!.m);
                    const hembras = tallasOrdenadas.map(t => espData.bins.get(t)!.h);
                    const indet = tallasOrdenadas.map(t => espData.bins.get(t)!.i);

                    const chartPng = await this.mapaGrafico.renderHistogramaTallasPng(
                        `Distribución de tallas — ${espData.nombre}`,
                        labels,
                        machos,
                        hembras,
                        indet,
                    );

                    children.push(
                        new Paragraph({
                            alignment: AlignmentType.CENTER,
                            spacing: { after: 160 },
                            children: [
                                new ImageRun({
                                    data: chartPng,
                                    transformation: { width: 520, height: 260 },
                                    type: 'png',
                                }),
                            ],
                        }),
                    );
                }
            }

            children.push(new Paragraph({ children: [new PageBreak()] }));
        }

        const doc = new Document({
            sections: [
                {
                    headers: {
                        default: new Header({
                            children: [
                                pTexto(`INIDEP · Marea ${marea.nroMarea}/${marea.anioMarea} · ${marea.buque.nombreBuque}`, {
                                    size: 9,
                                    italic: true,
                                    align: AlignmentType.RIGHT,
                                }),
                            ],
                        }),
                    },
                    footers: {
                        default: new Footer({
                            children: [
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    children: [
                                        new TextRun({ text: 'Página ', font: FONT, size: 18 }),
                                        new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18 }),
                                        new TextRun({ text: ' de ', font: FONT, size: 18 }),
                                        new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 18 }),
                                    ],
                                }),
                            ],
                        }),
                    },
                    children,
                },
            ],
        });

        return Packer.toBuffer(doc);
    }
}
