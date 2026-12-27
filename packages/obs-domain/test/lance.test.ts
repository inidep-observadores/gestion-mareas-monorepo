import { describe, expect, it } from 'vitest'
import {
  areaBarridaM2, beaufort, rangoBeaufort, cuadricula, diferenciaRumbo, distanciaArrastre, duracionMinutos, fechaDeCapturaPalangre, proponerFechaFin, reposoMinutos,
  validarArrastre, validarLance, validarPalangre, validarPalangreDelLance, validarPalangreMarea, type DatosLance
} from '../src'

const codigos = (h: { codigo: string }[]) => h.map((x) => x.codigo)

const lance = (extra: Partial<DatosLance> = {}): DatosLance => ({
  nroLance: 2, arteId: '1', fecha: '2026-03-02', horaIni: 8 * 60, horaFin: 11 * 60,
  gradosLatIni: 45, minutosLatIniX100: 1000, gradosLonIni: 62, minutosLonIniX100: 3000,
  gradosLatFin: 45, minutosLatFinX100: 2500, gradosLonFin: 62, minutosLonFinX100: 3000,
  estadoTiempoCodigo: 2, estadoMarCodigo: 4, presionX10: 10130,
  ...extra
})

describe('lance: tiempos y posición', () => {
  it('BR-LAN-004: cruce de medianoche', () => {
    expect(proponerFechaFin('2026-03-31', 23 * 60, 60)).toBe('2026-04-01')
    expect(proponerFechaFin('2026-03-31', 60, 120)).toBe('2026-03-31')
    expect(duracionMinutos(lance({ horaIni: 23 * 60, fechaFin: '2026-03-03', horaFin: 60 }))).toBe(120)
  })

  it('BR-LAN-014: cuadrícula estadística', () => {
    const p = (lat: number, latM: number, lon: number, lonM: number) => ({
      latitud: { grados: lat, minutosX100: latM * 100 },
      longitud: { grados: lon, minutosX100: lonM * 100 }
    })
    expect(cuadricula(p(35, 25, 55, 40))).toEqual({ codigo: '3555.1', valida: true })
    expect(cuadricula(p(45, 10, 62, 10)).codigo).toBe('4562.2')
    expect(cuadricula(p(45, 40, 62, 40)).codigo).toBe('4562.3')
    expect(cuadricula(p(45, 40, 62, 10)).codigo).toBe('4562.4')
    expect(cuadricula(p(34, 0, 52, 0)).valida).toBe(false)
  })

  it('un lance correcto no tiene hallazgos', () => {
    const anterior = lance({ nroLance: 1, horaIni: 3 * 60, horaFin: 6 * 60, gradosLatFin: 45, minutosLatFinX100: 500 })
    expect(validarLance(lance(), { anterior, artesMarea: ['1', '2'], otrosNumeros: [1] })).toEqual([])
  })

  it('BR-LAN-001, 002, 005, 007, 015 y 016', () => {
    const anterior = lance({ nroLance: 1, horaIni: 6 * 60, horaFin: 9 * 60 })
    const h = codigos(
      validarLance(lance({ nroLance: 3, horaFin: 7 * 60, arteId: '5', estadoTiempoCodigo: 0, estadoMarCodigo: 13 }), {
        anterior, artesMarea: ['1'], otrosNumeros: [1, 3]
      })
    )
    expect(h).toEqual(expect.arrayContaining(['BR-LAN-001', 'BR-LAN-002', 'BR-LAN-005', 'BR-LAN-007', 'BR-LAN-015', 'BR-LAN-016']))
  })

  it('BR-LAN-011: velocidad imposible desde el lance anterior', () => {
    const anterior = lance({ nroLance: 1, horaIni: 5 * 60, horaFin: 7 * 60 + 30, gradosLatFin: 40, minutosLatFinX100: 0 })
    expect(codigos(validarLance(lance(), { anterior }))).toEqual(['BR-LAN-011'])
  })

  it('BR-LAN-006, 008, 009, 010 y 013', () => {
    expect(codigos(validarLance(lance({ horaIni: 0, horaFin: 13 * 60 })))).toEqual(['BR-LAN-006'])
    expect(codigos(validarLance(lance({ gradosLatIni: 0, minutosLatIniX100: 0, gradosLonIni: 0, minutosLonIniX100: 0 })))).toContain('BR-LAN-009')
    expect(codigos(validarLance(lance({ gradosLatFin: 70 })))).toContain('BR-LAN-008')
    expect(codigos(validarLance(lance({ gradosLatFin: 47 })))).toEqual(['BR-LAN-010'])
    expect(codigos(validarLance(lance({ presionX10: 8000, temperaturaAireX10: 500 })))).toEqual(['BR-LAN-013', 'BR-LAN-013'])
  })
})

describe('arrastre', () => {
  it('BR-ARR-003 y 004: distancia por tres métodos y área barrida', () => {
    const l = lance()
    expect(distanciaArrastre('gps', l, {}, 9.5)).toBe(9.5)
    expect(distanciaArrastre('velocidad', l, { velocidadX10: 38 })).toBe(11.4)
    expect(distanciaArrastre('posiciones', l, {})).toBeCloseTo(15, 0)
    expect(areaBarridaM2(10, 250)).toBe(463_000)
    expect(areaBarridaM2(null, 250)).toBeNull()
  })

  it('BR-ARR-001 y 002: profundidades', () => {
    expect(validarArrastre(lance({ profundidadIniX10: 1000, profundidadFinX10: 1200 }))).toEqual([])
    expect(codigos(validarArrastre(lance({ profundidadIniX10: 25000, profundidadFinX10: 1000 })))).toContain('BR-ARR-001')
    expect(codigos(validarArrastre(lance({ profundidadIniX10: 600, profundidadFinX10: 2000 })))).toEqual(['BR-ARR-002'])
  })
})

describe('lance: coherencia de los datos (advertencias)', () => {
  // lance(): 15 mn al sur en 3 h, a 5 kn de velocidad entre posiciones
  it('BR-ARR-007: velocidad de arrastre fuera de 3–6 kn', () => {
    expect(validarArrastre(lance(), { velocidadX10: 50 })).toEqual([])
    expect(codigos(validarArrastre(lance(), { velocidadX10: 25 }))).toContain('BR-ARR-007')
    // 15 mn en 6 h: 2,5 kn entre posiciones
    expect(codigos(validarArrastre(lance({ horaFin: 14 * 60 })))).toEqual(['BR-ARR-007'])
  })

  it('BR-ARR-008: la velocidad informada y la de las posiciones difieren más del 20 %', () => {
    expect(validarArrastre(lance(), { velocidadX10: 45 })).toEqual([])
    expect(codigos(validarArrastre(lance(), { velocidadX10: 40 }))).toEqual(['BR-ARR-008'])
  })

  it('BR-ARR-009: rumbo informado contra el de las posiciones', () => {
    expect(diferenciaRumbo(350, 10)).toBe(20)
    // Hacia el sur: 180°
    expect(validarArrastre(lance({ rumboGrados: 200 }))).toEqual([])
    expect(codigos(validarArrastre(lance({ rumboGrados: 115 })))).toEqual(['BR-ARR-009'])
    // Sin posiciones no se compara
    expect(validarArrastre(lance({ rumboGrados: 115, gradosLatFin: null, gradosLonFin: null }))).toEqual([])
  })

  it('BR-ARR-010 y 011: profundidad del arte y cable', () => {
    const l = lance({ profundidadIniX10: 880, profundidadFinX10: 1100 })
    expect(validarArrastre(l, { profundidadArteX10: 1050, cableFiladoM: 400 })).toEqual([])
    expect(codigos(validarArrastre(l, { profundidadArteX10: 1200 }))).toEqual(['BR-ARR-010'])
    expect(codigos(validarArrastre(l, { cableFiladoM: 100 }))).toEqual(['BR-ARR-011'])
  })

  it('BR-LAN-018: viento y estado del mar (Beaufort)', () => {
    expect([0.5, 3, 14, 27.5, 70].map(beaufort)).toEqual([0, 1, 4, 6, 12])
    expect([0, 1, 3, 11, 12].map(rangoBeaufort)).toEqual(['menos de 1 kn', '1–3 kn', '7–10 kn', '56–63 kn', '64 kn o más'])
    expect(validarLance(lance({ vientoVelocidadX10: 140, estadoMarCodigo: 3 }))).toEqual([])
    expect(codigos(validarLance(lance({ vientoVelocidadX10: 300, estadoMarCodigo: 3 })))).toEqual(['BR-LAN-018'])
    expect(validarLance(lance({ vientoVelocidadX10: 300, estadoMarCodigo: null }))).toEqual([])
  })

  it('BR-LAN-019: el lance termina después del arribo, o en el futuro', () => {
    expect(validarLance(lance(), { arriboEtapa: '2026-03-20', hoy: '2026-12-05' })).toEqual([])
    expect(codigos(validarLance(lance({ fecha: '2026-03-20', horaIni: 23 * 60, fechaFin: '2026-03-21', horaFin: 60 }), { arriboEtapa: '2026-03-20' }))).toEqual(['BR-LAN-019'])
    expect(validarLance(lance({ fecha: '2026-03-20', horaIni: 23 * 60, fechaFin: '2026-03-21', horaFin: 60 }), { arriboEtapa: null })).toEqual([])
    expect(codigos(validarLance(lance(), { hoy: '2026-03-01' }))).toEqual(['BR-LAN-019'])
  })
})

describe('palangre', () => {
  const l = lance({ horaIni: 22 * 60, fechaFin: '2026-03-03', horaFin: 18 * 60, profundidadIniX10: 8000, profundidadFinX10: 9000 })
  const p = { horaFinFilado: 2 * 60, fechaVirado: '2026-03-03', horaIniVirado: 8 * 60, anzuelosTotal: 5000, anzuelosConCarnada: 4800, anzuelosSinCarnada: 200 }

  it('filado que cruza la medianoche, reposo y fecha de captura (BR-PRO-006)', () => {
    expect(reposoMinutos(l, p)).toBe(6 * 60)
    expect(fechaDeCapturaPalangre(l, p)).toBe('2026-03-03')
    expect(validarPalangre(l, p)).toEqual([])
  })

  it('BR-PAL-001 a 006', () => {
    const anterior = lance({ nroLance: 1, fecha: '2026-03-02', horaIni: 0, fechaFin: '2026-03-02', horaFin: 23 * 60 })
    const h = codigos(validarPalangre({ ...l, profundidadIniX10: 200 }, { ...p, horaIniVirado: 60, anzuelosSinCarnada: 100 }, { lance: anterior, palangre: { horaFinFilado: 23 * 60 + 59 } }))
    expect(h).toEqual(expect.arrayContaining(['BR-PAL-001', 'BR-PAL-002', 'BR-PAL-003', 'BR-PAL-004', 'BR-PAL-006']))
    expect(codigos(validarPalangre(l, { ...p, anzuelosTotal: 0 }))).toEqual(['BR-PAL-005'])
    expect(validarPalangre(l, { ...p, fechaVirado: null }).map((x) => x.campo)).toContain('fechaVirado')
  })
})

it('BR-PLG: nombre único, palangre elegido y largo según los tramos', () => {
  expect(codigos(validarPalangreMarea({ nombre: ' fondo ' }, ['Fondo']))).toEqual(['BR-PLG-001'])
  expect(codigos(validarPalangreDelLance({}, null))).toEqual(['BR-PLG-002'])
  expect(codigos(validarPalangreDelLance({ tramosLineaMadre: 10, largoLineaMadreM: 7000 }, { largoTramoM: 750 }))).toEqual(['BR-PLG-004'])
  expect(validarPalangreDelLance({ tramosLineaMadre: 10, largoLineaMadreM: 7000 }, {})).toEqual([])
})

it('BR-PAL-009 a 011: distancias del palangre', () => {
  const pos = (lat: number, lon: number) => ({ lat: lat * 100, lon: lon * 100 })
  const lance = (ini: number, finF: number, iniV: number, finV: number, lon = 55): [DatosLance, Parameters<typeof validarPalangre>[1]] => {
    const [a, b, c, d] = [pos(ini, 0), pos(finF, 0), pos(iniV, 0), pos(finV, 0)]
    return [
      { nroLance: 1, fecha: '2026-05-27', horaIni: 60, fechaFin: '2026-05-28', horaFin: 900, gradosLatIni: 39, minutosLatIniX100: a.lat, gradosLonIni: 55, minutosLonIniX100: 0,
        gradosLatFin: 39, minutosLatFinX100: d.lat, gradosLonFin: 55, minutosLonFinX100: 0 },
      { horaFinFilado: 120, fechaVirado: '2026-05-28', horaIniVirado: 600, anzuelosTotal: 100, gradosLatFinFilado: 39, minutosLatFinFiladoX100: b.lat, gradosLonFinFilado: lon,
        minutosLonFinFiladoX100: 0, gradosLatIniVirado: 39, minutosLatIniViradoX100: c.lat, gradosLonIniVirado: 55, minutosLonIniViradoX100: 0 }
    ]
  }
  const distancias = (x: ReturnType<typeof lance>) => codigos(validarPalangre(...x)).filter((c) => /BR-PAL-0(09|1)/.test(c))
  // Virado en el mismo sentido o en el contrario
  expect(distancias(lance(10, 15, 10, 15))).toEqual([])
  expect(distancias(lance(10, 15, 15, 10))).toEqual([])
  expect(distancias(lance(10, 15, 30, 35))).toEqual(['BR-PAL-010'])
  // Un grado de longitud mal escrito
  expect(distancias(lance(10, 15, 10, 15, 44))).toEqual(['BR-PAL-009', 'BR-PAL-010'])
})
