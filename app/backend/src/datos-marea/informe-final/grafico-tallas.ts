/** Curvas de frecuencia de longitudes, como RenderFrequencyChart de ControlMareas. */
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas';
import { CODIGO_LANGOSTINO, type DistribucionTallas } from './calculos';
import { SANS, SERIF } from './lienzo';
import { numero } from './narrativa';
import type { FrecuenciaInforme } from './tipos';

export const ANCHO_GRAFICO = 900;
export const ALTO_GRAFICO = 550;
const MARGEN = 80;
const ANCHO_PLANO = ANCHO_GRAFICO - MARGEN * 2;
const ALTO_PLANO = ALTO_GRAFICO - MARGEN * 2 - 40;
const BASE = ALTO_GRAFICO - MARGEN - 40;

export interface Serie {
    nombre: 'Machos' | 'Hembras' | 'Total';
    /** Raya y hueco; vacío es línea continua */
    trazo: number[];
    grosor: number;
    valor: (f: FrecuenciaInforme) => number;
}

/** Ancho de clase, en mm, con que se dibuja la curva del calamar: milímetro por milímetro sale en serrucho. */
const CLASE_CALAMAR_MM = 10;

/** La curva a dibujar; en calamar, sumada en clases y ubicada en el centro de cada una. */
export function curvaDelGrafico(d: DistribucionTallas): FrecuenciaInforme[] {
    if (!d.especie.codigoInidep?.startsWith('5702') || d.unidad !== 'mm') return d.curva;
    const clases = new Map<number, FrecuenciaInforme>();
    for (const f of d.curva) {
        const talla = Math.floor(f.talla / CLASE_CALAMAR_MM) * CLASE_CALAMAR_MM + CLASE_CALAMAR_MM / 2;
        const clase = clases.get(talla) ?? { talla, machos: 0, hembras: 0, indeterminados: 0 };
        clase.machos += f.machos;
        clase.hembras += f.hembras;
        clase.indeterminados += f.indeterminados;
        clases.set(talla, clase);
    }
    return [...clases.values()].sort((a, b) => a.talla - b.talla);
}

const total = (f: FrecuenciaInforme) => f.machos + f.hembras + f.indeterminados;

/** Qué líneas se dibujan. El total va solo si no se separa por sexo, salvo en el langostino. */
export function seriesDelGrafico(d: DistribucionTallas): Serie[] {
    const hay = (valor: Serie['valor']) => d.curva.some((f) => valor(f) > 0.01);
    const machos = !d.soloTotal && hay((f) => f.machos);
    const hembras = !d.soloTotal && hay((f) => f.hembras);
    const conTotal = d.especie.codigoInidep === CODIGO_LANGOSTINO || d.soloTotal || (!machos && !hembras);

    const series: Serie[] = [];
    if (machos) series.push({ nombre: 'Machos', trazo: [], grosor: 2, valor: (f) => f.machos });
    if (hembras) series.push({ nombre: 'Hembras', trazo: [10, 5, 2, 5], grosor: 2, valor: (f) => f.hembras });
    if (conTotal) series.push({ nombre: 'Total', trazo: [], grosor: 3.2, valor: total });
    return series;
}

/** Escalas: tallas de 5 en 5 (20 como mínimo) y un paso redondo de 1, 2 o 5 en el porcentaje. */
export function escalasDelGrafico(d: DistribucionTallas, series: Serie[]) {
    const puntos = curvaDelGrafico(d);
    const tallas = puntos.map((f) => f.talla);
    const minimoX = Math.floor(Math.min(...tallas) / 5) * 5;
    const maximoX = Math.max(Math.ceil(Math.max(...tallas) / 5) * 5, minimoX + 20);

    const mayor = Math.max(...puntos.flatMap((f) => series.map((s) => s.valor(f))), 0);
    const techo = mayor > 0 ? mayor * 1.15 : 10;
    const magnitud = 10 ** Math.floor(Math.log10(techo / 5));
    const resto = techo / 5 / magnitud;
    const paso = (resto < 1.5 ? 1 : resto < 3.5 ? 2 : resto < 7.5 ? 5 : 10) * magnitud;

    // De 5 en 5, salvo rangos tan anchos (calamar, en mm) que los rótulos se pisarían
    const pasoX = [5, 10, 20, 25, 50].find((p) => (maximoX - minimoX) / p <= 20) ?? 100;

    return { minimoX, maximoX, pasoX, maximoY: Math.ceil(techo / paso) * paso, paso };
}

function linea(ctx: SKRSContext2D, x1: number, y1: number, x2: number, y2: number) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}

/** Curva suavizada que pasa por los puntos (Catmull-Rom). */
function curva(ctx: SKRSContext2D, puntos: [number, number][]) {
    ctx.beginPath();
    ctx.moveTo(...puntos[0]);
    for (let i = 0; i < puntos.length - 1; i++) {
        const p0 = puntos[Math.max(i - 1, 0)];
        const p1 = puntos[i];
        const p2 = puntos[i + 1];
        const p3 = puntos[Math.min(i + 2, puntos.length - 1)];
        ctx.bezierCurveTo(
            p1[0] + (p2[0] - p0[0]) / 9,
            p1[1] + (p2[1] - p0[1]) / 9,
            p2[0] - (p3[0] - p1[0]) / 9,
            p2[1] - (p3[1] - p1[1]) / 9,
            p2[0],
            p2[1],
        );
    }
    ctx.stroke();
}

export function graficoTallas(d: DistribucionTallas): Buffer {
    const lienzo = createCanvas(ANCHO_GRAFICO, ALTO_GRAFICO);
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, ANCHO_GRAFICO, ALTO_GRAFICO);

    const series = seriesDelGrafico(d);
    const puntos = curvaDelGrafico(d);
    const { minimoX, maximoX, pasoX, maximoY, paso } = escalasDelGrafico(d, series);
    const x = (talla: number) => MARGEN + ((talla - minimoX) / (maximoX - minimoX)) * ANCHO_PLANO;
    const y = (porcentaje: number) => BASE - (porcentaje / maximoY) * ALTO_PLANO;

    ctx.fillStyle = '#000000';
    ctx.font = `12px ${SANS}`;
    const decimales = paso % 1 === 0 ? 0 : 1;
    for (let i = 0; i * paso <= maximoY + paso / 10; i++) {
        ctx.strokeStyle = '#808080';
        ctx.lineWidth = 0.5;
        linea(ctx, MARGEN, y(i * paso), ANCHO_GRAFICO - MARGEN, y(i * paso));
        ctx.textAlign = 'right';
        ctx.fillText(numero(i * paso, decimales), MARGEN - 10, y(i * paso) + 5);
    }

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.textAlign = 'center';
    for (let talla = Math.ceil(minimoX / pasoX) * pasoX; talla <= maximoX; talla += pasoX) {
        ctx.fillText(String(talla), x(talla), BASE + 20);
        linea(ctx, x(talla), BASE, x(talla), BASE + 5);
    }
    linea(ctx, MARGEN, BASE, ANCHO_GRAFICO - MARGEN, BASE);
    linea(ctx, MARGEN, MARGEN, MARGEN, BASE);
    if (d.tallaJuvenil !== null && d.tallaJuvenil >= minimoX && d.tallaJuvenil <= maximoX) {
        linea(ctx, x(d.tallaJuvenil), MARGEN, x(d.tallaJuvenil), BASE);
    }

    ctx.font = `bold 16px ${SERIF}`;
    ctx.fillText(`Talla (${d.unidad})`, ANCHO_GRAFICO / 2, ALTO_GRAFICO - MARGEN + 15);
    ctx.save();
    ctx.translate(25, ALTO_GRAFICO / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Frecuencia relativa (%)', 0, 0);
    ctx.restore();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const serie of series) {
        if (puntos.length < 2) break;
        ctx.lineWidth = serie.grosor;
        ctx.setLineDash(serie.trazo);
        curva(ctx, puntos.map((f) => [x(f.talla), y(serie.valor(f))]));
    }

    // Referencias, centradas al pie
    ctx.font = `14px ${SERIF}`;
    ctx.textAlign = 'left';
    ctx.lineCap = 'butt';
    const inicio = (ANCHO_GRAFICO - series.length * 120) / 2;
    series.forEach((serie, i) => {
        const desde = inicio + i * 120;
        ctx.lineWidth = serie.grosor;
        ctx.setLineDash(serie.trazo);
        linea(ctx, desde, ALTO_GRAFICO - 35, desde + 40, ALTO_GRAFICO - 35);
        ctx.fillText(serie.nombre, desde + 45, ALTO_GRAFICO - 30);
    });

    return lienzo.toBuffer('image/png');
}
