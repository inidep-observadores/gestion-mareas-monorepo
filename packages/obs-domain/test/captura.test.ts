import { describe, expect, it } from 'vitest'
import { calcularCapturas, hPaAmmHg, mmHgAhPa, presionDesdeUnidad, TipoDatoCaptura as C, TipoDatoDescarte as D, validarCapturas, pideIndividuos, pesoPorIndividuoG, type DatoCaptura } from '../src'

const item = (especieId: number | string, tipo: number, kgOPorcentaje: number, tipoDescarte = 0, descarte = 0): DatoCaptura => ({
  especieId: String(especieId),
  tipoDatoCaptura: tipo,
  datoCapturaX100: Math.round(kgOPorcentaje * 100),
  tipoDatoDescarte: tipoDescarte,
  datoDescarteX100: Math.round(descarte * 100)
})
const codigos = (h: { codigo: string }[]) => h.map((x) => x.codigo)

describe('BR-CAP-004: captura por especie', () => {
  const items = [
    item(1, C.kg, 200, D.porcentaje, 10),
    item(2, C.porcentaje, 10, D.kg, 5),
    item(3, C.muestra, 30),
    item(4, C.muestra, 10)
  ]

  it('peso total, porcentaje y reparto del resto por peso de muestra', () => {
    const r = calcularCapturas(items, 1_000_000)
    expect(r.items.map((i) => i.capturaG)).toEqual([200_000, 100_000, 525_000, 175_000])
    expect(r.capturaG).toBe(1_000_000)
    expect(r.items[0]).toMatchObject({ descarteG: 20_000, descartePorcentajeX100: 1000 })
    expect(r.items[1]).toMatchObject({ descarteG: 5000, descartePorcentajeX100: 500 })
    expect(r.descarteG).toBe(25_000)
    expect(validarCapturas(items, { capturaTotalG: 1_000_000, tipoArte: 'arrastre' })).toEqual([])
  })

  it('BR-CAP-005: sin captura total no se calculan % ni muestra', () => {
    const r = calcularCapturas(items, null)
    expect(r.items.map((i) => i.capturaG)).toEqual([200_000, null, null, null])
    expect(r.capturaG).toBeNull()
    expect(codigos(validarCapturas(items, { capturaTotalG: null, tipoArte: 'arrastre' }))).toContain('BR-CAP-005')
  })

  it('BR-CAP-002, 006, 007, 009 y 010', () => {
    const malos = [item(1, C.kg, 50, D.kg, 60), item(1, C.porcentaje, 70), item(2, C.porcentaje, 40, D.porcentaje, 10)]
    const h = codigos(validarCapturas(malos, { capturaTotalG: 1_000_000, tipoArte: 'palangre' }))
    expect(h).toEqual(expect.arrayContaining(['BR-CAP-002', 'BR-CAP-006', 'BR-CAP-007', 'BR-CAP-009', 'BR-CAP-010']))
  })

  it('BR-CAP-003: captura sin especies y especies sin captura', () => {
    expect(codigos(validarCapturas([], { capturaTotalG: 1000, tipoArte: 'arrastre' }))).toEqual(['BR-CAP-003'])
    expect(codigos(validarCapturas([item(1, C.kg, 1)], { capturaTotalG: 0, tipoArte: 'arrastre' }))).toContain('BR-CAP-003')
  })
})

describe('BR-LAN-012: presión', () => {
  it('convierte entre hPa y mmHg', () => {
    expect(hPaAmmHg(10132)).toBe(75996)
    expect(mmHgAhPa(75006)).toBe(10000)
    expect(presionDesdeUnidad(10132, 'hPa')).toBe(10132)
    expect(mmHgAhPa(hPaAmmHg(9875))).toBe(9875)
  })
})

describe('mensajes que dicen qué especie', () => {
  const it2 = (especieId: number, datoDescarteX100 = 0) => ({ especieId: String(especieId), tipoDatoCaptura: 0, datoCapturaX100: 1000, tipoDatoDescarte: 0, datoDescarteX100 })
  const nombreEspecie = (id: string) => ({ '1': 'Merluza común', '2': 'Abadejo' })[id]

  it('BR-CAP-002 nombra la especie repetida y sus renglones', () => {
    const [h] = validarCapturas([it2(1), it2(2), it2(1)], { capturaTotalG: 30_000, tipoArte: 'arrastre', nombreEspecie })
    expect(h).toMatchObject({ codigo: 'BR-CAP-002', mensaje: 'Merluza común está cargada 2 veces: especies 1 y 3. Deje una sola', campo: 'especie-2' })
    const sinNombre = validarCapturas([it2(1), it2(1)], { capturaTotalG: 20_000, tipoArte: 'arrastre', renglones: [2, 4] })
    expect(sinNombre[0]).toMatchObject({ mensaje: 'Una especie está cargada 2 veces: especies 2 y 4. Deje una sola', campo: 'especie-3' })
  })

  it('BR-CAP-007 nombra la especie', () => {
    const h = validarCapturas([it2(2, 2000)], { capturaTotalG: 10_000, tipoArte: 'arrastre', nombreEspecie })
    expect(h.find((x) => x.codigo === 'BR-CAP-007')).toMatchObject({ mensaje: 'El descarte de Abadejo (especie 1) supera su captura: 20 kg de descarte y 10 kg de captura', campo: 'descarte-0' })
  })
})

describe('individuos (BR-CAP-011)', () => {
  const codigos = { 1: '7701010201', 2: '7106020201', 3: '7105050101' } as Record<number, string>
  const ctx = { capturaTotalG: 400_000, tipoArte: 'arrastre', codigoEspecie: (id: string) => codigos[Number(id)], nombreEspecie: () => 'Lobo marino de un pelo' }
  const item = (especieId: number, piezas?: number | null) => ({ especieId: String(especieId), tipoDatoCaptura: 0, datoCapturaX100: 30_000, tipoDatoDescarte: 0, datoDescarteX100: 0, piezas })
  const once = <T extends { codigo: string }>(h: T[]) => h.filter((x) => x.codigo === 'BR-CAP-011')

  it('qué especies lo piden, por el comienzo del código', () => {
    expect(['7701010201', '7601010101', '7500000001', '7105050101', '7106030302', '7112030401'].every(pideIndividuos)).toBe(true)
    // Gatuzo, cazón, rayas, chuchos Myliobatis: no
    expect(['7106020201', '7106020101', '7109010101', '7112030101', '7218090502', undefined].some(pideIndividuos)).toBe(false)
  })

  it('advierte si falta en las que lo piden, y no molesta en las demás', () => {
    expect(once(validarCapturas([item(1)], ctx))[0]).toMatchObject({ nivel: 'advertencia', mensaje: 'Falta el número de individuos de Lobo marino de un pelo (especie 1)', campo: 'individuos-0' })
    expect(once(validarCapturas([item(1, 3)], ctx))).toEqual([])
    expect(once(validarCapturas([item(2)], ctx))).toEqual([])
    expect(once(validarCapturas([item(2, 0)], ctx))[0]?.nivel).toBe('error')
  })

  it('peso por individuo', () => {
    expect(pesoPorIndividuoG(300_000, 3)).toBe(100_000)
    expect(pesoPorIndividuoG(300_000, null)).toBeNull()
    expect(pesoPorIndividuoG(null, 2)).toBeNull()
  })
})
