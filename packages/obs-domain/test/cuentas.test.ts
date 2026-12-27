import { describe, expect, it } from 'vitest'
import { esCuenta, formatearCuenta, resolverCuenta } from '../src/cuentas'

describe('cuentas en campos numéricos (BR-GEN-010)', () => {
  it.each([
    ['800+250+120', 1170],
    ['3,5*60', 210],
    ['3.5x60', 210],
    ['2×3÷4', 1.5],
    ['(1200-80)/2', 560],
    ['10-2-3', 5],
    ['2+3*4', 14],
    ['-5+8', 3],
    ['=12/4', 3],
    [' 1 000 ', 1000],
    ['-(2+3)', -5],
    [',5+1', 1.5]
  ])('%s = %d', (cuenta, esperado) => {
    expect(resolverCuenta(cuenta)).toBeCloseTo(esperado, 9)
  })

  it.each(['', '5/0', '2+', '(3+4', '3+4)', '2**3', 'abc', '1,2,3', '='])('«%s» no se resuelve', (cuenta) => {
    expect(resolverCuenta(cuenta)).toBeNull()
  })

  it('distingue una cuenta de un número suelto', () => {
    expect(esCuenta('800')).toBe(false)
    expect(esCuenta('-12,5')).toBe(false)
    expect(esCuenta('3,5')).toBe(false)
    expect(esCuenta('800+20')).toBe(true)
    expect(esCuenta('10-2')).toBe(true)
    expect(esCuenta('=800')).toBe(true)
    expect(esCuenta('2x3')).toBe(true)
  })

  it('escribe el resultado con coma y sin ruido de redondeo', () => {
    expect(formatearCuenta(resolverCuenta('0,1+0,2')!)).toBe('0,3')
    expect(formatearCuenta(1170)).toBe('1170')
    expect(formatearCuenta(10 / 3)).toBe('3,333333')
    expect(formatearCuenta(-0)).toBe('0')
  })
})
