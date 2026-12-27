import { describe, expect, it } from 'vitest'
import {
  BRAZA_M, CABLE_M, ESCALA_BEAUFORT, aGradosMinutosSegundos, beaufortKmh, convertirTodas, coordenadaEnRango, desdeDecimal, desdeGradosMinutos,
  cubicajeX100DeVolumen, desdeGradosMinutosSegundos, formasDeCoordenada, toneladasX10DePozo, validarFactorCaptura, fuerzaBeaufort, leerNumero, textoDeCoordenada, tonoBeaufort
} from '../src'

describe('conversiones lineales', () => {
  it('profundidad: braza = 1,8288 m', () => {
    expect(convertirTodas('profundidad', 'm', 100).braza).toBeCloseTo(54.6807, 3)
    expect(convertirTodas('profundidad', 'braza', 10).m).toBeCloseTo(18.288, 9)
    expect(BRAZA_M).toBe(1.8288)
  })

  it('distancia larga: 1 Mn = 1,852 km', () => {
    expect(convertirTodas('distanciaLarga', 'mn', 1).km).toBeCloseTo(1.852, 9)
    expect(convertirTodas('distanciaLarga', 'km', 10).mn).toBeCloseTo(5.39957, 4)
  })

  it('distancia corta: 1 cable = 0,1 Mn = 185,2 m', () => {
    expect(CABLE_M).toBe(185.2)
    expect(convertirTodas('distanciaCorta', 'cable', 1).m).toBeCloseTo(185.2, 9)
    expect(convertirTodas('distanciaCorta', 'm', 1852).cable).toBeCloseTo(10, 9)
  })

  it('velocidad: nudos, km/h y m/s', () => {
    const r = convertirTodas('velocidad', 'nudo', 10)
    expect(r.kmh).toBeCloseTo(18.52, 9)
    expect(r.ms).toBeCloseTo(5.14444, 4)
    expect(convertirTodas('velocidad', 'kmh', 36).ms).toBeCloseTo(10, 9)
  })

  it('presión: 1013,25 hPa = 760 mmHg', () => {
    expect(convertirTodas('presion', 'hpa', 1013.25).mmhg).toBeCloseTo(760, 3)
    expect(convertirTodas('presion', 'mmhg', 760).hpa).toBeCloseTo(1013.25, 3)
  })

  it('ida y vuelta no pierde precisión; una unidad desconocida lanza', () => {
    for (const [g, a, b] of [['profundidad', 'm', 'braza'], ['velocidad', 'nudo', 'ms'], ['presion', 'hpa', 'mmhg'], ['distanciaCorta', 'm', 'cable']] as const)
      expect(convertirTodas(g, b, convertirTodas(g, a, 123.456)[b]!)[a]).toBeCloseTo(123.456, 9)
    expect(() => convertirTodas('profundidad', 'pies', 1)).toThrow()
  })
})

describe('números escritos a mano', () => {
  it('acepta coma o punto, espacios y signo', () => {
    expect(leerNumero('12,5')).toBe(12.5)
    expect(leerNumero(' 12.5 ')).toBe(12.5)
    expect(leerNumero('-0,25')).toBe(-0.25)
    expect(leerNumero('.5')).toBe(0.5)
    expect(leerNumero('1 000,5')).toBe(1000.5)
  })
  it('rechaza lo que no es un número', () => {
    for (const malo of ['', ' ', 'abc', '1,2,3', '1.2.3', '--1', '1e5', '12a', ',']) expect(leerNumero(malo), malo).toBeNull()
  })
})

describe('coordenadas', () => {
  it('grados decimales → grados, minutos y segundos, con acarreo', () => {
    expect(aGradosMinutosSegundos(-38.0055)).toEqual({ grados: 38, minutos: 0, segundos: 19.8, negativo: true })
    expect(aGradosMinutosSegundos(37 + 59 / 60 + 59.999 / 3600)).toMatchObject({ grados: 38, minutos: 0, segundos: 0 })
    expect(aGradosMinutosSegundos(10.999999)).toMatchObject({ grados: 11, minutos: 0, segundos: 0 })
  })

  it('las tres formas son equivalentes (ida y vuelta)', () => {
    for (const v of [-38.0055, 57.5426, 0, -0.5, 179.999, -89.9999]) {
      const f = formasDeCoordenada(v)
      expect(desdeDecimal(f.decimal, f.negativo)).toBeCloseTo(v, 9)
      expect(desdeGradosMinutos(f.gm.grados, f.gm.minutos, f.negativo)).toBeCloseTo(v, 6)
      expect(desdeGradosMinutosSegundos(f.gms.grados, f.gms.minutos, f.gms.segundos, f.negativo)).toBeCloseTo(v, 4)
    }
  })

  it('formas de una coordenada conocida', () => {
    const f = formasDeCoordenada(-57.5426)
    expect([f.negativo, f.gm.grados, f.gms.grados, f.gms.minutos]).toEqual([true, 57, 57, 32])
    expect(f.gm.minutos).toBeCloseTo(32.556, 6)
    expect(f.gms.segundos).toBeCloseTo(33.36, 3)
  })

  it('rangos: latitud ±90°, longitud ±180°', () => {
    expect(coordenadaEnRango('lat', 90)).toBe(true)
    expect(coordenadaEnRango('lat', -90.0001)).toBe(false)
    expect(coordenadaEnRango('lon', -180)).toBe(true)
    expect(coordenadaEnRango('lon', 180.5)).toBe(false)
  })

  it('el texto sale como en el GPS', () => {
    expect(textoDeCoordenada(-38.0055, 'lat')).toBe('38° 00,330′ S')
    expect(textoDeCoordenada(-57.5426, 'lon')).toBe('057° 32,556′ O')
    expect(textoDeCoordenada(8.5, 'lat')).toBe('08° 30,000′ N')
    expect(textoDeCoordenada(10.25, 'lon')).toBe('010° 15,000′ E')
  })
})

describe('escala de Beaufort', () => {
  it('tiene las 13 fuerzas, en orden y sin huecos entre rangos', () => {
    expect(ESCALA_BEAUFORT).toHaveLength(13)
    ESCALA_BEAUFORT.forEach((n, i) => expect(n.fuerza).toBe(i))
    for (let i = 1; i < ESCALA_BEAUFORT.length; i++) expect(ESCALA_BEAUFORT[i]!.minNudos).toBe((ESCALA_BEAUFORT[i - 1]!.maxNudos ?? 0) + 1)
    expect(ESCALA_BEAUFORT[12]!.maxNudos).toBeNull()
    for (let i = 1; i < ESCALA_BEAUFORT.length; i++) expect(ESCALA_BEAUFORT[i]!.olaM).toBeGreaterThanOrEqual(ESCALA_BEAUFORT[i - 1]!.olaM)
  })

  it('la fuerza de una velocidad cae dentro del rango de su nivel', () => {
    for (const n of ESCALA_BEAUFORT) {
      expect(fuerzaBeaufort(n.minNudos)).toBe(n.fuerza)
      if (n.maxNudos != null) expect(fuerzaBeaufort(n.maxNudos)).toBe(n.fuerza)
    }
    expect([fuerzaBeaufort(0.4), fuerzaBeaufort(10), fuerzaBeaufort(11), fuerzaBeaufort(200), fuerzaBeaufort(-5), fuerzaBeaufort(NaN)]).toEqual([0, 3, 4, 12, 0, 0])
  })

  it('km/h a partir de los nudos y colores de verde a rojo', () => {
    expect(beaufortKmh(ESCALA_BEAUFORT[3]!)).toEqual({ min: 13, max: 19 })
    expect(beaufortKmh(ESCALA_BEAUFORT[12]!)).toEqual({ min: 119, max: null })
    expect(ESCALA_BEAUFORT.map((n) => tonoBeaufort(n.fuerza))).toEqual(['go', 'go', 'go', 'go', 'caution', 'caution', 'orange', 'orange', 'stop', 'stop', 'stop', 'stop', 'stop'])
  })
})

describe('cubicador de pozos (BR-CUB)', () => {
  it('toneladas de un pozo: cubicaje × factor', () => {
    expect(toneladasX10DePozo(9000, 80_000)).toBe(720)
    expect(toneladasX10DePozo(null, 80_000)).toBeNull()
    expect(toneladasX10DePozo(9000, null)).toBeNull()
    expect(cubicajeX100DeVolumen(89.996)).toBe(9000)
  })
  it('el factor de captura es mayor que 0 y avisa si es exagerado', () => {
    expect(validarFactorCaptura(80_000)).toEqual([])
    expect(validarFactorCaptura(0)[0]?.nivel).toBe('error')
    expect(validarFactorCaptura(200_000)[0]?.nivel).toBe('advertencia')
  })
})
