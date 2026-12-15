import { Injectable, NotFoundException } from '@nestjs/common';
import * as PDFDocument from 'pdfkit';
import { PrismaService } from '../../prisma/prisma.service';
import { cuadricula } from '../../obs-domain';

@Injectable()
export class ReciboOtolitosService {
    constructor(private readonly prisma: PrismaService) {}

    async generarReciboPdf(mareaId: string): Promise<Buffer> {
        const marea = await this.prisma.marea.findUnique({
            where: { id: mareaId },
            include: {
                buque: true,
                observadorPrincipal: true,
                datos: {
                    include: {
                        etapaObservada_marea: {
                            orderBy: { numero: 'asc' },
                            include: {
                                lance_etapa: {
                                    orderBy: { nroLance: 'asc' },
                                    include: {
                                        muestra_lance: {
                                            include: {
                                                especie: true,
                                                submuestra_muestra: true,
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });

        if (!marea || !marea.datos) {
            throw new NotFoundException('La marea no tiene datos consolidados para generar el recibo de otolitos.');
        }

        // Agrupar lances con submuestras (o muestras con edad/otolitos) por especie
        const porEspecie = new Map<
            string,
            { nombreVulgar: string; nombreCientifico: string; lances: Array<{ nroLance: number; area: string }> }
        >();

        let totalEjemplares = 0;
        for (const et of marea.datos.etapaObservada_marea) {
            for (const l of et.lance_etapa) {
                const area =
                    l.gradosLatIni != null &&
                    l.minutosLatIniX100 != null &&
                    l.gradosLonIni != null &&
                    l.minutosLonIniX100 != null
                        ? cuadricula({
                              latitud: { grados: l.gradosLatIni, minutosX100: l.minutosLatIniX100 },
                              longitud: { grados: l.gradosLonIni, minutosX100: l.minutosLonIniX100 },
                          }).codigo
                        : '-';

                for (const m of l.muestra_lance) {
                    if (m.submuestra_muestra.length === 0) continue;
                    totalEjemplares += m.submuestra_muestra.length;
                    const entry = porEspecie.get(m.especieId) ?? {
                        nombreVulgar: m.especie.nombreVulgar,
                        nombreCientifico: m.especie.nombreCientifico,
                        lances: [],
                    };
                    if (!entry.lances.some(x => x.nroLance === l.nroLance)) {
                        entry.lances.push({ nroLance: l.nroLance, area });
                    }
                    porEspecie.set(m.especieId, entry);
                }
            }
        }

        const obsNombre =
            marea.datos.observador ||
            (marea.observadorPrincipal
                ? `${marea.observadorPrincipal.apellido}, ${marea.observadorPrincipal.nombre}`
                : '—');

        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({ size: 'A4', margin: 45, bufferPages: true });
            const chunks: Buffer[] = [];
            doc.on('data', (c: Buffer) => chunks.push(c));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            // Encabezado
            doc.font('Helvetica-Bold')
                .fontSize(12)
                .text('INSTITUTO NACIONAL DE INVESTIGACIÓN Y DESARROLLO PESQUERO', { align: 'center' });
            doc.moveDown(0.3);
            doc.moveTo(45, doc.y).lineTo(550, doc.y).stroke();
            doc.moveDown(1.2);

            // Recuadro principal
            const boxTop = doc.y;
            doc.rect(45, boxTop, 505, 165).stroke();
            doc.y = boxTop + 14;
            doc.font('Helvetica-Bold').fontSize(15).text('Recibí del Proyecto Observadores', 60, doc.y, { align: 'center', width: 475 });
            doc.moveDown(0.8);

            doc.font('Helvetica-Bold').fontSize(10).text(`Sobres con otolitos: `, 65, doc.y, { continued: true });
            doc.font('Helvetica').text(`${totalEjemplares > 0 ? totalEjemplares + ' ejemplares en submuestra' : '—'}`);
            doc.font('Helvetica-Bold').text(`Escamas: `, 65, doc.y, { continued: true });
            doc.font('Helvetica').text('—');
            doc.font('Helvetica-Bold').text(`Gónadas: `, 65, doc.y, { continued: true });
            doc.font('Helvetica').text('—');
            doc.moveDown(0.8);

            doc.font('Helvetica-Bold').text('Correspondiente a:', 65, doc.y, { underline: true });
            doc.moveDown(0.4);
            doc.font('Helvetica-Bold').text('Buque: ', 65, doc.y, { continued: true });
            doc.fontSize(11).text(marea.buque.nombreBuque);
            doc.fontSize(10).font('Helvetica-Bold').text('Marea: ', 65, doc.y, { continued: true });
            doc.font('Helvetica').text(`${marea.nroMarea}/${marea.anioMarea}`);
            doc.font('Helvetica-Bold').text('Observador: ', 65, doc.y, { continued: true });
            doc.font('Helvetica-Bold').text(obsNombre);

            doc.y = boxTop + 185;

            // Tabla de especies y lances
            const colX = { esp: 45, lance: 380, area: 465 };
            doc.font('Helvetica-Bold').fontSize(10);
            doc.text('ESPECIE', colX.esp, doc.y, { underline: true });
            doc.text('Nro. de lance', colX.lance, doc.y - 12, { width: 75, align: 'center', underline: true });
            doc.text('Área', colX.area, doc.y - 12, { width: 85, align: 'center', underline: true });
            doc.moveDown(0.6);

            doc.font('Helvetica').fontSize(9.5);
            if (porEspecie.size === 0) {
                doc.text('No se registraron submuestras con ejemplares en esta marea.', colX.esp, doc.y);
                doc.moveDown(1);
            } else {
                for (const esp of porEspecie.values()) {
                    let primero = true;
                    for (const l of esp.lances) {
                        if (doc.y > 720) doc.addPage();
                        const yRow = doc.y;
                        if (primero) {
                            doc.font('Helvetica').text(`${esp.nombreVulgar} `, colX.esp, yRow, { width: 325, continued: true });
                            doc.font('Helvetica-Oblique').text(`(${esp.nombreCientifico})`);
                            primero = false;
                        }
                        doc.font('Helvetica').text(String(l.nroLance), colX.lance, yRow, { width: 75, align: 'center' });
                        doc.text(l.area, colX.area, yRow, { width: 85, align: 'center' });
                        doc.moveDown(0.3);
                    }
                    doc.moveTo(45, doc.y).lineTo(550, doc.y).strokeColor('#CBD5E1').lineWidth(0.5).stroke().strokeColor('#000000').lineWidth(1);
                    doc.moveDown(0.4);
                }
            }

            // Firma y fecha
            doc.moveDown(2.5);
            const sigY = doc.y;
            doc.moveTo(350, sigY).lineTo(540, sigY).stroke();
            doc.font('Helvetica').fontSize(9).text('Firma y aclaración', 350, sigY + 6, { width: 190, align: 'center' });
            const hoy = new Date();
            const fechaStr = `${String(hoy.getDate()).padStart(2, '0')}/${String(hoy.getMonth() + 1).padStart(2, '0')}/${String(hoy.getFullYear()).slice(-2)}`;
            doc.font('Helvetica-Bold').text(`Fecha: ${fechaStr}`, 350, sigY + 22, { width: 190, align: 'center' });

            // Numeración de páginas
            const range = doc.bufferedPageRange();
            for (let i = range.start; i < range.start + range.count; i++) {
                doc.switchToPage(i);
                doc.font('Helvetica').fontSize(8.5).text(
                    `Página ${i + 1} de ${range.count}`,
                    45,
                    doc.page.height - 35,
                    { align: 'center', width: doc.page.width - 90 },
                );
            }

            doc.end();
        });
    }
}
