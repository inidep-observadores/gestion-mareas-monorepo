// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Cálculos del Parte Diario de observadores (planilla Excel del INIDEP): modas, rangos de talla,
// juveniles y la posición en seis dígitos. Funciones puras; el armado del archivo está en la app.

import { TALLA_JUVENIL_CM } from './juveniles'

/** Merluza común (Merluccius hubbsi): la que lleva columnas propias en el parte */
export const CODIGO_MERLUZA = '7210040101'
/** Los ejemplares de merluza menores que esta talla (cm) cuentan como juveniles (%JUVM) */
export const TALLA_JUVENIL_MERLUZA_CM = TALLA_JUVENIL_CM[CODIGO_MERLUZA]!

/** Posición en seis dígitos «ggmmcc» (grados, minutos y centésimas de minuto), sin signos ni separadores. */
export const posicionSeisDigitos = (grados: number | null | undefined, minutosX100: number | null | undefined): number | null =>
  grados == null || minutosX100 == null ? null : grados * 10_000 + minutosX100

/** Talla de una muestra pasada a la unidad pedida (las tallas se guardan por diez: 12,5 cm = 125). */
export function tallaEn(tallaX10: number, desde: 'cm' | 'mm', hasta: 'cm' | 'mm'): number {
  if (desde === hasta) return tallaX10 / 10
  return desde === 'cm' ? tallaX10 : tallaX10 / 100
}

export interface FrecuenciaParte {
  tallaX10: number
  machos: number
  hembras: number
  indeterminados: number
}
export interface MuestraParte {
  unidadTalla: 'cm' | 'mm'
  frecuencias: FrecuenciaParte[]
}
export interface TallaUnida {
  talla: number
  machos: number
  hembras: number
  indeterminados: number
}

/** Une las frecuencias de varias muestras en una sola escala, la de `unidad`. */
export function unirFrecuencias(muestras: MuestraParte[], unidad: 'cm' | 'mm'): TallaUnida[] {
  const porTalla = new Map<number, TallaUnida>()
  for (const m of muestras) {
    for (const f of m.frecuencias) {
      const talla = tallaEn(f.tallaX10, m.unidadTalla, unidad)
      const t = porTalla.get(talla) ?? { talla, machos: 0, hembras: 0, indeterminados: 0 }
      t.machos += f.machos
      t.hembras += f.hembras
      t.indeterminados += f.indeterminados
      porTalla.set(talla, t)
    }
  }
  return [...porTalla.values()].toSorted((a, b) => a.talla - b.talla)
}

const total = (t: TallaUnida) => t.machos + t.hembras + t.indeterminados

/** Tallas más frecuentes del campo (empates incluidos, de menor a mayor); vacío si no hay ejemplares. */
export function modas(tallas: TallaUnida[], campo: 'machos' | 'hembras' | 'todos'): number[] {
  const cuenta = (t: TallaUnida) => (campo === 'todos' ? total(t) : t[campo])
  const mayor = Math.max(0, ...tallas.map(cuenta))
  return mayor > 0 ? tallas.filter((t) => cuenta(t) === mayor).map((t) => t.talla) : []
}

/** «45» o, con más de una moda, «45/47» (el parte las separa con una barra). */
export const textoModas = (valores: number[]): string | null => (valores.length ? valores.join('/') : null)

export function rango(tallas: TallaUnida[]): { minima: number; maxima: number } | null {
  const con = tallas.filter((t) => total(t) > 0)
  return con.length ? { minima: con[0]!.talla, maxima: con[con.length - 1]!.talla } : null
}

export const ejemplaresUnidos = (tallas: TallaUnida[]): number => tallas.reduce((s, t) => s + total(t), 0)

/** Fracción (0..1) de ejemplares menores que la talla juvenil; null sin ejemplares. Tallas en cm. */
export function fraccionJuveniles(tallasCm: TallaUnida[], limiteCm = TALLA_JUVENIL_MERLUZA_CM): number | null {
  const todos = ejemplaresUnidos(tallasCm)
  if (!todos) return null
  return tallasCm.filter((t) => t.talla < limiteCm).reduce((s, t) => s + total(t), 0) / todos
}

/** Categorías de la columna del congelador del parte; las demás van a las observaciones. */
export const CATEGORIAS_PARTE = ['L1', 'L2', 'L3', 'L4', 'C1', 'C2', 'CR', 'CM'] as const
