/**
 * Controles propios de SIGMA: las posiciones de los lances contra el recorrido satelital del buque, como hacía
 * ControlMareas con el archivo «T». OBS 2027 no tiene el recorrido, así que la regla no está en obs-domain.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { distanciaMillas, posicionFinal, posicionInicial, type Posicion } from '../obs-domain';
import type { HallazgoDeMarea, Ubicacion } from './reglas-marea';

export interface PuntoTrack {
    timestamp: Date;
    lat: number;
    lon: number;
}

/** Parámetros de ControlMareas. */
export const VELOCIDAD_TRASLADO_NUDOS = 11;
export const TOLERANCIA_MILLAS = 10;
export const VENTANA_HORAS = 2;

const HORA_MS = 3_600_000;
const DIA_MS = 24 * HORA_MS;

/** Los lances se anotan en hora argentina; el recorrido se guarda como instante. */
const instanteLocal = (fecha: string, minutos: number) => Date.parse(`${fecha}T00:00:00-03:00`) + minutos * 60_000;

interface Extremo {
    cual: 'inicio' | 'fin';
    momento: number;
    posicion: Posicion;
    campo: string;
}

function extremos(l: any): Extremo[] {
    const lista: Extremo[] = [];
    if (!l.fecha) return lista;
    const inicio = l.horaIni === null || l.horaIni === undefined ? null : instanteLocal(l.fecha, l.horaIni);
    const pIni = posicionInicial(l);
    if (inicio !== null && pIni) lista.push({ cual: 'inicio', momento: inicio, posicion: pIni, campo: 'posicionInicial' });
    const pFin = posicionFinal(l);
    if (l.horaFin !== null && l.horaFin !== undefined && pFin) {
        let fin = instanteLocal(l.fechaFin ?? l.fecha, l.horaFin);
        // Sin fecha de fin, una hora menor que la de inicio es del día siguiente
        if (!l.fechaFin && inicio !== null && fin < inicio) fin += DIA_MS;
        lista.push({ cual: 'fin', momento: fin, posicion: pFin, campo: 'posicionFinal' });
    }
    return lista;
}

/** Ambos hemisferios son fijos (S y O), como en las posiciones de los lances. */
const posicionDelPunto = (p: PuntoTrack): Posicion => ({
    latitud: { grados: 0, minutosX100: -p.lat * 6000 },
    longitud: { grados: 0, minutosX100: -p.lon * 6000 },
});

/** Intervalo en el que hacen falta puntos del recorrido; null si ningún lance tiene hora y posición. */
export function rangoDelTrack(lances: any[]): { desde: Date; hasta: Date } | null {
    const momentos = lances.flatMap(extremos).map((e) => e.momento);
    if (!momentos.length) return null;
    return {
        desde: new Date(Math.min(...momentos) - VENTANA_HORAS * HORA_MS),
        hasta: new Date(Math.max(...momentos) + VENTANA_HORAS * HORA_MS),
    };
}

/**
 * De los puntos cercanos en el tiempo, el que mejor explica la posición: la distancia que ni navegando a velocidad
 * de traslado se podía cubrir. Null si no hay puntos en la ventana.
 */
function mejorExplicacion(e: Extremo, puntos: PuntoTrack[]) {
    let mejor: { sobrante: number; distancia: number; minutos: number } | null = null;
    for (const p of puntos) {
        const horas = Math.abs(e.momento - p.timestamp.getTime()) / HORA_MS;
        if (horas > VENTANA_HORAS) continue;
        const distancia = distanciaMillas(e.posicion, posicionDelPunto(p));
        const sobrante = distancia - VELOCIDAD_TRASLADO_NUDOS * horas;
        if (!mejor || sobrante < mejor.sobrante) mejor = { sobrante, distancia, minutos: horas * 60 };
    }
    return mejor;
}

const millas = (n: number) => n.toFixed(1).replace('.', ',');

export function revisarTrack(lances: any[], puntos: PuntoTrack[], mareaId: string): HallazgoDeMarea[] {
    const conDatos = lances.map((l) => ({ l, extremos: extremos(l) })).filter((x) => x.extremos.length);
    if (!conDatos.length) return [];

    const sinTrack: HallazgoDeMarea = {
        codigo: 'CM-TRK-002',
        nivel: 'advertencia',
        mensaje: 'No hay recorrido satelital del buque para las fechas de los lances: las posiciones no se controlaron.',
        tabla: 'imp_mareas_datos',
        modulo: 'marea',
        registroId: mareaId,
    };
    if (!puntos.length) return [sinTrack];

    return conDatos.flatMap(({ l, extremos }) => {
        const lugar: Ubicacion = {
            tabla: 'imp_lances', modulo: 'lances', registroId: l.id, lanceId: l.id,
            nroLance: l.nroLance, fecha: l.fecha, etiqueta: `Lance ${l.nroLance}`,
        };
        const hallazgos: HallazgoDeMarea[] = [];
        const sinCubrir: string[] = [];
        for (const e of extremos) {
            const m = mejorExplicacion(e, puntos);
            if (!m) sinCubrir.push(e.cual);
            else if (m.sobrante > TOLERANCIA_MILLAS) {
                hallazgos.push({
                    ...lugar,
                    codigo: 'CM-TRK-001',
                    nivel: 'advertencia',
                    campo: e.campo,
                    mensaje:
                        `La posición de ${e.cual} está a ${millas(m.distancia)} millas del recorrido del buque ` +
                        `(a ${m.minutos.toFixed(0)} minutos): sobran ${millas(m.sobrante)} millas aun navegando a ${VELOCIDAD_TRASLADO_NUDOS} nudos.`,
                });
            }
        }
        if (sinCubrir.length) {
            hallazgos.push({
                ...lugar,
                codigo: 'CM-TRK-002',
                nivel: 'advertencia',
                mensaje: `Sin recorrido satelital a menos de ${VENTANA_HORAS} horas del ${sinCubrir.join(' ni del ')}: la posición no se controló.`,
            });
        }
        return hallazgos;
    });
}
