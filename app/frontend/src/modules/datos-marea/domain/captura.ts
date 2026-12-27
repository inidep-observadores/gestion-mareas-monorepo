// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
import { advertencia, error, type Hallazgo, num, repetidos } from './validacion'

/** Método de estimación de la captura de la especie (`ItemCaptura.tipoDatoCaptura`). */
export const TipoDatoCaptura = { kg: 0, porcentaje: 1, muestra: 2 } as const
/** Método del descarte de la especie (`ItemCaptura.tipoDatoDescarte`). */
export const TipoDatoDescarte = { kg: 0, porcentaje: 1 } as const

export interface DatoCaptura {
  especieId: string
  tipoDatoCaptura: number
  /** kg ×100 o % ×100, según el método */
  datoCapturaX100: number
  tipoDatoDescarte: number
  datoDescarteX100: number
  /** Número de individuos (en palangre, las piezas); opcional, para la captura incidental (BR-CAP-011) */
  piezas?: number | null
}

/**
 * BR-CAP-011: especies que piden el número de individuos (captura incidental de animales grandes), por el
 * comienzo de su código INIDEP, que sigue la taxonomía. Las demás lo pueden cargar igual, si hace falta.
 */
export const GRUPOS_CON_INDIVIDUOS: { prefijo: string; grupo: string }[] = [
  { prefijo: '75', grupo: 'Tortugas' },
  { prefijo: '76', grupo: 'Aves' },
  { prefijo: '77', grupo: 'Mamíferos marinos' },
  { prefijo: '7101', grupo: 'Tiburón gris (Hexanchus)' },
  { prefijo: '710203', grupo: 'Tiburón dormilón (Somniosus)' },
  { prefijo: '7103', grupo: 'Tiburón de hebillas (Echinorhinus)' },
  { prefijo: '7105', grupo: 'Lamniformes: escalandrún, zorros, peregrino, sardinero, mako, blanco' },
  { prefijo: '710603', grupo: 'Tiburón azul, bacota, Carcharhinus y hocicudos' },
  { prefijo: '710604', grupo: 'Peces martillo' },
  { prefijo: '711001', grupo: 'Pez sierra' },
  { prefijo: '7112030401', grupo: 'Manta (Manta)' },
  { prefijo: '711204', grupo: 'Mantas (Mobula)' }
]

export const pideIndividuos = (codigoInidep: string | undefined): boolean =>
  !!codigoInidep && GRUPOS_CON_INDIVIDUOS.some((g) => codigoInidep.startsWith(g.prefijo))

/** Peso medio por individuo, en gramos; null si falta la captura o los individuos. */
export const pesoPorIndividuoG = (capturaG: number | null | undefined, piezas: number | null | undefined): number | null =>
  capturaG == null || !piezas || piezas <= 0 ? null : Math.round(capturaG / piezas)

export interface CapturaCalculada {
  /** Captura de la especie en gramos; null si no se puede calcular (BR-CAP-005) */
  capturaG: number | null
  /** Peso de la muestra (solo método "muestra") */
  muestraG: number
  /** Peso no muestreado (métodos kg y %) */
  noMuestreadoG: number
  descarteG: number | null
  /** Descarte como % de la captura de la especie, ×100 */
  descartePorcentajeX100: number | null
}

export interface CapturasDelLance {
  items: CapturaCalculada[]
  /** Σ capturas calculadas; null si alguna no se pudo calcular */
  capturaG: number | null
  descarteG: number | null
}

const kgX100AGramos = (x: number) => x * 10

/**
 * BR-CAP-004 (`docs/pantalla-lance.md` §2). C = captura total del lance. Peso total: el dato; porcentaje: dato × C;
 * peso de muestra: lo que no se pesó ni se estimó en % (C − Σ no muestreado) se reparte entre las especies
 * muestreadas en proporción a su peso en la muestra.
 */
export function calcularCapturas(items: DatoCaptura[], capturaTotalG: number | null | undefined): CapturasDelLance {
  const c = capturaTotalG ?? 0
  const parcial = items.map((it) => {
    if (it.tipoDatoCaptura === TipoDatoCaptura.kg) {
      const g = kgX100AGramos(it.datoCapturaX100)
      return { capturaG: g as number | null, muestraG: 0, noMuestreadoG: g }
    }
    if (it.tipoDatoCaptura === TipoDatoCaptura.porcentaje) {
      const g = c > 0 ? Math.round((c * it.datoCapturaX100) / 10_000) : null
      return { capturaG: g, muestraG: 0, noMuestreadoG: g ?? 0 }
    }
    return { capturaG: null, muestraG: kgX100AGramos(it.datoCapturaX100), noMuestreadoG: 0 }
  })
  const sumaMuestra = parcial.reduce((s, p) => s + p.muestraG, 0)
  const sumaNoMuestreado = parcial.reduce((s, p) => s + p.noMuestreadoG, 0)
  const resto = c - sumaNoMuestreado

  const calculados: CapturaCalculada[] = items.map((it, i) => {
    const p = parcial[i]!
    let capturaG = p.capturaG
    if (it.tipoDatoCaptura === TipoDatoCaptura.muestra) {
      capturaG = c > 0 && sumaMuestra > 0 ? Math.max(0, Math.round((resto * p.muestraG) / sumaMuestra)) : null
    }
    let descarteG: number | null = null
    let descartePorcentajeX100: number | null = null
    if (it.tipoDatoDescarte === TipoDatoDescarte.kg) {
      descarteG = kgX100AGramos(it.datoDescarteX100)
      descartePorcentajeX100 = capturaG ? Math.round((descarteG * 10_000) / capturaG) : null
    } else {
      descartePorcentajeX100 = it.datoDescarteX100
      descarteG = capturaG === null ? null : Math.round((capturaG * it.datoDescarteX100) / 10_000)
    }
    return { capturaG, muestraG: p.muestraG, noMuestreadoG: p.noMuestreadoG, descarteG, descartePorcentajeX100 }
  })

  const sumar = (valores: (number | null)[]) =>
    valores.some((v) => v === null) ? null : valores.reduce<number>((s, v) => s + (v ?? 0), 0)
  return {
    items: calculados,
    capturaG: sumar(calculados.map((x) => x.capturaG)),
    descarteG: sumar(calculados.map((x) => x.descarteG))
  }
}

export interface ContextoCaptura {
  capturaTotalG: number | null | undefined
  tipoArte: string
  /** Nombre de la especie, para que el mensaje diga cuál es (sin él: «la especie N»). */
  nombreEspecie?: (especieId: string) => string | undefined
  /** Número de renglón de la grilla de cada ítem (sin él, el orden de la lista: 1, 2, 3…). */
  renglones?: number[]
  /** Código INIDEP de la especie, para saber cuáles piden individuos (BR-CAP-011). */
  codigoEspecie?: (especieId: string) => string | undefined
}

/** «1 y 3», «1, 3 y 4». */
const enumerar = (n: number[]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : String(n[0] ?? ''))

/** BR-CAP-002 a BR-CAP-010 sobre la lista de especies de un lance. */
/**
 * BR-CAP-002: cada especie una sola vez en el lance. Recibe las especies de los renglones (también los
 * que todavía no tienen dato); el campo es `especie-N` (base 0) del segundo renglón, para marcarlo en la grilla.
 */
export function validarEspeciesRepetidas(
  especies: string[], { nombreEspecie, renglones }: Pick<ContextoCaptura, 'nombreEspecie' | 'renglones'> = {}
): Hallazgo[] {
  const renglon = (i: number) => renglones?.[i] ?? i + 1
  return repetidos(especies).map((especieId) => {
    const donde = especies.flatMap((id, i) => (id === especieId ? [renglon(i)] : []))
    const n = nombreEspecie?.(especieId) ?? 'Una especie'
    return error('BR-CAP-002', `${n} está cargada ${donde.length} veces: especies ${enumerar(donde)}. Deje una sola`, `especie-${donde[1]! - 1}`)
  })
}

export function validarCapturas(
  items: DatoCaptura[], { capturaTotalG, tipoArte, nombreEspecie, renglones, codigoEspecie }: ContextoCaptura
): Hallazgo[] {
  const h: Hallazgo[] = []
  const c = capturaTotalG ?? 0
  const renglon = (i: number) => renglones?.[i] ?? i + 1
  const nombre = (i: number) => {
    const n = nombreEspecie?.(items[i]!.especieId)
    return n ? `${n} (especie ${renglon(i)})` : `la especie ${renglon(i)}`
  }

  h.push(...validarEspeciesRepetidas(items.map((i) => i.especieId), { nombreEspecie, renglones }))
  if (c > 0 && !items.length) h.push(advertencia('BR-CAP-003', 'El lance tiene captura pero ninguna especie'))
  if (!c && items.length) h.push(advertencia('BR-CAP-003', 'Hay especies cargadas pero la captura total del lance es 0', 'capturaTotalG'))

  const usaCalculo = items.some((i) => i.tipoDatoCaptura !== TipoDatoCaptura.kg)
  if (usaCalculo && !c)
    h.push(advertencia('BR-CAP-005', 'Sin captura total del lance no se pueden calcular las especies cargadas por % o por muestra', 'capturaTotalG'))
  const conMuestra = items.filter((i) => i.tipoDatoCaptura === TipoDatoCaptura.muestra)
  if (conMuestra.length && conMuestra.every((i) => i.datoCapturaX100 <= 0))
    h.push(advertencia('BR-CAP-005', 'La suma de los pesos de muestra es 0: no se puede repartir la captura'))

  const sumaPorcentajes = items.filter((i) => i.tipoDatoCaptura === TipoDatoCaptura.porcentaje).reduce((s, i) => s + i.datoCapturaX100, 0)
  if (sumaPorcentajes > 10_000)
    h.push(error('BR-CAP-009', `Los porcentajes de las especies suman ${String(sumaPorcentajes / 100).replace('.', ',')} %: no pueden pasar de 100 %`))

  if (tipoArte === 'palangre' && items.some((i) => i.tipoDatoDescarte !== TipoDatoDescarte.kg))
    h.push(error('BR-CAP-010', 'En palangre el descarte se carga en kg', 'tipoDatoDescarte'))

  items.forEach((it, i) => {
    if (it.piezas != null && it.piezas < 1)
      h.push(error('BR-CAP-011', `El número de individuos de ${nombre(i)} es ${it.piezas}; debe ser 1 o más`, `individuos-${renglon(i) - 1}`))
    else if (it.piezas == null && pideIndividuos(codigoEspecie?.(it.especieId)))
      h.push(advertencia('BR-CAP-011', `Falta el número de individuos de ${nombre(i)}`, `individuos-${renglon(i) - 1}`))
  })

  const calculo = calcularCapturas(items, capturaTotalG)
  calculo.items.forEach((it, i) => {
    if (it.descarteG !== null && it.capturaG !== null && it.descarteG > it.capturaG)
      h.push(error('BR-CAP-007', `El descarte de ${nombre(i)} supera su captura: ${num(it.descarteG / 1000)} kg de descarte y ${num(it.capturaG / 1000)} kg de captura`, `descarte-${renglon(i) - 1}`))
  })
  if (c > 0 && items.length && calculo.capturaG !== null && Math.abs(calculo.capturaG - c) > Math.max(items.length, 1))
    h.push(advertencia('BR-CAP-006', `La suma de las capturas por especie (${num(calculo.capturaG / 1000)} kg) no coincide con la captura total del lance (${num(c / 1000)} kg)`, 'capturaTotalG'))
  if (calculo.descarteG !== null && calculo.descarteG > Math.max(c, calculo.capturaG ?? 0))
    h.push(error('BR-CAP-008', `El descarte total (${num(calculo.descarteG / 1000)} kg) supera la captura total (${num(Math.max(c, calculo.capturaG ?? 0) / 1000)} kg)`, 'descarteTotalG'))
  return h
}
