import { describe, expect, it } from 'vitest'
import { ARTE_TANGONES, validarNumeroRedes, validarRed, validarRedDelLance } from '../src'

const red = (extra = {}) => ({
  nombre: 'Pedrera', arteId: '1', sobrecopo: false, mallaSobrecopoMm: null, distanciaAlasX10: 200, distanciaPortonesX10: 800, ...extra
})
const ctx = { otrosNombres: ['Uruguaya'], artesMarea: ['1', '2'] }
const codigos = (r: ReturnType<typeof red>, c = ctx) => validarRed(r, c).map((h) => `${h.codigo} ${h.nivel}`)

describe('redes de la marea', () => {
  it('una red completa no tiene hallazgos', () => {
    expect(codigos(red())).toEqual([])
  })

  it('pide nombre único en la marea, sin importar mayúsculas ni tildes', () => {
    expect(codigos(red({ nombre: '  ' }))).toEqual(['BR-RED-001 error'])
    expect(codigos(red({ nombre: ' urugúaya ' }))).toEqual(['BR-RED-002 error'])
  })

  it('el arte es una de las de la marea', () => {
    expect(codigos(red({ arteId: null }))).toEqual(['BR-RED-003 error'])
    expect(codigos(red({ arteId: '3' }))).toEqual(['BR-RED-003 error'])
  })

  it('la malla de sobrecopo va solo con sobrecopo', () => {
    expect(codigos(red({ mallaSobrecopoMm: 100 }))).toEqual(['BR-RED-004 error'])
    expect(codigos(red({ sobrecopo: true, mallaSobrecopoMm: 100 }))).toEqual([])
  })

  it('BR-RED-007 a 009: medidas positivas, calcetín y dispositivo solo si los tiene, tipo de red de la lista', () => {
    expect(codigos(red({ mallasAlas: 0 }))).toEqual(['BR-RED-007 error'])
    expect(codigos(red({ hiloCopoX10: 35, mallasCopo: 120, largoTotalX10: 600 }))).toEqual([])
    expect(codigos(red({ mallaCalcetinMm: 40 }))).toEqual(['BR-RED-008 error'])
    expect(codigos(red({ calcetin: true, mallaCalcetinMm: 40 }))).toEqual([])
    expect(codigos(red({ nombreDispositivo: 'Grilla' }))).toEqual(['BR-RED-008 error'])
    expect(codigos(red({ selectividad: true, nombreDispositivo: 'Grilla' }))).toEqual([])
    expect(codigos(red({ tipoRed: 'volador' }))).toEqual(['BR-RED-009 error'])
    expect(codigos(red({ tipoRed: 'fondo' }))).toEqual([])
  })

  it('advierte si los portones no están más abiertos que las alas', () => {
    expect(codigos(red({ distanciaPortonesX10: 150 }))).toEqual(['BR-RED-005 advertencia'])
  })

  it('la red del lance es de la marea y de su arte', () => {
    const redes = [{ id: '7', arteId: '1', nombre: 'Pedrera' }]
    expect(validarRedDelLance({ arteId: '1', redId: null }, redes)).toEqual([])
    expect(validarRedDelLance({ arteId: '1', redId: '7' }, redes)).toEqual([])
    expect(validarRedDelLance({ arteId: '2', redId: '7' }, redes)[0]?.mensaje).toMatch(/otro arte/)
    expect(validarRedDelLance({ arteId: '1', redId: '8' }, redes)[0]?.codigo).toBe('BR-ARR-005')
  })

  it('el número de redes va solo con tangones, y es 1 o 2', () => {
    expect(validarNumeroRedes('1', null)).toEqual([])
    expect(validarNumeroRedes('1', 2)[0]?.mensaje).toMatch(/solo en el arrastre con tangones/)
    expect(validarNumeroRedes(ARTE_TANGONES, null)[0]?.mensaje).toMatch(/1 o 2 redes/)
    expect(validarNumeroRedes(ARTE_TANGONES, 2)).toEqual([])
    expect(validarNumeroRedes(ARTE_TANGONES, 3)).toHaveLength(1)
  })
})
