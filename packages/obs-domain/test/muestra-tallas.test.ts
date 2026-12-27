import { describe, expect, it } from 'vitest'
import {
  CODIGO_LANGOSTINO, ESTADIO_MAXIMO, estadioMaximo, leerEstadios, pesoEstimadoG, resumenEstadios, resumenTallas, textoEstadios, validarMuestra
} from '../src/muestra'

describe('carga de tallas', () => {
  it('resume ejemplares y rango, sin contar tallas vacías', () => {
    const r = resumenTallas([
      { tallaX10: 200, machos: 0, hembras: 0, indeterminados: 0 },
      { tallaX10: 210, machos: 2, hembras: 1, indeterminados: 0, langostinoMachosMaduros: 1 },
      { tallaX10: 230, machos: 0, hembras: 3, indeterminados: 1 }
    ])
    expect(r).toEqual({ machos: 2, hembras: 4, indeterminados: 1, ejemplares: 7, minimaX10: 210, maximaX10: 230 })
    expect(resumenTallas([]).minimaX10).toBeNull()
  })
  it('estima el peso con la relación de cada sexo', () => {
    const rel = [{ sexo: 0, paramA: '0.01', paramB: '3', tipoMedida: 'LT' }]
    // 2 × 0,01 × 20³ = 160 g
    expect(pesoEstimadoG([{ tallaX10: 200, machos: 1, hembras: 0, indeterminados: 1 }], rel)).toBe(160)
  })
})

describe('muestra con estadío', () => {
  it('lee la sucesión de estadíos de una celda, un dígito por ejemplar', () => {
    const r = leerEstadios('11232', 5)
    expect(r.ejemplares).toBe(5)
    expect([...r.conteos].toSorted()).toEqual([[1, 2], [2, 2], [3, 1]])
    expect(r.invalidos).toEqual([])
    expect(leerEstadios(' 1 6x', 5).invalidos).toEqual(['6', 'x'])
    expect(leerEstadios('', 5).ejemplares).toBe(0)
  })
  it('vuelve a escribir los conteos de menor a mayor', () => {
    expect(textoEstadios([{ estadio: 3, cantidad: 1 }, { estadio: 1, cantidad: 2 }, { estadio: 2, cantidad: 2 }])).toBe('11223')
  })
  it('la escala es de 1 a 5 salvo que la especie tenga otra', () => {
    expect(estadioMaximo('1234')).toBe(ESTADIO_MAXIMO)
    expect(ESTADIO_MAXIMO).toBe(5)
  })
  it('resume los ejemplares por estadío y sexo', () => {
    const r = resumenEstadios([
      { tallaX10: 300, sexo: 1, estadio: 1, cantidad: 2 },
      { tallaX10: 310, sexo: 1, estadio: 1, cantidad: 1 },
      { tallaX10: 300, sexo: 2, estadio: 4, cantidad: 3 }
    ], 5)
    expect(r[0]).toEqual({ estadio: 1, machos: 3, hembras: 0 })
    expect(r[3]).toEqual({ estadio: 4, machos: 0, hembras: 3 })
    expect(r).toHaveLength(5)
  })
  it('valida la escala y que machos y hembras coincidan con sus estadíos (BR-MUE-010/011)', () => {
    const m = { especieId: '1', pesoMuestraG: 1000, intervaloX10: 10, discriminaSexo: true, conEstadio: true }
    const frecuencias = [{ tallaX10: 300, machos: 2, hembras: 1, indeterminados: 0 }]
    const bien = [
      { tallaX10: 300, sexo: 1 as const, estadio: 1, cantidad: 2 },
      { tallaX10: 300, sexo: 2 as const, estadio: 3, cantidad: 1 }
    ]
    expect(validarMuestra(m, frecuencias, {}, bien)).toEqual([])
    const codigos = (e: Parameters<typeof validarMuestra>[3]) => validarMuestra(m, frecuencias, {}, e).map((h) => h.codigo)
    expect(codigos([{ ...bien[0]!, estadio: 6 }, bien[1]!])).toContain('BR-MUE-010')
    expect(codigos([{ ...bien[0]!, cantidad: 1 }, bien[1]!])).toContain('BR-MUE-011')
    expect(validarMuestra({ ...m, conEstadio: false }, frecuencias, {}, bien).map((h) => h.codigo)).toContain('BR-MUE-010')
    expect(validarMuestra({ ...m, discriminaSexo: false }, frecuencias, {}, bien).map((h) => h.codigo)).toContain('BR-MUE-010')
  })
})

describe('pie de la planilla de langostino (BR-MUE-014)', () => {
  const tallas = [{ tallaX10: 300, machos: 2, hembras: 1, indeterminados: 0 }]
  const base = { especieId: '1', intervaloX10: 10, pesoMuestraG: 13_070 }
  const conPesos = { pesoMachosG: 2200, pesoHembrasG: 10_870 }
  it('el langostino admite pesos por sexo y descartados', () => {
    const h = validarMuestra({ ...base, ...conPesos, pesoDescartadoG: 170, ejemplaresDescartados: 5 }, tallas, { codigoEspecie: CODIGO_LANGOSTINO })
    expect(h.filter((x) => x.codigo === 'BR-MUE-014')).toEqual([])
  })
  it('otra especie no los admite', () => {
    const h = validarMuestra({ ...base, ejemplaresDescartados: 5 }, tallas, { codigoEspecie: '7210040101' })
    expect(h.find((x) => x.codigo === 'BR-MUE-014')?.nivel).toBe('error')
  })
  it('el peso de la muestra es el de machos más hembras, sin los descartados', () => {
    const mal = validarMuestra({ ...base, ...conPesos, pesoMuestraG: 13_240, pesoDescartadoG: 170 }, tallas, { codigoEspecie: CODIGO_LANGOSTINO })
    expect(mal.find((x) => x.codigo === 'BR-MUE-014')?.nivel).toBe('error')
    const sinPeso = validarMuestra({ ...base, ...conPesos, pesoMuestraG: null }, tallas, { codigoEspecie: CODIGO_LANGOSTINO })
    expect(sinPeso.find((x) => x.codigo === 'BR-MUE-014')?.nivel).toBe('error')
  })
  it('con solo uno de los dos pesos, la muestra pesa ese', () => {
    const h = validarMuestra({ ...base, pesoMachosG: 13_070, pesoMuestraG: 13_070 }, tallas, { codigoEspecie: CODIGO_LANGOSTINO })
    expect(h.filter((x) => x.codigo === 'BR-MUE-014')).toEqual([])
  })
})
