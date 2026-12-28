/** Mapa de localización de los lances, como MapRenderingService de ControlMareas. */
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas';
import * as fs from 'fs';
import * as path from 'path';
import { SANS } from './lienzo';

export interface Punto {
    /** Grados decimales, negativos al sur y al oeste */
    latitud: number;
    longitud: number;
}

export interface Encuadre {
    oeste: number;
    este: number;
    sur: number;
    norte: number;
}

const ANCHO_PLANO = 1000;
const MARGEN = { izquierdo: 130, derecho: 60, superior: 60, inferior: 130 };
const EJE = '#0A0A0A';
const CARPETA_CAPAS = path.join(__dirname, '..', 'assets', 'geojson');

/** Grados pares alrededor de los lances: llega siempre a 66° O y mide al menos 8° × 4°. */
export function encuadre(puntos: Punto[]): Encuadre {
    const latitudes = puntos.map((p) => p.latitud);
    const longitudes = puntos.map((p) => p.longitud);
    const [latMin, latMax] = [Math.min(...latitudes), Math.max(...latitudes)];
    const [lonMin, lonMax] = [Math.min(...longitudes), Math.max(...longitudes)];
    const margenLat = Math.max(Math.max(latMax - latMin, 0.2) * 0.05, 0.4);
    const margenLon = Math.max(Math.max(lonMax - lonMin, 0.2) * 0.05, 0.6);

    const oeste = Math.min(Math.floor((lonMin - margenLon) / 2) * 2, -66);
    const este = Math.max(Math.ceil((lonMax + margenLon) / 2) * 2, oeste + 8);
    const sur = Math.floor((latMin - margenLat) / 2) * 2;
    const norte = Math.max(Math.ceil((latMax + margenLat) / 2) * 2, sur + 4);
    return { oeste, este, sur, norte };
}

interface Estilo {
    relleno?: string;
    borde: string;
    grosor: number;
    trazo?: number[];
}

const ordenCapa = (nombre: string) => {
    if (nombre.includes('land')) return 0;
    if (nombre.includes('mt') || nombre.includes('isobata')) return 5;
    if (nombre.includes('zee') || nombre.includes('veda')) return 10;
    return nombre.includes('puerto') ? 20 : 50;
};

function estiloCapa(nombre: string): Estilo {
    const isobata = (grosor: number): Estilo => ({ borde: 'rgba(128,128,128,0.31)', grosor, trazo: [10, 10] });
    if (nombre.includes('land')) return { relleno: '#99CCCC', borde: '#0F172A', grosor: 1.5 };
    if (nombre.includes('1000mt')) return isobata(0.5);
    if (nombre.includes('200mt')) return isobata(0.4);
    if (nombre.includes('100mt')) return isobata(0.3);
    if (nombre.includes('zee-50m')) return { borde: '#1565C0', grosor: 2.5 };
    if (nombre.includes('zee-200millas')) return { borde: '#D32F2F', grosor: 2.5 };
    if (nombre.includes('veda')) return { relleno: 'rgba(183,28,28,0.25)', borde: '#B71C1C', grosor: 2 };
    if (nombre.includes('isobata') || nombre.includes('mt')) return { borde: 'rgba(128,128,128,0.31)', grosor: 0.4 };
    return { borde: '#808080', grosor: 1 };
}

interface Capa {
    nombre: string;
    elementos: { geometry?: { type: string; coordinates: any }; properties?: { NOMBRE?: string } }[];
}

let capas: Capa[] | null = null;

/** Se leen una sola vez: la costa pesa casi 3 MB. */
function leerCapas(): Capa[] {
    return (capas ??= fs
        .readdirSync(CARPETA_CAPAS)
        .filter((f) => f.endsWith('.geojson'))
        .sort()
        .map((f) => ({
            nombre: f.slice(0, -'.geojson'.length).toLowerCase(),
            elementos: JSON.parse(fs.readFileSync(path.join(CARPETA_CAPAS, f), 'utf8')).features ?? [],
        }))
        .sort((a, b) => ordenCapa(a.nombre) - ordenCapa(b.nombre)));
}

type Proyeccion = (longitud: number, latitud: number) => [number, number];

function trazar(ctx: SKRSContext2D, puntos: [number, number][], proyectar: Proyeccion) {
    puntos.forEach(([lon, lat], i) => {
        const [x, y] = proyectar(lon, lat);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
}

function circulo(ctx: SKRSContext2D, x: number, y: number, radio: number) {
    ctx.beginPath();
    ctx.arc(x, y, radio, 0, Math.PI * 2);
}

function dibujarCapa(ctx: SKRSContext2D, capa: Capa, proyectar: Proyeccion, limites: Encuadre) {
    const estilo = estiloCapa(capa.nombre);
    for (const { geometry, properties } of capa.elementos) {
        if (!geometry) continue;
        const { type, coordinates } = geometry;
        ctx.strokeStyle = estilo.borde;
        ctx.lineWidth = estilo.grosor;
        ctx.setLineDash(estilo.trazo ?? []);

        if (type === 'Polygon' || type === 'MultiPolygon') {
            // Solo el contorno exterior de cada polígono
            for (const anillos of type === 'Polygon' ? [coordinates] : coordinates) {
                if (!anillos.length) continue;
                ctx.beginPath();
                trazar(ctx, anillos[0], proyectar);
                ctx.closePath();
                if (estilo.relleno) {
                    ctx.fillStyle = estilo.relleno;
                    ctx.fill();
                }
                ctx.stroke();
            }
        } else if (type === 'LineString' || type === 'MultiLineString') {
            for (const linea of type === 'LineString' ? [coordinates] : coordinates) {
                ctx.beginPath();
                trazar(ctx, linea, proyectar);
                ctx.stroke();
            }
        } else if (type === 'Point' && capa.nombre.includes('puertos')) {
            const [lon, lat] = coordinates;
            if (lon < limites.oeste || lon > limites.este || lat < limites.sur || lat > limites.norte) continue;
            const [x, y] = proyectar(lon, lat);
            ctx.setLineDash([]);
            ctx.strokeStyle = '#D32F2F';
            ctx.lineWidth = 2;
            circulo(ctx, x, y, 10);
            ctx.stroke();
            if (properties?.NOMBRE) {
                ctx.fillStyle = EJE;
                ctx.font = `bold 22px ${SANS}`;
                ctx.textAlign = 'left';
                ctx.fillText(properties.NOMBRE, x + 20, y + 10);
            }
        }
    }
    ctx.setLineDash([]);
}

/** Marco con marcas cada 10′ y rótulos de cada grado. */
function dibujarEjes(ctx: SKRSContext2D, { oeste, este, sur, norte }: Encuadre, proyectar: Proyeccion) {
    ctx.strokeStyle = EJE;
    ctx.fillStyle = EJE;
    ctx.font = `20px ${SANS}`;
    ctx.textAlign = 'left';

    const [izquierda, arriba] = proyectar(oeste, norte);
    const [derecha, abajo] = proyectar(este, sur);
    ctx.lineWidth = 2;
    ctx.strokeRect(izquierda, arriba, derecha - izquierda, abajo - arriba);
    ctx.lineWidth = 1.5;

    const marca = (x: number, y: number, dx: number, dy: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + dy);
        ctx.stroke();
    };
    for (let i = 0; i <= (este - oeste) * 6; i++) {
        const [x] = proyectar(oeste + i / 6, sur);
        const largo = i % 6 === 0 ? 15 : 8;
        marca(x, abajo, 0, largo);
        marca(x, arriba, 0, -largo);
        if (i % 6 === 0) ctx.fillText(`º${Math.abs(oeste + i / 6)}`, x - 20, abajo + 50);
    }
    for (let i = 0; i <= (norte - sur) * 6; i++) {
        const [, y] = proyectar(oeste, sur + i / 6);
        const largo = i % 6 === 0 ? 15 : 8;
        marca(izquierda, y, -largo, 0);
        marca(derecha, y, largo, 0);
        if (i % 6 === 0) ctx.fillText(`º${Math.abs(sur + i / 6)}`, izquierda - 60, y + 10);
    }
    ctx.fillText('LW', izquierda - 50, abajo + 80);
    ctx.fillText('LS', izquierda - 80, abajo + 40);
}

export interface Imagen {
    png: Buffer;
    ancho: number;
    alto: number;
}

export function mapaLances(puntos: Punto[]): Imagen {
    const limites = encuadre(puntos);
    const { oeste, este, sur, norte } = limites;
    const coseno = Math.cos((((sur + norte) / 2) * Math.PI) / 180);
    const escala = ANCHO_PLANO / ((este - oeste) * coseno);
    const altoPlano = (norte - sur) * escala;
    const ancho = Math.ceil(ANCHO_PLANO + MARGEN.izquierdo + MARGEN.derecho);
    const alto = Math.ceil(altoPlano + MARGEN.superior + MARGEN.inferior);

    const lienzo = createCanvas(ancho, alto);
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, ancho, alto);
    const proyectar: Proyeccion = (lon, lat) => [
        MARGEN.izquierdo + (lon - oeste) * coseno * escala,
        MARGEN.superior + (norte - lat) * escala,
    ];

    ctx.save();
    ctx.beginPath();
    ctx.rect(MARGEN.izquierdo, MARGEN.superior, ANCHO_PLANO, altoPlano);
    ctx.clip();

    ctx.strokeStyle = 'rgba(182,182,182,0.35)';
    ctx.lineWidth = 1.5;
    for (let lon = oeste; lon <= este; lon++) {
        ctx.beginPath();
        trazar(ctx, [[lon, sur], [lon, norte]], proyectar);
        ctx.stroke();
    }
    for (let lat = sur; lat <= norte; lat++) {
        ctx.beginPath();
        trazar(ctx, [[oeste, lat], [este, lat]], proyectar);
        ctx.stroke();
    }

    for (const capa of leerCapas()) dibujarCapa(ctx, capa, proyectar, limites);

    ctx.fillStyle = '#111111';
    for (const p of puntos) {
        circulo(ctx, ...proyectar(p.longitud, p.latitud), 9);
        ctx.fill();
    }
    ctx.restore();

    dibujarEjes(ctx, limites, proyectar);
    return { png: lienzo.toBuffer('image/png'), ancho, alto };
}
