// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
import { error, fechaTexto, type Hallazgo, num, repetidos } from './validacion'

export const TIPOS_ARTE = ['arrastre', 'palangre', 'poteras'] as const
export type TipoArte = (typeof TIPOS_ARTE)[number]

export const TIPOS_BUQUE = ['congelador', 'fresquero'] as const
export type TipoBuque = (typeof TIPOS_BUQUE)[number]

export interface DatosMarea {
  anioInidep: number
  numeroInidep: number
  buqueId?: string | null
  tipoArte: string
  tipoBuque: string
  /** Quien observa la marea (obligatorio) */
  observador?: string
  /** Peso promedio del cajón en gramos (solo fresqueros) */
  pesoCajonG?: number | null
  fechaInicio: string
  fechaFin?: string | null
}

export interface DatosEtapa {
  numero: number
  fechaZarpada: string
  fechaArribo?: string | null
}

export interface ContextoMarea {
  /** (año, número) de las demás mareas, para la unicidad */
  otrasMareas?: { anioInidep: number; numeroInidep: number }[]
  /** Artes de la marea con su tipo */
  artes?: { id: string; tipo: string }[]
  /** Artes que ya usan los lances de la marea */
  artesUsadas?: string[]
  /** La marea ya tiene lances (el tipo de arte queda fijo) */
  tieneLances?: boolean
  /** Tipo de arte guardado, para saber si se intenta cambiar */
  tipoArteGuardado?: string
}

/** BR-MAR-001 a 004, 009, 010 y 012 a 014. */
export function validarMarea(m: DatosMarea, ctx: ContextoMarea = {}): Hallazgo[] {
  const h: Hallazgo[] = []
  if (!(m.anioInidep >= 2000 && m.anioInidep <= 2100)) h.push(error('BR-MAR-001', `El año INIDEP cargado es ${m.anioInidep}; debe ser de 2000 a 2100`, 'anioInidep'))
  if (!(m.numeroInidep > 0)) h.push(error('BR-MAR-002', `El número INIDEP cargado es ${m.numeroInidep}; debe ser mayor que 0`, 'numeroInidep'))
  else if (ctx.otrasMareas?.some((o) => o.anioInidep === m.anioInidep && o.numeroInidep === m.numeroInidep))
    h.push(error('BR-MAR-002', `Ya existe la marea ${m.numeroInidep}/${m.anioInidep}`, 'numeroInidep'))
  if (m.buqueId == null) h.push(error('BR-MAR-003', 'Falta el buque', 'buqueId'))
  if (!m.fechaInicio) h.push(error('BR-MAR-004', 'Falta la fecha de inicio', 'fechaInicio'))
  else if (m.fechaFin && m.fechaFin < m.fechaInicio) h.push(error('BR-MAR-004', `La fecha de fin (${fechaTexto(m.fechaFin)}) es anterior a la de inicio (${fechaTexto(m.fechaInicio)})`, 'fechaFin'))

  if (!TIPOS_ARTE.includes(m.tipoArte as TipoArte)) h.push(error('BR-MAR-010', `El tipo de arte cargado es «${m.tipoArte}»; debe ser arrastre, palangre o poteras`, 'tipoArte'))
  else if (ctx.tieneLances && ctx.tipoArteGuardado && ctx.tipoArteGuardado !== m.tipoArte)
    h.push(error('BR-MAR-010', 'No se puede cambiar el tipo de arte de una marea que ya tiene lances', 'tipoArte'))

  if (!m.observador?.trim()) h.push(error('BR-MAR-014', 'Falta el observador', 'observador'))
  if (!TIPOS_BUQUE.includes(m.tipoBuque as TipoBuque)) h.push(error('BR-MAR-012', 'Indique si el buque es congelador o fresquero', 'tipoBuque'))
  else if (m.pesoCajonG != null && m.pesoCajonG > 100_000) h.push(error('BR-MAR-013', `El peso del cajón cargado es ${num(m.pesoCajonG / 1000)} kg; no puede superar 100 kg`, 'pesoCajonG'))

  if (ctx.artes) {
    if (!ctx.artes.length) h.push(error('BR-MAR-009', 'La marea debe tener al menos un arte de pesca', 'artes'))
    if (ctx.artes.some((a) => a.tipo !== m.tipoArte))
      h.push(error('BR-MAR-010', `Todas las artes de la marea deben ser de ${m.tipoArte}`, 'artes'))
    const ids = new Set(ctx.artes.map((a) => a.id))
    if (ctx.artesUsadas?.some((id) => !ids.has(id)))
      h.push(error('BR-MAR-009', 'No se puede quitar un arte que ya usa algún lance', 'artes'))
  }
  return h
}

const rango = (desde: string, hasta?: string | null) => `${fechaTexto(desde)} a ${hasta ? fechaTexto(hasta) : 'sin arribo'}`

/** BR-MAR-005 y 006: cada etapa y el conjunto, dentro de la marea. */
export function validarEtapas(m: DatosMarea, etapas: DatosEtapa[]): Hallazgo[] {
  const h: Hallazgo[] = []
  if (repetidos(etapas.map((e) => e.numero)).length) h.push(error('BR-MAR-005', 'Hay números de etapa repetidos', 'numero'))
  for (const e of etapas) {
    if (!e.fechaZarpada) h.push(error('BR-MAR-005', `Falta la fecha de zarpada de la etapa ${e.numero}`, 'fechaZarpada'))
    else if (e.fechaArribo && e.fechaArribo < e.fechaZarpada)
      h.push(error('BR-MAR-005', `En la etapa ${e.numero} el arribo (${fechaTexto(e.fechaArribo)}) es anterior a la zarpada (${fechaTexto(e.fechaZarpada)})`, 'fechaArribo'))
    if (e.fechaZarpada && (e.fechaZarpada < m.fechaInicio || (m.fechaFin && (e.fechaArribo ?? e.fechaZarpada) > m.fechaFin)))
      h.push(error('BR-MAR-006', `La etapa ${e.numero} (${rango(e.fechaZarpada, e.fechaArribo)}) queda fuera de las fechas de la marea (${rango(m.fechaInicio, m.fechaFin)})`, 'fechaZarpada'))
  }
  const ordenadas = etapas.filter((e) => e.fechaZarpada).toSorted((a, b) => a.fechaZarpada.localeCompare(b.fechaZarpada))
  for (let i = 1; i < ordenadas.length; i++) {
    const previa = ordenadas[i - 1]!
    if (!previa.fechaArribo || ordenadas[i]!.fechaZarpada < previa.fechaArribo)
      h.push(error('BR-MAR-006', `Las etapas ${previa.numero} (${rango(previa.fechaZarpada, previa.fechaArribo)}) y ${ordenadas[i]!.numero} (${rango(ordenadas[i]!.fechaZarpada, ordenadas[i]!.fechaArribo)}) se superponen`, 'fechaZarpada'))
  }
  return h
}

/** BR-MAR-007: para cerrar la marea, todas las etapas deben tener arribo. */
export function validarCierre(etapas: DatosEtapa[]): Hallazgo[] {
  return etapas
    .filter((e) => !e.fechaArribo)
    .map((e) => error('BR-MAR-007', `La etapa ${e.numero} no tiene fecha de arribo`, 'fechaArribo'))
}

/** BR-MAR-008: lances, muestras y producción con fecha dentro de zarpada–arribo de su etapa. */
export function validarFechaEnEtapa(fecha: string, e: DatosEtapa, campo = 'fecha'): Hallazgo[] {
  if (fecha < e.fechaZarpada || (e.fechaArribo && fecha > e.fechaArribo))
    return [error('BR-MAR-008', `La fecha ${fechaTexto(fecha)} queda fuera de la etapa ${e.numero} (${rango(e.fechaZarpada, e.fechaArribo)})`, campo)]
  return []
}
