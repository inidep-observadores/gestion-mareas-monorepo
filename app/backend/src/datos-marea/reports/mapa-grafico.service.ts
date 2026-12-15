import { Injectable, Logger } from '@nestjs/common';
import { createCanvas } from '@napi-rs/canvas';
import { ChartJSNodeCanvas } from 'chartjs-node-canvas';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class MapaGraficoService {
    private readonly logger = new Logger(MapaGraficoService.name);
    private readonly chartRenderer: ChartJSNodeCanvas;

    constructor() {
        this.chartRenderer = new ChartJSNodeCanvas({
            width: 900,
            height: 450,
            backgroundColour: '#FFFFFF',
        });
    }

    private resolverAssetsGeoJsonDir(): string | null {
        const distDir = path.join(__dirname, '..', 'assets', 'geojson');
        if (fs.existsSync(distDir)) return distDir;
        const srcDir = path.join(process.cwd(), 'src', 'datos-marea', 'assets', 'geojson');
        if (fs.existsSync(srcDir)) return srcDir;
        return null;
    }

    /**
     * Genera el mapa PNG de localización del área de pesca replicando el estilo de MapRenderingService.cs.
     */
    async renderMapaLancesPng(latitudes: number[], longitudes: number[]): Promise<Buffer | null> {
        if (latitudes.length === 0 || longitudes.length === 0) return null;

        const minLat = Math.min(...latitudes);
        const maxLat = Math.max(...latitudes);
        const minLon = Math.min(...longitudes);
        const maxLon = Math.max(...longitudes);

        const latSpan = Math.max(0.5, maxLat - minLat);
        const lonSpan = Math.max(0.5, maxLon - minLon);
        const latMargin = Math.max(latSpan * 0.05, 0.4);
        const lonMargin = Math.max(lonSpan * 0.05, 0.6);

        const westAligned = Math.min(Math.floor((minLon - lonMargin) / 2) * 2, -66.0);
        let eastAligned = Math.ceil((maxLon + lonMargin) / 2) * 2;
        if (eastAligned - westAligned < 8.0) eastAligned = westAligned + 8.0;

        const southAligned = Math.floor((minLat - latMargin) / 2) * 2;
        let northAligned = Math.ceil((maxLat + latMargin) / 2) * 2;
        if (northAligned - southAligned < 4.0) northAligned = southAligned + 4.0;

        const midLat = (southAligned + northAligned) / 2;
        const cosLat = Math.cos((midLat * Math.PI) / 180);

        const plotWidth = 900;
        const geoW = (eastAligned - westAligned) * cosLat;
        const geoH = northAligned - southAligned;
        const scale = plotWidth / geoW;
        const plotHeight = Math.max(400, Math.min(1100, Math.round(geoH * scale)));

        const marginL = 85;
        const marginR = 30;
        const marginT = 30;
        const marginB = 65;

        const width = plotWidth + marginL + marginR;
        const height = plotHeight + marginT + marginB;

        const canvas = createCanvas(width, height);
        const ctx = canvas.getContext('2d');

        // Fondo blanco (océano)
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);

        const project = (lon: number, lat: number): [number, number] => [
            marginL + (lon - westAligned) * cosLat * scale,
            marginT + (northAligned - lat) * scale,
        ];

        ctx.save();
        ctx.beginPath();
        ctx.rect(marginL, marginT, plotWidth, plotHeight);
        ctx.clip();

        // Grilla de grados
        ctx.strokeStyle = 'rgba(182, 182, 182, 0.35)';
        ctx.lineWidth = 1.2;
        for (let lon = Math.ceil(westAligned); lon <= Math.floor(eastAligned); lon++) {
            const [x1, y1] = project(lon, southAligned);
            const [x2, y2] = project(lon, northAligned);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
        }
        for (let lat = Math.ceil(southAligned); lat <= Math.floor(northAligned); lat++) {
            const [x1, y1] = project(westAligned, lat);
            const [x2, y2] = project(eastAligned, lat);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
        }

        // Capas GeoJSON (Land primero, luego límites/isobatas, luego puertos)
        const geoDir = this.resolverAssetsGeoJsonDir();
        if (geoDir) {
            const capas = [
                { file: 'ne_50m_land.geojson', fill: '#99CCCC', stroke: '#0F172A', lw: 1.5, dash: [] as number[] },
                { file: '07-100mt.geojson', fill: null, stroke: '#94A3B8', lw: 0.9, dash: [4, 4] },
                { file: '08-200mt.geojson', fill: null, stroke: '#64748B', lw: 1.0, dash: [4, 4] },
                { file: '04-ZCP.geojson', fill: null, stroke: '#3B82F6', lw: 1.1, dash: [6, 4] },
                { file: '05-ZEE-200millas.geojson', fill: null, stroke: '#1D4ED8', lw: 1.2, dash: [8, 4] },
                { file: '10-Puertos.geojson', fill: '#D32F2F', stroke: '#D32F2F', lw: 1.2, dash: [] },
            ];

            for (const capa of capas) {
                const fullPath = path.join(geoDir, capa.file);
                if (!fs.existsSync(fullPath)) continue;
                try {
                    const fc = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
                    this.dibujarGeoJson(ctx, fc, project, capa.fill, capa.stroke, capa.lw, capa.dash, capa.file.includes('Puertos'));
                } catch (err: any) {
                    this.logger.warn(`Error dibujando capa ${capa.file}: ${err.message}`);
                }
            }
        }

        // Puntos de los lances
        ctx.fillStyle = '#111111';
        for (let i = 0; i < latitudes.length; i++) {
            const [px, py] = project(longitudes[i], latitudes[i]);
            ctx.beginPath();
            ctx.arc(px, py, 3.8, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();

        // Marco y escalas
        ctx.strokeStyle = '#0A0A0A';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(marginL, marginT, plotWidth, plotHeight);

        ctx.fillStyle = '#0A0A0A';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (let lon = Math.ceil(westAligned); lon <= Math.floor(eastAligned); lon += 2) {
            const [x] = project(lon, southAligned);
            ctx.fillText(`${Math.abs(lon)}°O`, x, marginT + plotHeight + 10);
        }

        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let lat = Math.ceil(southAligned); lat <= Math.floor(northAligned); lat += 2) {
            const [, y] = project(westAligned, lat);
            ctx.fillText(`${Math.abs(lat)}°S`, marginL - 10, y);
        }

        return canvas.toBuffer('image/png');
    }

    private dibujarGeoJson(
        ctx: any,
        fc: any,
        project: (lon: number, lat: number) => [number, number],
        fill: string | null,
        stroke: string,
        lw: number,
        dash: number[],
        esPuntos: boolean,
    ) {
        const features = fc?.features || [];
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.setLineDash(dash);

        for (const feat of features) {
            const geom = feat?.geometry;
            if (!geom) continue;

            if (esPuntos && geom.type === 'Point') {
                const [lon, lat] = geom.coordinates;
                const [px, py] = project(lon, lat);
                ctx.fillStyle = fill || stroke;
                ctx.beginPath();
                ctx.arc(px, py, 4, 0, Math.PI * 2);
                ctx.fill();
                const nombre = feat.properties?.nombre || feat.properties?.NOMBRE || feat.properties?.Name;
                if (nombre) {
                    ctx.font = 'bold 11px sans-serif';
                    ctx.fillText(String(nombre), px + 6, py + 4);
                }
                continue;
            }

            const trazarRing = (ring: number[][]) => {
                if (!ring || ring.length === 0) return;
                const [x0, y0] = project(ring[0][0], ring[0][1]);
                ctx.moveTo(x0, y0);
                for (let i = 1; i < ring.length; i++) {
                    const [xi, yi] = project(ring[i][0], ring[i][1]);
                    ctx.lineTo(xi, yi);
                }
            };

            if (geom.type === 'Polygon') {
                ctx.beginPath();
                for (const ring of geom.coordinates) trazarRing(ring);
                if (fill) {
                    ctx.fillStyle = fill;
                    ctx.fill();
                }
                ctx.stroke();
            } else if (geom.type === 'MultiPolygon') {
                ctx.beginPath();
                for (const poly of geom.coordinates) {
                    for (const ring of poly) trazarRing(ring);
                }
                if (fill) {
                    ctx.fillStyle = fill;
                    ctx.fill();
                }
                ctx.stroke();
            } else if (geom.type === 'LineString') {
                ctx.beginPath();
                trazarRing(geom.coordinates);
                ctx.stroke();
            } else if (geom.type === 'MultiLineString') {
                ctx.beginPath();
                for (const line of geom.coordinates) trazarRing(line);
                ctx.stroke();
            }
        }
        ctx.setLineDash([]);
    }

    /**
     * Genera el gráfico PNG de distribución de frecuencias de tallas por sexo.
     */
    async renderHistogramaTallasPng(
        titulo: string,
        tallasLabels: string[],
        machos: number[],
        hembras: number[],
        indeterminados: number[],
    ): Promise<Buffer> {
        const haySexos = machos.some(v => v > 0) || hembras.some(v => v > 0);
        const datasets = haySexos
            ? [
                  { label: 'Machos', data: machos, backgroundColor: '#2563EB' },
                  { label: 'Hembras', data: hembras, backgroundColor: '#DC2626' },
                  ...(indeterminados.some(v => v > 0)
                      ? [{ label: 'Indeterminados', data: indeterminados, backgroundColor: '#9CA3AF' }]
                      : []),
              ]
            : [{ label: 'Total ejemplares', data: indeterminados, backgroundColor: '#0F766E' }];

        return this.chartRenderer.renderToBuffer({
            type: 'bar',
            data: { labels: tallasLabels, datasets },
            options: {
                responsive: false,
                plugins: {
                    title: { display: true, text: titulo, font: { size: 15, weight: 'bold' } },
                    legend: { position: 'top' },
                },
                scales: {
                    x: { title: { display: true, text: 'Talla' } },
                    y: { beginAtZero: true, title: { display: true, text: 'Frecuencia (N)' } },
                },
            },
        });
    }
}
