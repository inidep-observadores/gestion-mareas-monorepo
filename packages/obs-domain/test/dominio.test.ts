import { describe, expect, it } from 'vitest'
import {
  corregirGrado, distanciaMillas, formatearEscalado, formatearHora, leerEscalado, leerHora, redondearAlPar, rumbo, type Posicion
} from '../src'

const pos = (latG: number, latM: number, lonG: number, lonM: number): Posicion => ({
  latitud: { grados: latG, minutosX100: Math.round(latM * 100) },
  longitud: { grados: lonG, minutosX100: Math.round(lonM * 100) }
})

describe('números y horas', () => {
  it('redondea al par', () => {
    expect([62.5, 63.5, 62.4, 62.6].map(redondearAlPar)).toEqual([62, 64, 62, 63])
  })
  it('BR-GEN-006: valida la hora', () => {
    expect(leerHora('07:05')).toBe(425)
    expect(leerHora('24:00')).toBeNull()
    expect(leerHora('12:60')).toBeNull()
    expect(formatearHora(425)).toBe('07:05')
  })
})

describe('decimales escalados', () => {
  it('lee con punto o coma y rechaza decimales de más', () => {
    expect(leerEscalado('59,65', 2)).toBe(5965)
    expect(leerEscalado('59.6', 2)).toBe(5960)
    expect(leerEscalado('', 2)).toBeNull()
    expect(leerEscalado('1,234', 2)).toBeNaN()
    expect(formatearEscalado(5965, 2)).toBe('59.65')
  })
})

describe('posición', () => {
  it('un minuto de latitud es aproximadamente una milla', () => {
    expect(distanciaMillas(pos(41, 0, 58, 0), pos(41, 1, 58, 0))).toBe(1)
  })
  it('rumbo hacia los cuatro puntos cardinales', () => {
    const o = pos(41, 30, 58, 30)
    expect(rumbo(o, pos(41, 29, 58, 30))).toBe(360)
    expect(rumbo(o, pos(41, 31, 58, 30))).toBe(180)
    expect(rumbo(o, pos(41, 30, 58, 29))).toBe(90)
    expect(rumbo(o, pos(41, 30, 58, 31))).toBe(270)
  })
  it.each(['latitud', 'longitud'] as const)('BR-POS-002 en %s: cruce de grado, sin repetir', (eje) => {
    const base = {
      eje, latitudZona: { grados: 41, minutosX100: 0 }, minutos: 15,
      referencia: { grados: 58, minutosX100: 5965 }
    }
    const grado = corregirGrado({ ...base, nueva: { grados: 58, minutosX100: 115 } })
    expect(grado).toBe(59)
    expect(corregirGrado({ ...base, nueva: { grados: grado, minutosX100: 115 } })).toBe(59)
  })
})
