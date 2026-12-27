import { describe, expect, it } from 'vitest'
import { armarMareaLegacy, resolverEspeciePorNombre, leerDbf, normalizarDescarte, validarMareaLegacy } from '../src'

/** Arma un DBF dBASE III mínimo con campos C, N y D. */
function dbf(campos: Array<[string, 'C' | 'N' | 'D', number, number]>, filas: string[][]): Uint8Array {
  const largoRegistro = 1 + campos.reduce((s, c) => s + c[2], 0)
  const cabecera = 32 + campos.length * 32 + 1
  const b = new Uint8Array(cabecera + filas.length * largoRegistro + 1)
  const v = new DataView(b.buffer)
  b[0] = 3
  v.setUint32(4, filas.length, true)
  v.setUint16(8, cabecera, true)
  v.setUint16(10, largoRegistro, true)
  campos.forEach(([n, t, l, d], i) => {
    const o = 32 + i * 32
    b.set(new TextEncoder().encode(n), o)
    b[o + 11] = t.charCodeAt(0)
    b[o + 16] = l
    b[o + 17] = d
  })
  b[32 + campos.length * 32] = 0x0d
  filas.forEach((f, r) => {
    let o = cabecera + r * largoRegistro
    b[o++] = 0x20
    campos.forEach(([, t, l], i) => {
      const t2 = t === 'C' ? f[i]!.padEnd(l) : f[i]!.padStart(l)
      for (let k = 0; k < l; k++) b[o + k] = t2.charCodeAt(k)
      o += l
    })
  })
  return b
}

const C = (filas: string[][]) =>
  leerDbf(dbf([['BARCO', 'C', 10, 0], ['MAREA', 'N', 3, 0], ['LANCE', 'N', 3, 0], ['FECHA', 'D', 8, 0], ['HORA_INIC', 'N', 5, 2], ['LAT_INIC', 'N', 6, 3], ['CAPT_TOTAL', 'N', 10, 1], ['DESCARTE', 'N', 10, 1], ['ESPECIE_1', 'N', 10, 0], ['KG_1', 'N', 9, 2], ['DESCAR_1', 'N', 9, 2]], filas))

describe('lector de DBF', () => {
  it('lee texto, números y fechas; los vacíos son null', () => {
    const t = C([['CERES', '134', '1', '20260829', '7.45', '47.339', '100.0', '30.0', '7210040101', '100.00', '30.00'], ['CERES', '134', '2', '        ', '', '', '', '', '', '', '']])
    expect(t.registros[0]).toMatchObject({ BARCO: 'CERES', MAREA: 134, LANCE: 1, FECHA: '2026-08-29', HORA_INIC: 7.45, ESPECIE_1: 7210040101 })
    expect(t.registros[1]).toMatchObject({ FECHA: null, HORA_INIC: null })
  })
  it('rechaza lo que no es un DBF', () => {
    expect(() => leerDbf(new Uint8Array(10))).toThrow()
  })
})

describe('armado y validación de la marea', () => {
  const marea = (filas: string[][]) => {
    const c = C(filas)
    return { c, m: armarMareaLegacy({ c }) }
  }
  it('decodifica posición, hora y captura', () => {
    const { m } = marea([['CERES', '134', '1', '20260829', '7.45', '47.339', '100.0', '30.0', '7210040101', '100.00', '30.00']])
    expect(m.lances[0]).toMatchObject({ nro: 1, horaIni: 465, latIni: { grados: 47, minutosX100: 3390 }, capturaTotalG: 100_000 })
    expect(m.lances[0]!.capturas).toEqual([{ codigo: '7210040101', kgG: 100_000, descarteG: 30_000 }])
  })
  it('marca lance duplicado y marea distinta de la del nombre', () => {
    const fila = ['CERES', '134', '1', '20260829', '7.45', '47.339', '100.0', '30.0', '7210040101', '100.00', '30.00']
    const { c, m } = marea([fila, fila])
    const h = validarMareaLegacy(m, { c }, { marea: 99 })
    expect(h.filter((x) => x.nivel === 'error').map((x) => x.codigo)).toEqual(expect.arrayContaining(['BR-DBF-003', 'BR-DBF-004']))
  })
  it('convierte el descarte en porcentaje cuando casi todos los lances lo traen así', () => {
    const { m } = marea([['CERES', '134', '1', '20260829', '7.45', '47.339', '40.0', '60.0', '7210040101', '40.00', '60.00']])
    expect(normalizarDescarte(m)).toEqual({ convertido: true, mezclado: false })
    expect(m.lances[0]).toMatchObject({ descarteTotalG: 24_000, capturas: [{ descarteG: 24_000 }] })
  })
})

it('descarte en porcentaje por especie con el total en kg: el total se rearma con las especies', () => {
  // 1000 kg al 20 % y 100 kg al 100 %: el total (300 kg) ya venía en kg
  const m = { lances: [{ capturaTotalG: null, descarteTotalG: 300_000, capturas: [{ kgG: 1_000_000, descarteG: 20_000 }, { kgG: 100_000, descarteG: 100_000 }] }] } as unknown as Parameters<typeof normalizarDescarte>[0]
  expect(normalizarDescarte(m)).toEqual({ convertido: true, mezclado: false })
  expect(m.lances[0]!.capturas.map((c) => c.descarteG)).toEqual([200_000, 10_000 * 10])
  expect(m.lances[0]!.descarteTotalG).toBe(300_000)
})

describe('especie de la producción por nombre', () => {
  const e = (id: number, codigo: string, frecuente = false) => ({ id: String(id), codigo, frecuente, claves: ['granadero'] })
  const granaderos = [e(3, '7210090402'), e(1, '7210090201'), e(2, '7210090401'), e(4, '7210091001', true)]
  const capturado = (...x: [string, number][]) => new Map(x)

  it('un solo código con ese nombre', () => {
    expect(resolverEspeciePorNombre('granadero', [e(1, 'A')], capturado())).toMatchObject({ codigo: 'A', motivo: 'unica' })
    expect(resolverEspeciePorNombre('otro', [e(1, 'A')], capturado())).toBeNull()
  })
  it('si uno solo se capturó, es ese', () => {
    expect(resolverEspeciePorNombre('granadero', granaderos, capturado(['7210090402', 500]))).toMatchObject({ codigo: '7210090402', motivo: 'capturada' })
  })
  it('si se capturaron varios, el de mayor captura', () => {
    const r = resolverEspeciePorNombre('granadero', granaderos, capturado(['7210090402', 500], ['7210090201', 900]))
    expect(r).toMatchObject({ codigo: '7210090201', motivo: 'mayor-captura' })
    expect(r?.otros).toHaveLength(3)
  })
  it('si ninguno se capturó: granadero comercial, luego frecuente y luego el menor código', () => {
    expect(resolverEspeciePorNombre('granadero', granaderos, capturado())).toMatchObject({ codigo: '7210090401', motivo: 'granadero' })
    const sinComercial = granaderos.filter((x) => x.codigo !== '7210090401')
    expect(resolverEspeciePorNombre('granadero', sinComercial, capturado())).toMatchObject({ codigo: '7210091001', motivo: 'frecuente' })
    const sinFrecuente = sinComercial.map((x) => ({ ...x, frecuente: false }))
    expect(resolverEspeciePorNombre('granadero', sinFrecuente, capturado())).toMatchObject({ codigo: '7210090201', motivo: 'codigo-menor' })
  })
})
