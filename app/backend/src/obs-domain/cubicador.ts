// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Cubicador de pozos (BR-CUB): reglas del dibujo 3D de un pozo y del factor de captura del buque. El cálculo del volumen
// (CSG) lo hace el paquete `@obs2027/cubicador`; acá solo se validan los datos y se pasa el volumen a toneladas.
import { advertencia, error, type Hallazgo, num } from './validacion'

type N = number | null | undefined

export const FIGURAS_POZO = [
  'caja', 'cuna_irregular', 'cuna_regular', 'trapezoide', 'trapezoide_conico_1', 'trapezoide_conico_2', 'cilindro', 'tronco_cono', 'elipsoide', 'piramidal'
] as const
export const OPERACIONES_POZO = ['UNION', 'SUBSTRACCION'] as const
/** Piezas por pozo: más no se leen ni se calculan en un tiempo razonable. */
export const MAX_PIEZAS_POZO = 60
/** Factor de captura por omisión del Cubicador (kg de pescado por m³ de pozo). */
export const FACTOR_CAPTURA_X100_POR_OMISION = 80_000

/** BR-CUB-001: el factor de captura (kg/m³ ×100) es mayor que 0; más de 1500 kg/m³ no es creíble para pescado estibado. */
export function validarFactorCaptura(factorX100: N): Hallazgo[] {
  if (factorX100 == null) return []
  if (!Number.isInteger(factorX100) || factorX100 <= 0) return [error('BR-CUB-001', `El factor de captura cargado es ${num(factorX100 / 100)} kg/m³; debe ser mayor que 0`, 'factorCapturaKgM3X100')]
  if (factorX100 > 150_000) return [advertencia('BR-CUB-001', `El factor de captura (${num(factorX100 / 100_000)} t/m³) supera 1,5 t/m³: revise el dato`, 'factorCapturaKgM3X100')]
  return []
}

export interface DatosPieza {
  nombre: string
  tipoFigura: string
  operacion: string
  [medida: string]: unknown
}

const MEDIDAS = ['largo', 'ancho', 'alto', 'baseA', 'baseB', 'diametroD', 'diametroDMenor', 'desvioLargo', 'desvioAncho', 'posX', 'posY', 'posZ', 'rotX', 'rotY', 'rotZ'] as const

/** BR-CUB-002: la pieza es de una figura conocida, es suma o resta, y todas sus medidas son números. */
export function validarPieza(p: DatosPieza): Hallazgo[] {
  const h: Hallazgo[] = []
  if (!(FIGURAS_POZO as readonly string[]).includes(p.tipoFigura)) h.push(error('BR-CUB-002', `Figura desconocida: ${p.tipoFigura}`, 'tipoFigura'))
  if (!(OPERACIONES_POZO as readonly string[]).includes(p.operacion)) h.push(error('BR-CUB-002', 'La pieza suma (UNION) o resta (SUBSTRACCION)', 'operacion'))
  for (const m of MEDIDAS) {
    const v = p[m]
    if (typeof v !== 'number' || !Number.isFinite(v)) h.push(error('BR-CUB-002', `La medida ${m} no es un número`, m))
  }
  for (const m of ['largo', 'ancho', 'alto', 'baseA', 'baseB', 'diametroD', 'diametroDMenor'] as const)
    if (typeof p[m] === 'number' && (p[m] as number) < 0) h.push(error('BR-CUB-002', `La medida ${m} es ${num(p[m] as number)}; no puede ser negativa`, m))
  return h
}

/** BR-CUB-003: hasta 60 piezas por pozo y un volumen que no sea negativo. */
export function validarDibujo(piezas: DatosPieza[], volumenM3: number): Hallazgo[] {
  const h = piezas.flatMap(validarPieza)
  if (piezas.length > MAX_PIEZAS_POZO) h.push(error('BR-CUB-003', `Un pozo admite hasta ${MAX_PIEZAS_POZO} piezas`, 'piezas'))
  if (!Number.isFinite(volumenM3) || volumenM3 < 0) h.push(error('BR-CUB-003', `El volumen del pozo (${num(volumenM3)} m³) no es válido`, 'volumenM3'))
  return h
}

/** Volumen del dibujo (m³) al entero de la planilla: m³ ×100. */
export const cubicajeX100DeVolumen = (volumenM3: number) => Math.round(volumenM3 * 100)

/** Toneladas ×10 que entran en un pozo: cubicaje (m³ ×100) × factor (kg/m³ ×100) ÷ 10⁶. null si falta el factor o el cubicaje. */
export function toneladasX10DePozo(cubicajeM3X100: N, factorKgM3X100: N): number | null {
  if (cubicajeM3X100 == null || factorKgM3X100 == null || !(cubicajeM3X100 > 0) || !(factorKgM3X100 > 0)) return null
  return Math.round((cubicajeM3X100 * factorKgM3X100) / 1_000_000)
}
