import { describe, expect, it } from 'vitest';
import { diferenciaConElTrack, extremosDelLance, puntoMasCercano, rangoDelLance } from './track';

const lance = {
  fecha: '2026-11-10T00:00:00.000Z',
  horaIni: 1380,
  horaFin: 60,
  fechaFin: null,
  gradosLatIni: 43,
  minutosLatIniX100: 0,
  gradosLonIni: 61,
  minutosLonIniX100: 0,
};
const punto = (timestamp: string, lat = -43) => ({ timestamp, lat, lon: -61, speed: 4, course: 90 });

describe('recorrido del lance', () => {
  it('ubica los extremos en hora argentina y cruza la medianoche', () => {
    const extremos = extremosDelLance(lance);
    expect(extremos.map((e) => new Date(e.momento).toISOString())).toEqual(['2026-11-11T02:00:00.000Z', '2026-11-11T04:00:00.000Z']);
    expect(rangoDelLance(extremos, 3)).toEqual({ desde: '2026-11-10T23:00:00.000Z', hasta: '2026-11-11T07:00:00.000Z' });
  });

  it('en palangre suma el fin del filado y el inicio del virado', () => {
    const palangre = { fechaFinFilado: '2026-11-11', horaFinFilado: 0, fechaVirado: '2026-11-11', horaIniVirado: 30 };
    expect(extremosDelLance(lance, palangre).map((e) => e.cual)).toEqual(['inicio', 'finFilado', 'iniVirado', 'fin']);
  });

  it('elige el punto más cercano en el tiempo y mide la diferencia', () => {
    const [inicio] = extremosDelLance(lance);
    const elegido = puntoMasCercano([punto('2026-11-11T00:00:00Z'), punto('2026-11-11T02:05:00Z', -44)], inicio.momento)!;
    const d = diferenciaConElTrack(inicio, elegido);
    expect(d.minutos).toBe(5);
    expect(d.millas).toBeGreaterThan(59);
    expect(puntoMasCercano([], inicio.momento)).toBeNull();
  });
});
