import { describe, expect, it } from 'vitest'
import {
  ejemplaresUnidos, fraccionJuveniles, modas, posicionSeisDigitos, rango, tallaEn, textoModas, unirFrecuencias
} from '../src'

const f = (tallaX10: number, machos: number, hembras = 0, indeterminados = 0) => ({ tallaX10, machos, hembras, indeterminados })

describe('Parte Diario: cálculos', () => {
  it('la posición va en seis dígitos: grados, minutos y centésimas', () => {
    expect(posicionSeisDigitos(45, 3050)).toBe(453050)
    expect(posicionSeisDigitos(5, 705)).toBe(50705)
    expect(posicionSeisDigitos(null, 100)).toBeNull()
  })

  it('pasa las tallas de una unidad a otra', () => {
    expect(tallaEn(125, 'cm', 'cm')).toBe(12.5)
    expect(tallaEn(125, 'cm', 'mm')).toBe(125)
    expect(tallaEn(250, 'mm', 'mm')).toBe(25)
    expect(tallaEn(250, 'mm', 'cm')).toBe(2.5)
  })

  it('une muestras de distinta unidad y saca modas y rango', () => {
    const unidas = unirFrecuencias(
      [
        { unidadTalla: 'mm', frecuencias: [f(250, 3, 1), f(260, 5, 2)] },
        { unidadTalla: 'cm', frecuencias: [f(26, 2, 6)] }
      ],
      'mm'
    )
    expect(unidas.map((t) => [t.talla, t.machos, t.hembras])).toEqual([[25, 3, 1], [26, 7, 8]])
    expect(modas(unidas, 'machos')).toEqual([26])
    expect(modas(unidas, 'hembras')).toEqual([26])
    expect(rango(unidas)).toEqual({ minima: 25, maxima: 26 })
    expect(ejemplaresUnidos(unidas)).toBe(19)
  })

  it('con empate hay más de una moda y el parte las separa con una barra', () => {
    const t = unirFrecuencias([{ unidadTalla: 'cm', frecuencias: [f(300, 4), f(450, 4), f(500, 1)] }], 'cm')
    expect(textoModas(modas(t, 'machos'))).toBe('30/45')
    expect(textoModas(modas([], 'machos'))).toBeNull()
  })

  it('los juveniles de merluza son los menores de 35 cm', () => {
    const t = unirFrecuencias([{ unidadTalla: 'cm', frecuencias: [f(300, 2, 1), f(340, 1), f(350, 4), f(500, 2)] }], 'cm')
    expect(fraccionJuveniles(t)).toBeCloseTo(4 / 10)
    expect(fraccionJuveniles([])).toBeNull()
  })
})
