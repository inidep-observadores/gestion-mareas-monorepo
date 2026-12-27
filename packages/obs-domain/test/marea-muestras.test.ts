import { describe, expect, it } from 'vitest'
import {
  balanceDiario, categoriasDeProducto, CODIGO_LANGOSTINO, pesoDeCajasG, validarRegistroLangostino, pesoEstimadoG, produccionDuplicada, proponerFactorX100, validarCierre,
  controlProporcion, pesoIndividualG, rangoMuestraMm, validarProporcion, validarEjemplar, validarEtapas, validarFechaEnEtapa, validarMarea, validarMareaProducto,
  frecuenciasDeEjemplares, validarFichaBuque, seccionesCompletas, SECCIONES_INFORME, valoracionFinal, validarEquipo, validarPozo, validarCajon, validarCargaPorEjemplares, validarMuestra, validarRegistroProduccion, validarSubmuestra, type DatosMarea, cajonesQueEquivalen, pesoPromedioCajonG } from '../src'

const codigos = (h: { codigo: string }[]) => h.map((x) => x.codigo)
const marea: DatosMarea = { anioInidep: 2026, numeroInidep: 7, buqueId: '1', tipoArte: 'arrastre', tipoBuque: 'congelador', observador: 'Ana Pérez', fechaInicio: '2026-03-01', fechaFin: '2026-04-30' }

describe('marea y etapas', () => {
  it('una marea correcta, con artes de su tipo', () => {
    expect(validarMarea(marea, { artes: [{ id: '1', tipo: 'arrastre' }, { id: '2', tipo: 'arrastre' }], artesUsadas: ['1'] })).toEqual([])
  })

  it('BR-MAR-001 a 004', () => {
    const h = codigos(validarMarea({ ...marea, anioInidep: 1999, buqueId: null, fechaFin: '2026-02-01' }))
    expect(h).toEqual(['BR-MAR-001', 'BR-MAR-003', 'BR-MAR-004'])
    expect(codigos(validarMarea(marea, { otrasMareas: [{ anioInidep: 2026, numeroInidep: 7 }] }))).toEqual(['BR-MAR-002'])
  })

  it('BR-MAR-009 y 010: un solo tipo de arte, que no cambia con lances', () => {
    expect(codigos(validarMarea(marea, { artes: [{ id: '1', tipo: 'arrastre' }, { id: '4', tipo: 'palangre' }] }))).toEqual(['BR-MAR-010'])
    expect(codigos(validarMarea(marea, { artes: [] }))).toEqual(['BR-MAR-009'])
    expect(codigos(validarMarea(marea, { artes: [{ id: '1', tipo: 'arrastre' }], artesUsadas: ['2'] }))).toEqual(['BR-MAR-009'])
    expect(codigos(validarMarea(marea, { tieneLances: true, tipoArteGuardado: 'palangre' }))).toEqual(['BR-MAR-010'])
    expect(codigos(validarMarea({ ...marea, tipoArte: 'cerco' }))).toEqual(['BR-MAR-010'])
  })

  it('BR-MAR-012 y 013: tipo de buque y peso del cajón del fresquero', () => {
    expect(codigos(validarMarea({ ...marea, tipoBuque: '' }))).toEqual(['BR-MAR-012'])
    expect(validarMarea({ ...marea, tipoBuque: 'fresquero' })).toEqual([])
    expect(codigos(validarMarea({ ...marea, tipoBuque: 'fresquero', pesoCajonG: 200_000 }))).toEqual(['BR-MAR-013'])
    expect(validarMarea({ ...marea, tipoBuque: 'fresquero', pesoCajonG: 25_000 })).toEqual([])
    expect(validarMarea({ ...marea, tipoBuque: 'congelador' })).toEqual([])
  })

  it('BR-MAR-014: el observador es obligatorio', () => {
    expect(codigos(validarMarea({ ...marea, observador: '  ' }))).toEqual(['BR-MAR-014'])
    expect(codigos(validarMarea({ ...marea, observador: undefined }))).toEqual(['BR-MAR-014'])
  })

  it('BR-MAR-005 a 008: etapas', () => {
    const etapas = [
      { numero: 1, fechaZarpada: '2026-03-01', fechaArribo: '2026-03-20' },
      { numero: 2, fechaZarpada: '2026-03-25', fechaArribo: null }
    ]
    expect(validarEtapas(marea, etapas)).toEqual([])
    expect(codigos(validarCierre(etapas))).toEqual(['BR-MAR-007'])
    expect(codigos(validarEtapas(marea, [{ numero: 1, fechaZarpada: '2026-03-10', fechaArribo: '2026-03-05' }]))).toEqual(['BR-MAR-005'])
    expect(codigos(validarEtapas(marea, [etapas[0]!, { numero: 2, fechaZarpada: '2026-03-15', fechaArribo: '2026-05-10' }]))).toEqual([
      'BR-MAR-006',
      'BR-MAR-006'
    ])
    expect(validarFechaEnEtapa('2026-03-10', etapas[0]!)).toEqual([])
    expect(codigos(validarFechaEnEtapa('2026-03-21', etapas[0]!))).toEqual(['BR-MAR-008'])
  })
})

describe('muestras', () => {
  const merluza = [{ sexo: 0, paramA: '0.009', paramB: '2.92527', tipoMedida: 'LT' }, { sexo: 2, paramA: '0.00855', paramB: '2.94086', tipoMedida: 'LT' }]

  it('BR-MUE-008: peso por largo-peso, con la relación del sexo o la total', () => {
    const f = [{ tallaX10: 400, machos: 2, hembras: 1, indeterminados: 0 }]
    const esperado = 2 * 0.009 * 40 ** 2.92527 + 0.00855 * 40 ** 2.94086
    expect(pesoEstimadoG(f, merluza)).toBe(Math.round(esperado))
    expect(pesoEstimadoG([{ tallaX10: 4000, machos: 1, hembras: 0, indeterminados: 0 }], merluza, 'mm')).toBe(Math.round(0.009 * 40 ** 2.92527))
    expect(pesoEstimadoG(f, [])).toBeNull()
    // Langostino: largo de cefalotórax en mm
    const lc = [{ sexo: 1, paramA: '0.00185', paramB: '2.7850', tipoMedida: 'LC' }]
    expect(pesoEstimadoG([{ tallaX10: 400, machos: 1, hembras: 0, indeterminados: 0 }], lc, 'mm')).toBe(Math.round(0.00185 * 40 ** 2.785))
  })

  it('BR-MUE-001, 003 a 007 y 009', () => {
    const f = [
      { tallaX10: 300, machos: 3, hembras: 2, indeterminados: 0, langostinoMachosMaduros: 4, langostinoHembrasMaduras: 2, langostinoHembrasImpregnadas: 1 },
      { tallaX10: 300, machos: 1, hembras: 0, indeterminados: 0 }
    ]
    expect(codigos(validarMuestra({ especieId: '1', pesoMuestraG: 5000, intervaloX10: 10 }, f.slice(0, 1)))).toEqual([])
    const h = codigos(validarMuestra({ especieId: '1', pesoMuestraG: 5000, intervaloX10: 0 }, f, { codigoEspecie: CODIGO_LANGOSTINO, capturaEspecieG: 4000 }))
    expect(h).toEqual(['BR-MUE-004', 'BR-MUE-005', 'BR-MUE-006', 'BR-MUE-009', 'BR-MUE-009'])
    expect(codigos(validarMuestra({ especieId: null, pesoMuestraG: null, intervaloX10: 10 }, f.slice(1), { especieConCaptura: false }))).toEqual([
      'BR-MUE-001',
      'BR-MUE-007'
    ])
    expect(codigos(validarMuestra({ especieId: '1', pesoMuestraG: 1000, intervaloX10: 10 }, f.slice(1), { especieConCaptura: false }))).toEqual(['BR-MUE-003'])
  })
})

describe('submuestras', () => {
  it('BR-SUB-004 a 008, 010 y 011 por ejemplar', () => {
    const rango = rangoMuestraMm(200, 400, 10, 'cm')
    expect(rango).toEqual({ desde: 200, hasta: 410 })
    expect(rangoMuestraMm(250, 300, 10, 'mm')).toEqual({ desde: 25, hasta: 31 })
    const bien = { nroEjemplar: 1, sexo: 2, estadio: 3, largoTotalMm: 405, largoEstandarMm: 380, pesoTotalGX10: 1500, replecionGastrica: 2 }
    expect(validarEjemplar({ ...bien, contenido: [{ grupoCodigo: 'EUF', porcentajeX10: 600 }, { grupoCodigo: 'MZA' }] }, { rangoMm: rango })).toEqual([])
    // A bordo el peso no siempre se toma: el largo sin peso no se avisa
    expect(validarEjemplar({ nroEjemplar: 2, largoTotalMm: 300 })).toEqual([])
    expect(codigos(validarEjemplar({ nroEjemplar: 1, sexo: 4, estadio: 6, largoTotalMm: 420, largoEstandarMm: 430, replecionGastrica: 5 }, { rangoMm: rango }))).toEqual([
      'BR-SUB-004', 'BR-SUB-005', 'BR-SUB-007', 'BR-SUB-007', 'BR-SUB-010'
    ])
    expect(codigos(validarEjemplar({ nroEjemplar: 1, pesoTotalGX10: 100, replecionGastrica: 0, contenido: [{ grupoCodigo: 'EUF', porcentajeX10: 800 }, { grupoCodigo: 'EUF', porcentajeX10: 300 }] }))).toEqual([
      'BR-SUB-006', 'BR-SUB-011', 'BR-SUB-008', 'BR-SUB-008'
    ])
    expect(codigos(validarEjemplar({ nroEjemplar: 1, estadio: 6 }, { estadioMaximo: 7 }))).toEqual([])
  })

  it('BR-SUB-012: peso coherente con el largo por largo-peso', () => {
    // Merluza común, relaciones oficiales 2026
    const relaciones = [
      { sexo: 0, paramA: '0.009', paramB: '2.92527', tipoMedida: 'LT' },
      { sexo: 1, paramA: '0.01048', paramB: '2.87878', tipoMedida: 'LT' },
      { sexo: 2, paramA: '0.00855', paramB: '2.94086', tipoMedida: 'LT' }
    ]
    const macho = pesoIndividualG(315, 1, relaciones)!
    expect(macho).toBeGreaterThan(200)
    expect(macho).toBeLessThan(230)
    expect(pesoIndividualG(315, 3, relaciones)).not.toBe(macho) // indeterminado: la relación total
    expect(pesoIndividualG(315, 1, [])).toBeNull()
    const ej = (pesoTotalGX10: number) => ({ nroEjemplar: 1, sexo: 1, largoTotalMm: 315, pesoTotalGX10 })
    expect(validarEjemplar(ej(Math.round(macho * 12.5)), { relaciones })).toEqual([]) // +25 %
    expect(validarEjemplar(ej(Math.round(macho * 7.5)), { relaciones })).toEqual([]) // −25 %
    const lejos = validarEjemplar(ej(3200), { relaciones })
    expect(codigos(lejos)).toEqual(['BR-SUB-012'])
    expect(lejos[0]!.nivel).toBe('advertencia')
    expect(lejos[0]!.mensaje).toMatch(/el peso \(320 g\) no condice con el largo; por largo-peso serían unos 21\d g/)
    expect(validarEjemplar(ej(3200))).toEqual([]) // sin relaciones no se revisa
  })

  it('BR-SUB-009 y 013: 1 de cada 5 por talla y sexo', () => {
    const f = (tallaX10: number, machos: number, hembras: number) => ({ tallaX10, machos, hembras, indeterminados: 0 })
    // 30 cm: 11 machos (3 esperados) y 5 hembras (1); 31 cm: 6 hembras (2)
    const frecuencias = [f(300, 11, 5), f(310, 0, 6)]
    const e = (largoTotalMm: number, sexo: number) => ({ largoTotalMm, sexo })
    const bien = [e(300, 1), e(305, 1), e(309, 1), e(300, 2), e(310, 2), e(315, 2)]
    const c = controlProporcion(frecuencias, bien, 10, 'cm')
    expect(c.filas).toEqual([
      { tallaX10: 300, sexo: 1, muestra: 11, esperados: 3, cargados: 3 },
      { tallaX10: 300, sexo: 2, muestra: 5, esperados: 1, cargados: 1 },
      { tallaX10: 310, sexo: 2, muestra: 6, esperados: 2, cargados: 2 }
    ])
    expect([c.esperados, c.cargados, c.fuera, c.sinLargo]).toEqual([6, 6, 0, 0])
    expect(validarProporcion(c.filas)).toEqual([])
    // Faltan machos de 30, sobran hembras de 31; uno cae fuera de la muestra, otro no tiene largo
    const mal = controlProporcion(frecuencias, [e(300, 1), e(310, 2), e(311, 2), e(312, 2), e(313, 2), e(314, 2), e(315, 2), e(316, 2), e(500, 1), { sexo: 1 }, e(301, 2)], 10, 'cm')
    expect([mal.fuera, mal.sinLargo]).toEqual([1, 1])
    const h = validarProporcion(mal.filas)
    expect(codigos(h)).toEqual(['BR-SUB-013', 'BR-SUB-009'])
    expect(h[0]!.mensaje).toBe('Hay más ejemplares en la submuestra que en la muestra: 31 hembras (7 de 6)')
    expect(h[1]!.mensaje).toBe('No se cumple 1 de cada 5 en 1 talla y sexo: 30 machos (1 de 3)')
    // En mm la talla se guarda ×10 de mm; la muestra sin sexo cuenta todo como indeterminados
    const sinSexo = controlProporcion([{ tallaX10: 3000, machos: 0, hembras: 0, indeterminados: 7 }], [e(300, 1), e(305, 2)], 100, 'mm')
    expect(sinSexo.filas).toEqual([{ tallaX10: 3000, sexo: 3, muestra: 7, esperados: 2, cargados: 2 }])
  })

  it('BR-SUB-001 a 003', () => {
    const ejemplares = [{ nroEjemplar: 1, pesoTotalGX10: 3000 }, { nroEjemplar: 1, pesoTotalGX10: 2510 }]
    expect(codigos(validarSubmuestra(ejemplares, { tipoMuestra: 2, pesoMuestraG: 500 }))).toEqual(['BR-SUB-001', 'BR-SUB-002', 'BR-SUB-003'])
    expect(validarSubmuestra(ejemplares.slice(0, 1), { tipoMuestra: 1, pesoMuestraG: 260 })).toEqual([])
  })
})

describe('producción', () => {
  it('BR-PRO-001 a 004', () => {
    expect(proponerFactorX100('ENTERO')).toBe(100)
    expect(proponerFactorX100('ENTERO/PROPINA')).toBe(100)
    expect(proponerFactorX100('FILET')).toBeNull()
    expect(codigos(validarMareaProducto({ factorConversionX100: -1 }))).toEqual(['BR-PRO-001'])
    expect(codigos(validarMareaProducto({ factorConversionX100: 1100 }))).toEqual(['BR-PRO-003'])
    expect(codigos(validarMareaProducto({ factorConversionX100: 100, factorBuqueX100: -5 }))).toEqual(['BR-PRO-001'])
    expect(codigos(validarRegistroProduccion({ fecha: '2026-03-02', mareaProductoId: '1', pesoG: 0 }))).toEqual(['BR-PRO-001'])
    expect(codigos(validarRegistroProduccion({ fecha: '2026-03-02', mareaProductoId: '1', pesoG: 200_000_000 }))).toEqual(['BR-PRO-003'])
    const regs = [
      { fecha: '2026-03-02', mareaProductoId: '1', categoria: 'A', pesoG: 1 },
      { fecha: '2026-03-02', mareaProductoId: '1', categoria: 'a ', pesoG: 1 },
      { fecha: '2026-03-02', mareaProductoId: '1', categoria: 'B', pesoG: 1 }
    ]
    expect(produccionDuplicada(regs)).toEqual([0, 1])
  })

  it('BR-PRO-008 y 009: langostino por cajas de 2 kg y con categorías fijas', () => {
    expect(pesoDeCajasG(3)).toBe(6000)
    expect(categoriasDeProducto(true, 'ENTERO')).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'L6'])
    expect(categoriasDeProducto(true, 'COLITA')).toEqual(['CM', 'CR', 'C1', 'C2'])
    expect(categoriasDeProducto(true, 'COLA')).toEqual(['CM', 'CR', 'C1', 'C2'])
    expect(categoriasDeProducto(true, 'PROPINA')).toEqual([])
    expect(categoriasDeProducto(false, 'ENTERO')).toBeNull()
    expect(validarRegistroLangostino({ categoria: 'L3', cajas: 10 }, 'ENTERO')).toEqual([])
    expect(codigos(validarRegistroLangostino({ categoria: 'CM', cajas: 10 }, 'ENTERO'))).toEqual(['BR-PRO-008'])
    expect(codigos(validarRegistroLangostino({ categoria: 'CR', cajas: 0 }, 'COLITA'))).toEqual(['BR-PRO-009'])
    expect(codigos(validarRegistroLangostino({ categoria: null, cajas: 2.5 }, 'COLITA'))).toEqual(['BR-PRO-008', 'BR-PRO-009'])
  })

  it('BR-PRO-010: la producción de lances distintos no se repite', () => {
    const regs = [
      { fecha: '2026-03-02', mareaProductoId: '1', categoria: 'L1', lanceId: '1' },
      { fecha: '2026-03-02', mareaProductoId: '1', categoria: 'L1', lanceId: '2' },
      { fecha: '2026-03-02', mareaProductoId: '1', categoria: 'L1', lanceId: '2' }
    ]
    expect(produccionDuplicada(regs)).toEqual([1, 2])
  })

  it('BR-PRO-005: balance de masa diario', () => {
    const capturas = [
      { fecha: '2026-03-02', especieId: '1', capturaG: 1_000_000, descarteG: 100_000 },
      { fecha: '2026-03-02', especieId: '2', capturaG: 50_000, descarteG: 0 },
      { fecha: '2026-03-03', especieId: '1', capturaG: 500_000, descarteG: 0 }
    ]
    const produccion = [
      { fecha: '2026-03-02', especieId: '1', pesoG: 300_000, factorConversionX100: 300 },
      { fecha: '2026-03-02', especieId: '2', pesoG: 60_000, factorConversionX100: 100 },
      { fecha: '2026-03-03', especieId: '1', pesoG: 100_000, factorConversionX100: 300 }
    ]
    const b = balanceDiario(capturas, produccion)
    expect(b.map((f) => [f.fecha, f.especieId, f.hallazgo?.nivel ?? null])).toEqual([
      ['2026-03-02', '1', null],
      ['2026-03-02', '2', 'error'],
      ['2026-03-03', '1', null]
    ])
  })

  const dia = (n: number) => `2026-03-0${n}`
  const cap = (n: number, kg: number) => ({ fecha: dia(n), especieId: '1', capturaG: kg * 1000, descarteG: 0 })
  const prod = (n: number, kg: number) => ({ fecha: dia(n), especieId: '1', pesoG: kg * 1000, factorConversionX100: 100 })

  const rem = (n: number, kg: number) => ({ fecha: dia(n), especieId: '1', remanenteG: kg * 1000 })

  it('BR-PRO-012: el remanente declarado se elabora al día siguiente y puede encadenarse', () => {
    const b = balanceDiario([cap(1, 1000), cap(2, 900), cap(3, 1100)], [prod(1, 700), prod(2, 1000), prod(3, 1300)], [rem(1, 300), rem(2, 200)])
    expect(b.map((f) => [f.fecha, f.deAyerG / 1000, f.remanenteG / 1000, f.hallazgo?.nivel ?? null])).toEqual([
      [dia(1), 0, 300, null], [dia(2), 300, 200, null], [dia(3), 200, 0, null]
    ])
  })

  it('BR-PRO-012: lo que no se elaboró y no se declara es diferencia de estimación: no se arrastra', () => {
    const b = balanceDiario([cap(1, 1000), cap(2, 900)], [prod(1, 700), prod(2, 900)])
    expect(b.map((f) => [f.fecha, f.deAyerG / 1000, f.remanenteG / 1000, f.diferenciaG / 1000, f.hallazgo?.nivel ?? null])).toEqual([
      [dia(1), 0, 0, 300, null], [dia(2), 0, 0, 0, null]
    ])
    // Con declaración, la diferencia es lo que sobra del remanente declarado
    const d = balanceDiario([cap(1, 1000)], [prod(1, 700), prod(2, 100)], [rem(1, 200)])
    expect([d[0]!.remanenteG, d[0]!.diferenciaG]).toEqual([200_000, 100_000])
  })

  it('BR-PRO-012: el remanente declarado vale y se contrasta con las cuentas (5 %)', () => {
    const base = [cap(1, 1000)]
    const sin = [prod(1, 700)]
    expect(balanceDiario(base, sin, [{ fecha: dia(1), especieId: '1', remanenteG: 320_000 }])[0]!.hallazgo).toBeNull()
    const lejos = balanceDiario(base, sin, [{ fecha: dia(1), especieId: '1', remanenteG: 450_000 }])[0]!
    expect([lejos.hallazgo?.nivel, lejos.remanenteG]).toEqual(['advertencia', 450_000])
    expect(balanceDiario(base, sin, [{ fecha: dia(1), especieId: '1', remanenteG: 2_000_000 }])[0]!.hallazgo?.nivel).toBe('error')
  })

  it('BR-PRO-013: el pescado no espera más de un día', () => {
    // Queda 300 kg el día 1; el día 2 se procesa la mitad (advertencia); el día 3 no hay captura y sigue sin procesarse (error)
    const b = balanceDiario([cap(1, 1000)], [prod(1, 700), prod(2, 150)], [rem(1, 300), rem(2, 150), rem(3, 150), rem(4, 150)])
    expect(b.map((f) => [f.fecha, f.remanenteG / 1000, f.hallazgo?.nivel ?? null])).toEqual([
      [dia(1), 300, null], [dia(2), 150, 'advertencia'], [dia(3), 150, 'error'], [dia(4), 150, 'error'], [dia(5), 0, null]
    ])
  })
})

describe('muestra sin ejemplares (BR-MUE-013)', () => {
  const m = { especieId: '1', pesoMuestraG: 1000, intervaloX10: 10 }
  const talla = { tallaX10: 300, machos: 1, hembras: 0, indeterminados: 0 }
  it('una muestra sin ninguna talla con ejemplares no es válida', () => {
    expect(codigos(validarMuestra(m, []))).toContain('BR-MUE-013')
    expect(codigos(validarMuestra(m, [{ ...talla, machos: 0 }]))).toContain('BR-MUE-013')
    expect(codigos(validarMuestra(m, [talla]))).not.toContain('BR-MUE-013')
  })
  it('por ejemplares, hace falta al menos un ejemplar en la submuestra', () => {
    expect(codigos(validarMuestra({ ...m, cargaPorEjemplares: true }, []))).toContain('BR-MUE-013')
    expect(codigos(validarMuestra({ ...m, cargaPorEjemplares: true, cantidadEjemplares: 2 }, []))).not.toContain('BR-MUE-013')
  })
})

describe('muestra cargada por ejemplares', () => {
  const m = { intervaloX10: 10, unidadTalla: 'cm', modoMedicion: 0, discriminaSexo: true, conEstadio: false }
  const ej = (largoTotalMm: number | null, sexo: number | null, estadio: number | null = null) => ({ largoTotalMm, sexo, estadio })

  it('arma las tallas por sexo desde los ejemplares, con la clase que empieza en el múltiplo del intervalo', () => {
    const r = frecuenciasDeEjemplares([ej(452, 1), ej(459, 1), ej(460, 2), ej(455, 3), ej(449, 2)], m)
    expect(r.frecuencias.map((f) => [f.tallaX10, f.machos, f.hembras, f.indeterminados])).toEqual([[440, 0, 1, 0], [450, 2, 0, 1], [460, 0, 1, 0]])
    expect(r.hayIndeterminados).toBe(true)
  })

  it('en mm el largo se multiplica por 10 y el intervalo es el de la muestra', () => {
    const r = frecuenciasDeEjemplares([ej(452, 1), ej(458, 1), ej(461, 1)], { ...m, unidadTalla: 'mm', intervaloX10: 50 })
    expect(r.frecuencias.map((f) => [f.tallaX10, f.machos])).toEqual([[4500, 1], [4550, 1], [4600, 1]])
  })

  it('usa el largo estándar si la muestra se mide así, y deja afuera lo que no tiene largo', () => {
    const r = frecuenciasDeEjemplares([{ largoTotalMm: 500, largoEstandarMm: 421, sexo: 1 }, { largoTotalMm: 500, sexo: 1 }], { ...m, modoMedicion: 1 })
    expect(r.frecuencias.map((f) => f.tallaX10)).toEqual([420])
    expect(r.sinLargo).toBe(1)
  })

  it('sin separar por sexo todo es indeterminado; sin sexo, también y se cuenta aparte', () => {
    expect(frecuenciasDeEjemplares([ej(300, 1)], { ...m, discriminaSexo: false }).frecuencias[0]).toMatchObject({ machos: 0, indeterminados: 1 })
    expect(frecuenciasDeEjemplares([ej(300, null)], m)).toMatchObject({ sinSexo: 1 })
  })

  it('con estadío cuenta los de machos y hembras, y avisa los que no lo tienen', () => {
    const r = frecuenciasDeEjemplares([ej(452, 1, 2), ej(453, 1, 2), ej(455, 2, 5), ej(456, 2, null), ej(457, 3)], { ...m, conEstadio: true })
    expect(r.estadios).toEqual([{ tallaX10: 450, sexo: 1, estadio: 2, cantidad: 2 }, { tallaX10: 450, sexo: 2, estadio: 5, cantidad: 1 }])
    expect(r.sinEstadio).toBe(1)
  })

  it('BR-SUB-014 a 016: largo y estadío faltantes son errores; el sexo, advertencia', () => {
    const h = validarCargaPorEjemplares([{ nroEjemplar: 1, largoTotalMm: null, sexo: 1 }, { nroEjemplar: 2, largoTotalMm: 400, sexo: null }, { nroEjemplar: 3, largoTotalMm: 400, sexo: 2 }], { ...m, conEstadio: true })
    expect(h.map((x) => `${x.codigo}:${x.nivel}`)).toEqual(['BR-SUB-014:error', 'BR-SUB-016:error', 'BR-SUB-015:advertencia', 'BR-SUB-016:error'])
  })
})

describe('BR-MUE-016: producto y categoría de la muestra de producción', () => {
  const m = { especieId: '1', pesoMuestraG: 1000, intervaloX10: 10, origen: 2 }
  it('exige producto y que sea de la especie', () => {
    expect(codigos(validarMuestra(m, []))).toContain('BR-MUE-016')
    expect(codigos(validarMuestra({ ...m, mareaProductoId: '5' }, [], { producto: null }))).toContain('BR-MUE-016')
    expect(codigos(validarMuestra({ ...m, mareaProductoId: '5' }, [], { producto: { especieId: '2', categorias: null } }))).toContain('BR-MUE-016')
    expect(codigos(validarMuestra({ ...m, mareaProductoId: '5' }, [], { producto: { especieId: '1', categorias: null } }))).not.toContain('BR-MUE-016')
  })
  it('con categorías, la categoría es obligatoria y de la lista; sin ellas no se admite', () => {
    const ctx = { producto: { especieId: '1', categorias: ['CM', 'CR'] } }
    expect(codigos(validarMuestra({ ...m, mareaProductoId: '5' }, [], ctx))).toContain('BR-MUE-016')
    expect(codigos(validarMuestra({ ...m, mareaProductoId: '5', categoria: 'XX' }, [], ctx))).toContain('BR-MUE-016')
    expect(codigos(validarMuestra({ ...m, mareaProductoId: '5', categoria: 'CM' }, [], ctx))).not.toContain('BR-MUE-016')
    expect(codigos(validarMuestra({ ...m, mareaProductoId: '5', categoria: 'CM' }, [], { producto: { especieId: '1', categorias: null } }))).toContain('BR-MUE-016')
  })
  it('las muestras que no son de producción no llevan producto', () => {
    expect(codigos(validarMuestra({ ...m, origen: 0, mareaProductoId: '5' }, []))).toContain('BR-MUE-016')
    expect(codigos(validarMuestra({ ...m, origen: 0 }, []))).not.toContain('BR-MUE-016')
  })
})

describe('ficha del buque (BR-FIC)', () => {
  it('una ficha vacía o completa y coherente no tiene hallazgos', () => {
    expect(validarFichaBuque({})).toEqual([])
    expect(validarFichaBuque({ esloraX100: 6500, mangaX100: 1200, puntalX100: 700, trbX100: 120_000, trnX100: 40_000, motorPrincipalHp: 1500, numeroTripulantes: 25 })).toEqual([])
  })
  it('BR-FIC-001 a 003: valores positivos, neto no mayor que bruto y manga menor que la eslora', () => {
    expect(codigos(validarFichaBuque({ esloraX100: 0 }))).toEqual(['BR-FIC-001'])
    expect(codigos(validarFichaBuque({ trbX100: 100, trnX100: 200 }))).toEqual(['BR-FIC-002'])
    expect(codigos(validarFichaBuque({ esloraX100: 1000, mangaX100: 1000 }))).toEqual(['BR-FIC-003'])
    expect(codigos(validarFichaBuque({ valCondiciones: 0, valAcceso: 4 }))).toEqual(['BR-FIC-005'])
    expect(valoracionFinal({ valCondiciones: 4, valAcceso: 3, valOficiales: 3, valTripulacion: 4 })).toBe(3.5)
    expect(valoracionFinal({ valCondiciones: 4 })).toBeNull()
  })
  it('BR-FIC-004: avisa lo que se sale de lo habitual', () => {
    const h = validarFichaBuque({ esloraX100: 25_000, numeroTripulantes: 300 })
    expect(h.map((x) => x.nivel)).toEqual(['advertencia', 'advertencia'])
  })
})

describe('instrumental del buque (BR-INS)', () => {
  it('un equipo con tipo y marca o modelo es válido', () => {
    expect(validarEquipo({ tipo: 'gps', marca: 'Furuno', modelo: null, cantidad: 2 })).toEqual([])
    expect(validarEquipo({ tipo: 'radar', marca: null, modelo: 'FR-8062' })).toEqual([])
  })
  it('BR-INS-001 y 002: tipo conocido, marca o modelo y cantidad de 1 o más', () => {
    expect(codigos(validarEquipo({ tipo: 'otro', marca: 'X' }))).toEqual(['BR-INS-001'])
    expect(codigos(validarEquipo({ tipo: 'gps' }))).toEqual(['BR-INS-002'])
    expect(codigos(validarEquipo({ tipo: 'gps', marca: 'X', cantidad: 0 }))).toEqual(['BR-INS-002'])
    expect(validarEquipo({ tipo: 'gps', marca: 'X', cantidad: 150 })).toEqual([])
  })
  it('BR-INS-003: avisa un equipo igual (sin distinguir mayúsculas ni tildes)', () => {
    const h = validarEquipo({ tipo: 'gps', marca: 'Furuno', modelo: 'GP-90' }, [{ tipo: 'gps', marca: 'FURUNO ', modelo: 'gp-90' }])
    expect(h.map((x) => [x.codigo, x.nivel])).toEqual([['BR-INS-003', 'advertencia']])
  })
})

describe('plano de pozo y cajones (BR-POZ, BR-CAJ)', () => {
  it('un pozo y un cajón correctos no dan hallazgos', () => {
    expect(validarPozo({ geometria: 'Trapecio 3 × 2 × 1,5 m', cubicajeM3X100: 900, toneladasX10: 70 })).toEqual([])
    expect(validarCajon({ nombre: '1', cubicajeM3X10000: 1200, pesoKgX10: 150 })).toEqual([])
  })
  it('BR-POZ-001 y 002: geometría y valores mayores que 0', () => {
    expect(codigos(validarPozo({ geometria: ' ' }))).toEqual(['BR-POZ-001'])
    expect(codigos(validarPozo({ geometria: 'X', cubicajeM3X100: 0, toneladasX10: -1 }))).toEqual(['BR-POZ-002', 'BR-POZ-002'])
  })
  it('BR-POZ-003: avisa si las toneladas superan al cubicaje', () => {
    expect(validarPozo({ geometria: 'X', cubicajeM3X100: 500, toneladasX10: 100 }).map((h) => [h.codigo, h.nivel])).toEqual([['BR-POZ-003', 'advertencia']])
  })
  it('BR-POZ-004 y BR-CAJ-004: la planilla admite 4 pozos y 3 cajones', () => {
    expect(codigos(validarPozo({ geometria: 'X' }, 4))).toEqual(['BR-POZ-004'])
    expect(validarPozo({ geometria: 'X' }, 3)).toEqual([])
    expect(codigos(validarCajon({ nombre: '4' }, 3))).toEqual(['BR-CAJ-004'])
  })
  it('BR-CAJ-001 a 003: nombre, valores positivos y peso creíble', () => {
    expect(codigos(validarCajon({ nombre: '' }))).toEqual(['BR-CAJ-001'])
    expect(codigos(validarCajon({ nombre: '1', pesoKgX10: 0 }))).toEqual(['BR-CAJ-002'])
    expect(validarCajon({ nombre: '1', cubicajeM3X10000: 1000, pesoKgX10: 5000 }).map((h) => h.codigo)).toEqual(['BR-CAJ-003'])
  })
})

describe('secciones del informe final', () => {
  it('cuenta las secciones con texto, sin contar las que tienen solo espacios', () => {
    expect(seccionesCompletas(null)).toBe(0)
    expect(seccionesCompletas({ operatoria: 'Algo', planta: '  ', origenDatos: null })).toBe(1)
    expect(SECCIONES_INFORME).toHaveLength(8)
  })
})

describe('equivalencias con los cajones medidos', () => {
  const cajones = [{ cubicajeM3X10000: 400, pesoKgX10: 340 }, { cubicajeM3X10000: 600, pesoKgX10: 360 }]
  it('BR-CAJ-005: el peso del cajón es el promedio; sin cajones queda el guardado', () => {
    expect(pesoPromedioCajonG(cajones, 20_000)).toBe(35_000)
    expect(pesoPromedioCajonG([], 20_000)).toBe(20_000)
    expect(pesoPromedioCajonG([])).toBeNull()
  })
  it('BR-POZ-006: cajones que equivalen = cubicaje del pozo / cubicaje promedio del cajón', () => {
    expect(cajonesQueEquivalen(3600, cajones)).toBe(720)
    // El cubicaje del cajón se toma con sus cuatro decimales: 0,046 no es lo mismo que 0,05
    expect(cajonesQueEquivalen(3600, [{ cubicajeM3X10000: 460 }])).toBe(783)
    expect(cajonesQueEquivalen(null, cajones)).toBeNull()
    expect(cajonesQueEquivalen(3600, [])).toBeNull()
  })
})
