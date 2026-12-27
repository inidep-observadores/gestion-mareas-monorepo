import { describe, expect, it } from 'vitest'
import {
  capturaCalamarG, diasFaltantesDeEtapa, diasSinRegistro, nombreDeBlock, validarDias, validarEsfuerzoPotera, FRASES_LECTURA, textoLecturaEjemplar, hectocotilizacionPct, pesoBlocksG, pesoMuestraCalamarG, validarBlocksMuestreados,
  validarEjemplarCalamar, validarJornada, validarLancesDelDia, validarMuestraCalamar, validarTallasBlock, validarTiemposLance, finDePotera, fechaDeLaToma,
  validarToma, type EjemplarCalamar
} from '../src/calamar'
import { estadioMaximo } from '../src/muestra'
import { replecionesDe, validarEjemplar } from '../src/submuestra'

const ILLEX = '5702150101'
const MERLUZA = '7210040101'
const codigos = (h: { codigo: string }[]) => h.map((x) => x.codigo)

describe('captura de calamar', () => {
  it('suma la producción a peso vivo, la muestra y el descarte', () => {
    const produccion = [
      { producto: 'ENTERO', pesoG: pesoBlocksG(3600 + 262, 14_000) },
      { producto: 'VAINA', pesoG: 100_000 },
      { producto: 'REJO', pesoG: 50_000 }
    ]
    expect(capturaCalamarG({ produccion: produccion.slice(0, 1) })).toBe(54_068_000)
    // La vaina cuenta doble y el rejo no cuenta
    expect(capturaCalamarG({ produccion, pesoMuestraG: 29_480, descarteProduccionG: 1000 })).toBe(54_068_000 + 200_000 + 29_480 + 1000)
    expect(capturaCalamarG({ produccion: [{ producto: 'VAINA', pesoG: 1000, factorConversionX100: 180 }] })).toBe(1800)
    expect(capturaCalamarG({ produccion: [] })).toBeNull()
  })
})

describe('muestra de calamar', () => {
  const macho: EjemplarCalamar = {
    nroEjemplar: 1, sexo: 1, estadio: 5, largoTotalMm: 250, pesoTotalGX10: 3200, hectocotiloTotalMm: 80, hectocotiloSinVentosasMm: 40
  }
  const hembra: EjemplarCalamar = { nroEjemplar: 2, sexo: 2, estadio: 4, largoTotalMm: 260, pesoTotalGX10: 3500, nidamentalMm: 90 }

  it('acepta ejemplares completos', () => {
    expect(validarEjemplarCalamar(macho)).toEqual([])
    expect(validarEjemplarCalamar(hembra)).toEqual([])
    expect(hectocotilizacionPct(macho)).toBe(50)
  })
  it('no admite medidas del otro sexo ni una porción mayor que el brazo', () => {
    expect(codigos(validarEjemplarCalamar({ ...macho, nidamentalMm: 50 }))).toEqual(['BR-CAL-002'])
    expect(codigos(validarEjemplarCalamar({ ...hembra, hectocotiloTotalMm: 50 }))).toEqual(['BR-CAL-003'])
    expect(codigos(validarEjemplarCalamar({ ...macho, hectocotiloSinVentosasMm: 90 }))).toContain('BR-CAL-004')
    expect(codigos(validarEjemplarCalamar({ nroEjemplar: 3 }))).toEqual(['BR-CAL-001', 'BR-CAL-001', 'BR-CAL-001'])
  })
  it('avisa lo dudoso', () => {
    expect(codigos(validarEjemplarCalamar({ ...hembra, largoTotalMm: 40, pesoTotalGX10: 100 }))).toEqual(['BR-CAL-005', 'BR-CAL-006'])
    expect(codigos(validarEjemplarCalamar({ ...macho, hectocotiloSinVentosasMm: 10 }))).toEqual(['BR-CAL-007'])
    expect(codigos(validarEjemplarCalamar({ ...hembra, nidamentalMm: null }))).toEqual(['BR-CAL-008'])
    expect(validarEjemplarCalamar({ ...hembra, nidamentalMm: null }, { sinMedidasSexuales: true })).toEqual([])
  })
  it('toma el peso medido o la suma y compara', () => {
    const dos = [{ pesoTotalGX10: 3000 }, { pesoTotalGX10: 2000 }]
    expect(pesoMuestraCalamarG(dos)).toBe(500)
    expect(pesoMuestraCalamarG(dos, 520)).toBe(520)
    expect(codigos(validarMuestraCalamar(dos, 700))).toEqual(['BR-CAL-009', 'BR-CAL-010'])
  })
  it('admite entre la balanza y la suma un 1 %, y no menos de 50 g', () => {
    const avisa = (sumaG: number, balanzaG: number) =>
      codigos(validarMuestraCalamar([{ pesoTotalGX10: sumaG * 10 }], balanzaG)).includes('BR-CAL-010')
    expect([avisa(500, 550), avisa(500, 551), avisa(500, 449)]).toEqual([false, true, true])
    expect([avisa(27_040, 26_915), avisa(27_040, 27_310), avisa(27_040, 27_311), avisa(27_040, 26_769)]).toEqual([false, false, true, true])
  })
  it('usa las escalas de la especie', () => {
    expect([estadioMaximo(ILLEX, 1), estadioMaximo(ILLEX, 2), estadioMaximo(MERLUZA, 1)]).toEqual([7, 8, 5])
    expect(replecionesDe(ILLEX).map((r) => r.codigo)).toEqual([0, 1, 2, 3])
    const e = { nroEjemplar: 1, sexo: 1, estadio: 8, replecionGastrica: 9 }
    expect(codigos(validarEjemplar(e, { codigoEspecie: ILLEX }))).toEqual(['BR-SUB-007', 'BR-SUB-010'])
    expect(validarEjemplar({ ...e, sexo: 2, replecionGastrica: 3 }, { codigoEspecie: ILLEX })).toEqual([])
    expect(validarEjemplar({ ...e, estadio: 5 }, { codigoEspecie: MERLUZA })).toEqual([])
  })
})

describe('lances y días de calamar', () => {
  const noche = { fecha: '2027-01-21', horaIni: 21 * 60, fechaFin: '2027-01-22', horaFin: 6 * 60 }

  it('calcula el fin desde el inicio y el tiempo de pesca', () => {
    expect(finDePotera(noche, 9 * 60)).toEqual({ fechaFin: '2027-01-22', horaFin: 6 * 60 })
    expect(finDePotera({ fecha: '2026-12-31', horaIni: 18 * 60 }, 6 * 60)).toEqual({ fechaFin: '2027-01-01', horaFin: 0 })
    expect(finDePotera({ fecha: noche.fecha, horaIni: 8 * 60 }, 90)).toEqual({ fechaFin: noche.fecha, horaFin: 9 * 60 + 30 })
    expect(finDePotera(noche, null)).toEqual({ fechaFin: null, horaFin: null })
  })
  it('pide la hora de inicio y el tiempo de pesca', () => {
    expect(validarTiemposLance(noche, 540)).toEqual([])
    expect(codigos(validarTiemposLance({}, null))).toEqual(['BR-CAL-011', 'BR-CAL-011'])
    expect(codigos(validarTiemposLance(noche, 0))).toEqual(['BR-CAL-011'])
  })
  it('admite la muestra pasada la medianoche', () => {
    expect(validarToma(noche, '2027-01-22', 2 * 60)).toEqual([])
    expect(validarToma(noche, '2027-01-21', 2 * 60)[0]!.nivel).toBe('error')
    expect(validarToma(noche, '2027-01-22', 8 * 60)[0]!.nivel).toBe('advertencia')
    // En poteras la toma cae dentro del lance
    expect(validarToma(noche, '2027-01-22', 8 * 60, true)[0]!.nivel).toBe('error')
    expect([fechaDeLaToma(noche, 23 * 60), fechaDeLaToma(noche, 27)]).toEqual(['2027-01-21', '2027-01-22'])
  })
  it('un lance por día y días sin pesca sin lance', () => {
    expect(codigos(validarLancesDelDia('2027-01-21', ['2027-01-21']))).toEqual(['BR-CAL-013'])
    expect(validarLancesDelDia('2027-01-22', ['2027-01-21'])).toEqual([])
    expect(validarJornada({ fecha: '2027-01-20', nota: 'navegando' }, ['2027-01-21'])).toEqual([])
    expect(codigos(validarJornada({ fecha: '2027-01-21', nota: '?' }, ['2027-01-21']))).toEqual(['BR-CAL-014', 'BR-CAL-014'])
    expect(diasSinRegistro('2027-01-30', '2027-02-02', ['2027-01-31'])).toEqual(['2027-01-30', '2027-02-01', '2027-02-02'])
  })
  it('los días de la etapa faltan hasta el arribo o el último cargado, sin contar los que no llegaron', () => {
    const etapa = { fechaZarpada: '2027-01-20', fechaArribo: '2027-01-25' }
    expect(diasFaltantesDeEtapa(etapa, ['2027-01-20'], '2027-01-22')).toEqual(['2027-01-21', '2027-01-22'])
    expect(diasFaltantesDeEtapa({ ...etapa, fechaArribo: null }, ['2027-01-20', '2027-01-22'], '2027-02-10')).toEqual(['2027-01-21'])
    expect(diasFaltantesDeEtapa({ ...etapa, fechaArribo: null }, [], '2027-02-10')).toEqual(['2027-01-20'])
    expect(diasFaltantesDeEtapa(etapa, [], '2027-01-10')).toEqual([])
    expect(validarDias(['2027-01-21'])[0]!.mensaje).toMatch(/^El 21\/01\/2027/)
  })
  it('avisa las líneas por debajo del fondo', () => {
    const l = { profundidadIniX10: 1000 }
    expect(validarEsfuerzoPotera(l, { profundidadLineaX10: 1000 })).toEqual([])
    expect(codigos(validarEsfuerzoPotera(l, { profundidadLineaX10: 1001 }))).toEqual(['BR-CAL-019'])
    expect(validarEsfuerzoPotera({}, { profundidadLineaX10: 10 })).toEqual([])
    expect(validarEsfuerzoPotera(l, null)).toEqual([])
  })
})

describe('muestreo de blocks', () => {
  it('nombra la clasificación como se lee', () => {
    expect([nombreDeBlock('ENTERO', 'S'), nombreDeBlock('VAINA')]).toEqual(['Entero S', 'Vaina'])
  })
  it('avisa tallas fuera de la clasificación y blocks que faltan', () => {
    expect(validarTallasBlock('S', [18, 22])).toEqual([])
    expect(codigos(validarTallasBlock('s', [17, 23]))).toEqual(['BR-CAL-016'])
    expect(validarTallasBlock('2 por kg', [40])).toEqual([])
    expect(codigos(validarBlocksMuestreados(['ENTERO S', 'ENTERO S', 'ENTERO S', 'ENTERO S', 'ENTERO S', 'VAINA M']))).toEqual(['BR-CAL-017'])
  })
})

describe('lectura en voz alta', () => {
  const hembra = { largoTotalMm: 230, pesoTotalGX10: 3105, sexo: 2, estadio: 4, replecionGastrica: 2, nidamentalMm: 45 }
  const macho = { largoTotalMm: 210, pesoTotalGX10: 2500, sexo: 1, estadio: 5, replecionGastrica: 0, hectocotiloTotalMm: 100, hectocotiloSinVentosasMm: 55 }
  it('dice solo los valores, en el orden de la planilla', () => {
    expect(textoLecturaEjemplar(hembra, [hembra, macho])).toBe('230; 310,5; 2; 4; 2; 45')
    expect(textoLecturaEjemplar(macho, [hembra, macho])).toBe('210; 250; 1; 5; 0; 100; 55')
  })
  it('lo que falta se dice vacío, salvo lo que la muestra no registra', () => {
    expect(textoLecturaEjemplar({ ...hembra, pesoTotalGX10: null, nidamentalMm: null }, [hembra, macho])).toBe('230; vacío; 2; 4; 2')
    const corto = { largoTotalMm: 230, sexo: 2, estadio: 4 }
    expect(textoLecturaEjemplar(corto, [corto])).toBe('230; 2; 4')
    expect(textoLecturaEjemplar({ ...macho, hectocotiloTotalMm: null }, [macho])).toBe('210; 250; 1; 5; 0; vacío; 55')
  })
  it('anuncia el lance al terminar', () => {
    expect(FRASES_LECTURA.fin({ nroLance: 14, fecha: '2026-01-21' })).toBe('Finalizamos el control de la muestra correspondiente al lance número 14, del día 21 de enero de 2026.')
  })
})

describe('ejemplar de sexo indeterminado', () => {
  it('no pide estadío y lo rechaza si viene', () => {
    const e = { nroEjemplar: 1, largoTotalMm: 90, sexo: 3 }
    expect(validarEjemplarCalamar(e)).toEqual([])
    expect(validarEjemplarCalamar({ ...e, estadio: 1 }).map((h) => h.codigo)).toEqual(['BR-CAL-020'])
    expect(textoLecturaEjemplar(e, [e])).toBe('90; 3')
  })
})
