import { rangoDelTrack, revisarTrack } from './validacion-track';

// 43° 00' S, 61° 00' O; de 10:00 a 12:00 hora argentina
const lance = (cambios: object = {}) => ({
    id: 'l1',
    nroLance: 1,
    fecha: '2026-11-10',
    horaIni: 600,
    fechaFin: null,
    horaFin: 720,
    gradosLatIni: 43,
    minutosLatIniX100: 0,
    gradosLonIni: 61,
    minutosLonIniX100: 0,
    gradosLatFin: 43,
    minutosLatFinX100: 0,
    gradosLonFin: 61,
    minutosLonFinX100: 0,
    ...cambios,
});
const punto = (hora: string, lat = -43, lon = -61) => ({ timestamp: new Date(`2026-11-10T${hora}:00-03:00`), lat, lon });
const codigos = (l: object, puntos: ReturnType<typeof punto>[]) => revisarTrack([l], puntos, 'm').map((h) => h.codigo);

describe('posiciones contra el recorrido', () => {
    it('acepta las posiciones que el buque pudo alcanzar', () => {
        expect(codigos(lance(), [punto('10:00'), punto('12:00')])).toEqual([]);
        // A 30 millas y 2 horas: a 11 nudos se llega
        expect(codigos(lance({ horaFin: null }), [punto('08:00', -43.5)])).toEqual([]);
    });

    it('advierte un grado mal anotado', () => {
        const hallazgos = revisarTrack([lance({ gradosLatIni: 44 })], [punto('10:00'), punto('12:00')], 'm');
        expect(hallazgos).toEqual([expect.objectContaining({ codigo: 'CM-TRK-001', campo: 'posicionInicial', lanceId: 'l1' })]);
    });

    it('avisa cuando no puede controlar', () => {
        expect(revisarTrack([lance()], [], 'm')).toEqual([expect.objectContaining({ codigo: 'CM-TRK-002', modulo: 'marea' })]);
        expect(codigos(lance({ horaFin: 1200 }), [punto('10:00')])).toEqual(['CM-TRK-002']);
    });

    it('pide puntos desde dos horas antes hasta dos después, con el fin al día siguiente si hace falta', () => {
        expect(rangoDelTrack([lance({ horaIni: 1380, horaFin: 60 })])).toEqual({
            desde: new Date('2026-11-10T21:00:00-03:00'),
            hasta: new Date('2026-11-11T03:00:00-03:00'),
        });
    });
});
