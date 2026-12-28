import { distanciaMillas, type Posicion } from '../domain/posicion';

export interface PuntoTrack {
  timestamp: string;
  lat: number;
  lon: number;
  speed: number;
  course: number;
}

export type CualExtremo = 'inicio' | 'finFilado' | 'iniVirado' | 'fin';

export interface Extremo {
  cual: CualExtremo;
  titulo: string;
  /** Instante declarado, en milisegundos. */
  momento: number;
  posicion: Posicion | null;
}

const DIA_MS = 24 * 3_600_000;

/** Los lances se anotan en hora argentina; el recorrido se guarda como instante. */
const instante = (fecha: string, minutos: number) => Date.parse(`${fecha.slice(0, 10)}T00:00:00-03:00`) + minutos * 60_000;

function posicion(o: any, sufijo: string): Posicion | null {
  const [gLat, mLat, gLon, mLon] = [
    o[`gradosLat${sufijo}`],
    o[`minutosLat${sufijo}X100`],
    o[`gradosLon${sufijo}`],
    o[`minutosLon${sufijo}X100`],
  ];
  if ([gLat, mLat, gLon, mLon].some((v) => v == null)) return null;
  return { latitud: { grados: gLat, minutosX100: mLat }, longitud: { grados: gLon, minutosX100: mLon } };
}

/** Momentos del lance con fecha y hora, en orden. En palangre suma el fin del filado y el inicio del virado. */
export function extremosDelLance(lance: any, palangre?: any): Extremo[] {
  if (!lance?.fecha) return [];
  const lista: Extremo[] = [];
  const agregar = (cual: CualExtremo, titulo: string, momento: number, pos: Posicion | null) =>
    lista.push({ cual, titulo, momento, posicion: pos });

  const inicio = lance.horaIni == null ? null : instante(lance.fecha, lance.horaIni);
  if (inicio !== null) agregar('inicio', palangre ? 'Inicio del filado' : 'Inicio del lance', inicio, posicion(lance, 'Ini'));
  if (palangre?.fechaFinFilado && palangre.horaFinFilado != null) {
    agregar('finFilado', 'Fin del filado', instante(palangre.fechaFinFilado, palangre.horaFinFilado), posicion(palangre, 'FinFilado'));
  }
  if (palangre?.fechaVirado && palangre.horaIniVirado != null) {
    agregar('iniVirado', 'Inicio del virado', instante(palangre.fechaVirado, palangre.horaIniVirado), posicion(palangre, 'IniVirado'));
  }
  if (lance.horaFin != null) {
    let fin = instante(lance.fechaFin ?? lance.fecha, lance.horaFin);
    // Sin fecha de fin, una hora menor que la de inicio es del día siguiente
    if (!lance.fechaFin && inicio !== null && fin < inicio) fin += DIA_MS;
    agregar('fin', palangre ? 'Fin del virado' : 'Fin del lance', fin, posicion(lance, 'Fin'));
  }
  return lista;
}

export function rangoDelLance(extremos: Extremo[], horas: number): { desde: string; hasta: string } | null {
  if (!extremos.length) return null;
  const momentos = extremos.map((e) => e.momento);
  return {
    desde: new Date(Math.min(...momentos) - horas * 3_600_000).toISOString(),
    hasta: new Date(Math.max(...momentos) + horas * 3_600_000).toISOString(),
  };
}

export function puntoMasCercano(puntos: PuntoTrack[], momento: number): PuntoTrack | null {
  let mejor: PuntoTrack | null = null;
  let diferencia = Infinity;
  for (const p of puntos) {
    const d = Math.abs(Date.parse(p.timestamp) - momento);
    if (d < diferencia) [mejor, diferencia] = [p, d];
  }
  return mejor;
}

/** Diferencia entre lo declarado y el punto del recorrido, en minutos y millas. */
export function diferenciaConElTrack(extremo: Extremo, punto: PuntoTrack) {
  const real: Posicion = {
    latitud: { grados: 0, minutosX100: -punto.lat * 6000 },
    longitud: { grados: 0, minutosX100: -punto.lon * 6000 },
  };
  return {
    minutos: Math.round((Date.parse(punto.timestamp) - extremo.momento) / 60_000),
    millas: extremo.posicion ? distanciaMillas(extremo.posicion, real) : null,
  };
}
