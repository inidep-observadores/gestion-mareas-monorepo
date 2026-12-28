import { describe, expect, it } from 'vitest'
import { juvenilesDe, TALLA_JUVENIL_CM } from '../src'

const f = (tallaX10: number, machos = 0, hembras = 0, indeterminados = 0) => ({ tallaX10, machos, hembras, indeterminados })

describe('juveniles de una muestra', () => {
  it('cuenta los ejemplares menores que la talla de la especie (la del límite ya es adulto)', () => {
    expect(juvenilesDe([f(340, 2, 1), f(345, 0, 0, 1), f(350, 4), f(400, 2)], 'cm', '7210040101'))
      .toEqual({ limiteCm: 35, cantidad: 4, porcentaje: 40 })
  })
  it('convierte las tallas en milímetros', () => {
    expect(juvenilesDe([f(3490, 1), f(3500, 1)], 'mm', '7210040101')?.cantidad).toBe(1)
  })
  it('no informa sin la especie en la tabla, con otro largo medido o sin ejemplares', () => {
    expect(juvenilesDe([f(100, 1)], 'cm', '5702150101')).toBeNull()
    expect(juvenilesDe([f(100, 1)], 'cm', null)).toBeNull()
    expect(juvenilesDe([f(100, 1)], 'cm', '7210040101', 1)).toBeNull()
    expect(juvenilesDe([], 'cm', '7210040101')).toBeNull()
  })
  it('cuenta como juveniles las centollas menores de 70 mm', () => {
    expect(juvenilesDe([f(690, 1), f(700, 1)], 'mm', '5139440101')).toMatchObject({ limiteCm: 7, cantidad: 1 })
  })
  it('usa 56 cm para el gatuzo', () => expect(TALLA_JUVENIL_CM['7106020201']).toBe(56))
})
