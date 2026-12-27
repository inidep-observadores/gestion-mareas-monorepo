import { describe, expect, it } from 'vitest'
import {
  areaEstadistica, armarMareaLegacy, armarTablasLegacy, codificarCoordenada, codificarHora, codificarMadurez, codificarTalla, decodificarCoordenada,
  decodificarHora, decodificarMadurez, decodificarTalla, escribirDbf, leerDbf, type CampoDbf, type LanceLegacy, type MareaLegacy
} from '../src'

describe('escribirDbf', () => {
  const campos: CampoDbf[] = [
    { nombre: 'NOMBRE', tipo: 'C', longitud: 8, decimales: 0 }, { nombre: 'KG', tipo: 'N', longitud: 9, decimales: 2 },
    { nombre: 'N', tipo: 'N', longitud: 3, decimales: 0 }, { nombre: 'FECHA', tipo: 'D', longitud: 8, decimales: 0 }
  ]
  it('se lee igual que se escribió', () => {
    const bytes = escribirDbf(campos, [{ NOMBRE: 'Merluza', KG: 1234.567, N: 7, FECHA: '2026-08-29' }, { NOMBRE: 'x', KG: null, N: 0, FECHA: null }])
    const t = leerDbf(bytes)
    expect(t.campos.map((c) => c.nombre)).toEqual(['NOMBRE', 'KG', 'N', 'FECHA'])
    expect(t.registros).toHaveLength(2)
    expect(t.registros[0]).toMatchObject({ NOMBRE: 'Merluza', KG: 1234.57, N: 7 })
    expect(t.registros[1]!.KG).toBeNull()
  })
  it('redondea a favor del mayor en el empate decimal', () => {
    const t = leerDbf(escribirDbf(campos, [{ NOMBRE: 'a', KG: 14586.55, N: 1, FECHA: null }, { NOMBRE: 'b', KG: 1.005, N: 1, FECHA: null }]))
    expect(t.registros.map((r) => r.KG)).toEqual([14586.55, 1.01])
  })
  it('falla si un número no entra en el campo', () => {
    expect(() => escribirDbf(campos, [{ NOMBRE: 'a', KG: 1e9, N: 1, FECHA: null }])).toThrow()
  })
})

describe('codificadores inversos', () => {
  it('coordenadas', () => {
    for (const v of [47.339, 43.26, 62.295, 38.0]) expect(codificarCoordenada(decodificarCoordenada(v))).toBeCloseTo(v, 5)
    expect(codificarCoordenada({ grados: 47, minutosX100: 3395 })).toBe(47.34)
    expect(codificarCoordenada({ grados: 47, minutosX100: 5999 })).toBe(48)
    expect(codificarCoordenada(null)).toBe(0)
  })
  it('horas', () => {
    for (const v of [7.45, 7.3, 23.59, 0.05]) expect(codificarHora(decodificarHora(v))).toBeCloseTo(v, 5)
    expect(codificarHora(null)).toBe(0)
  })
  it('tallas', () => {
    expect(codificarTalla(35, { machos: 31, hembras: 17, indeterminados: 0 }, true)).toBe(35031017000048)
    expect(codificarTalla(21, { machos: 0, hembras: 0, indeterminados: 7 }, false)).toBe(21000000000007)
    expect(decodificarTalla(codificarTalla(40, { machos: 5, hembras: 3, indeterminados: 2 }, true))).toMatchObject({ talla: 40, machos: 5, hembras: 3, indeterminados: 2, total: 10 })
    expect(codificarTalla(40, { machos: 1000, hembras: 0, indeterminados: 0 }, true)).toBeNull()
  })
  it('madurez y área', () => {
    expect(decodificarMadurez(codificarMadurez({ machosMaduros: 2, hembrasMaduras: 1, hembrasImpregnadas: 3 })!)).toEqual({ machosMaduros: 2, hembrasMaduras: 1, hembrasImpregnadas: 3 })
    const p = (grados: number, minutosX100: number) => ({ grados, minutosX100 })
    expect(areaEstadistica(p(41, 1460), p(57, 1710))).toBeCloseTo(4157.2)
    expect(areaEstadistica(p(47, 3390), p(62, 2950))).toBeCloseTo(4762.4)
    expect(areaEstadistica(p(47, 3390), p(62, 3100))).toBeCloseTo(4762.3)
    expect(areaEstadistica(p(43, 1000), p(61, 3500))).toBeCloseTo(4361.1)
    expect(areaEstadistica(null, p(62, 0))).toBe(0)
  })
})

function lance(nro: number, nCapturas: number): LanceLegacy {
  return {
    nro, fecha: '2026-08-29', horaIni: 465, horaFin: 555, latIni: { grados: 47, minutosX100: 3390 }, lonIni: { grados: 62, minutosX100: 2950 },
    latFin: { grados: 47, minutosX100: 4000 }, lonFin: { grados: 62, minutosX100: 3000 }, rumbo: 90, tiempo: 1, mar: 2, vientoDireccion: 180, vientoNudos: 12,
    profundidadIniX10: 1320, profundidadFinX10: 1400, presionX10: 10090, temperaturaAireX10: 120, temperaturaSuperficieX10: 130, temperaturaFondoX10: 110,
    capturaTotalG: 28_000_000, descarteTotalG: 9_000_000, comentarios: 'Prueba', tarte: 2, velocidadX10: 35, cableFiladoM: 300, aberturaVerticalX10: 50,
    mallaAlasMm: 120, mallaCopoMm: 100, mallaSobrecopoMm: 60, distanciaAlasX10: 400, distanciaPortonesX10: 1000,
    capturas: Array.from({ length: nCapturas }, (_, i) => ({ codigo: String(1000000000 + i), kgG: 100_000 * (i + 1), descarteG: 1000 * i }))
  }
}
const marea = (lances: LanceLegacy[], extra: Partial<MareaLegacy> = {}): MareaLegacy => ({
  barcos: ['CERES'], mareas: [134], lances, muestras: [], ejemplares: [], produccion: [], madurez: [], ...extra
})

describe('armarTablasLegacy', () => {
  it('lance → C → lance (ida y vuelta)', () => {
    const { tablas, hallazgos } = armarTablasLegacy(marea([lance(1, 3)]), { barco: 'CERES', marea: 134 })
    expect(hallazgos).toEqual([])
    const c = leerDbf(escribirDbf(tablas.c!.campos, tablas.c!.registros))
    const l = armarMareaLegacy({ c }).lances[0]!
    expect(l).toMatchObject({ nro: 1, fecha: '2026-08-29', horaIni: 465, rumbo: 90, presionX10: 10090, tarte: 2, capturaTotalG: 28_000_000 })
    expect(l.latIni).toEqual({ grados: 47, minutosX100: 3390 })
    expect(l.capturas).toHaveLength(3)
    expect(l.capturas[1]).toMatchObject({ codigo: '1000000001', kgG: 200_000 })
  })
  it('bloquea más de 25 especies por lance', () => {
    const { tablas, hallazgos } = armarTablasLegacy(marea([lance(1, 26)]), { barco: 'X', marea: 1 })
    expect(hallazgos.some((h) => h.nivel === 'error')).toBe(true)
    expect(tablas.c!.registros).toHaveLength(0)
  })
  it('muestra con sexo y extensión a X', () => {
    const tallas = Array.from({ length: 100 }, (_, i) => ({ talla: 10 + i, machos: 1, hembras: 2, indeterminados: 0, total: 3 }))
    const { tablas, hallazgos } = armarTablasLegacy(
      marea([lance(1, 1)], { muestras: [{ lance: 1, codigo: '1000000000', nombre: 'Merluccius hubbsi', descarte: false, pesoMuestraG: 32_360, tallas, intervalo: 1 }] }),
      { barco: 'CERES', marea: 134 }
    )
    expect(hallazgos).toEqual([])
    expect(tablas.m!.registros).toHaveLength(1)
    expect(tablas.x!.registros).toHaveLength(1)
    const m = leerDbf(escribirDbf(tablas.m!.campos, tablas.m!.registros))
    const x = leerDbf(escribirDbf(tablas.x!.campos, tablas.x!.registros))
    const r = armarMareaLegacy({ c: tablas.c!, m, x }).muestras[0]!
    expect(r.tallas).toHaveLength(100)
    expect(r.tallas[99]).toMatchObject({ talla: 109, machos: 1, hembras: 2, total: 3 })
    expect(r.pesoMuestraG).toBe(32_360)
  })
  it('omite con aviso una muestra sin tallas', () => {
    const { tablas, hallazgos } = armarTablasLegacy(
      marea([lance(1, 1)], { muestras: [{ lance: 1, codigo: '1', nombre: 'a', descarte: true, pesoMuestraG: 0, tallas: [], intervalo: 1 }] }),
      { barco: 'X', marea: 1 }
    )
    expect(hallazgos).toHaveLength(1)
    expect(tablas.md).toBeUndefined()
  })
})
