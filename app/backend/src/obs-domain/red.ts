// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Redes de arrastre de la marea (BR-RED): cada buque usa en la marea una o varias redes, cada una con
// su configuración, y cada lance elige una (BR-ARR-005).
import { ARTE_TANGONES } from './artes'
import { advertencia, error, type Hallazgo } from './validacion'

type N = number | null | undefined

/** Tipos de red de la planilla de artes de pesca del programa merluza. */
export const TIPOS_RED = ['media_agua', 'fondo', 'semipelagica', 'otro'] as const
export type TipoRed = (typeof TIPOS_RED)[number]
export const NOMBRE_TIPO_RED: Record<TipoRed, string> = { media_agua: 'Media agua', fondo: 'Fondo', semipelagica: 'Semipelágica', otro: 'Otro' }

export interface DatosRed {
  nombre: string
  arteId: string | null
  sobrecopo: boolean
  mallaSobrecopoMm?: N
  distanciaAlasX10?: N
  distanciaPortonesX10?: N
  calcetin?: boolean
  mallaCalcetinMm?: N
  selectividad?: boolean
  nombreDispositivo?: string | null
  tipoRed?: string | null
  /** Diámetros de hilo, números de mallas, pesos y cantidades: todos mayores que 0 si se cargan */
  [campo: string]: unknown
}

/** Campos numéricos de la planilla que, si se cargan, son mayores que 0 (BR-RED-007). */
const POSITIVOS_RED = [
  'hiloAlasX10', 'mallasAlas', 'mallaCuadradaMm', 'hiloCuadradaX10', 'mallasCuadrada', 'mallaCuerpoMm', 'hiloCuerpoX10', 'mallasCuerpo',
  'mallaAntebolsaMm', 'hiloAntebolsaX10', 'mallasAntebolsa', 'hiloCopoX10', 'mallasCopo', 'portonesPesoKg', 'portonesAreaX10', 'cantidadPanos',
  'pesoRelingaInferiorKg', 'largoTotalX10', 'longitudBridasX10', 'longitudPatentesX10', 'cantidadFlotadores', 'diametroFlotadoresMm', 'flotacionKg',
  'longitudCopoX10', 'cantidadEstrobos', 'distanciaEstrobosX10', 'mallaCalcetinMm'
]

/** Sin mayúsculas, tildes ni espacios de más: «Pedrera» y «pedrera » son la misma red. */
const clave = (nombre: string) => nombre.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

export function validarRed(r: DatosRed, ctx: { otrosNombres: string[]; artesMarea: string[] }): Hallazgo[] {
  const h: Hallazgo[] = []
  if (!r.nombre.trim()) h.push(error('BR-RED-001', 'Escriba el nombre de la red', 'nombre'))
  else if (ctx.otrosNombres.some((n) => clave(n) === clave(r.nombre)))
    h.push(error('BR-RED-002', `Ya hay una red «${r.nombre.trim()}» en la marea`, 'nombre'))
  if (r.arteId == null) h.push(error('BR-RED-003', 'Elija el arte de pesca de la red', 'arteId'))
  else if (!ctx.artesMarea.includes(r.arteId)) h.push(error('BR-RED-003', 'El arte de la red no es una de las artes de la marea', 'arteId'))
  if (!r.sobrecopo && r.mallaSobrecopoMm != null)
    h.push(error('BR-RED-004', 'La malla de sobrecopo va solo si la red tiene sobrecopo', 'mallaSobrecopoMm'))
  if (r.distanciaAlasX10 != null && r.distanciaPortonesX10 != null && r.distanciaPortonesX10 <= r.distanciaAlasX10)
    h.push(advertencia('BR-RED-005', 'La distancia entre portones suele ser mayor que entre alas', 'distanciaPortonesX10'))
  // BR-RED-007: las medidas de la planilla, si se cargan, son mayores que 0
  for (const c of POSITIVOS_RED) {
    const v = r[c]
    if (typeof v === 'number' && !(v > 0)) h.push(error('BR-RED-007', 'Las medidas de la red deben ser mayores que 0', c))
  }
  // BR-RED-008: el mallero del calcetín y el nombre del dispositivo van solo si la red los tiene
  if (!r.calcetin && r.mallaCalcetinMm != null) h.push(error('BR-RED-008', 'La malla del calcetín va solo si la red tiene calcetín', 'mallaCalcetinMm'))
  if (!r.selectividad && r.nombreDispositivo?.trim()) h.push(error('BR-RED-008', 'El nombre del dispositivo va solo si la red tiene dispositivo de selectividad', 'nombreDispositivo'))
  // BR-RED-009: el tipo de red es uno de la lista
  if (r.tipoRed && !(TIPOS_RED as readonly string[]).includes(r.tipoRed)) h.push(error('BR-RED-009', 'El tipo de red debe ser media agua, fondo, semipelágica u otro', 'tipoRed'))
  return h
}

/** BR-ARR-005: la red del lance es una de las de la marea, del mismo arte que el lance. */
export function validarRedDelLance(
  l: { arteId: string | null; redId?: string | null },
  redes: { id: string; arteId: string; nombre: string }[]
): Hallazgo[] {
  if (l.redId == null) return []
  const red = redes.find((r) => r.id === l.redId)
  if (!red) return [error('BR-ARR-005', 'La red no es una de las redes de la marea', 'redId')]
  if (l.arteId != null && red.arteId !== l.arteId)
    return [error('BR-ARR-005', `La red «${red.nombre}» es de otro arte de pesca que el del lance`, 'redId')]
  return []
}

/** BR-ARR-006: el número de redes se indica solo con tangones, y es 1 o 2. */
export function validarNumeroRedes(arteId: string | null, numeroRedes: N): Hallazgo[] {
  if (arteId !== ARTE_TANGONES) {
    return numeroRedes == null ? [] : [error('BR-ARR-006', 'El número de redes se indica solo en el arrastre con tangones', 'numeroRedes')]
  }
  if (numeroRedes == null) return [error('BR-ARR-006', 'Indique si se usaron 1 o 2 redes', 'numeroRedes')]
  return numeroRedes === 1 || numeroRedes === 2 ? [] : [error('BR-ARR-006', 'Con tangones se usan 1 o 2 redes', 'numeroRedes')]
}
