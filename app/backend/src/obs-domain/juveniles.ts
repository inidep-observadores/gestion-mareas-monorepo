// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Talla límite entre juveniles y adultos de las principales especies (tabla tomada de los informes de ControlMareas).
// Las tallas son del largo habitual de cada especie, en cm: con otro largo (estándar) no se puede comparar.
import { ejemplaresDe, type Frecuencia } from './muestra'

/** Código INIDEP → talla en cm; los ejemplares menores cuentan como juveniles. */
export const TALLA_JUVENIL_CM: Readonly<Record<string, number>> = {
  '5139440101': 7, // Centolla (70 mm, ambos sexos). No es la talla mínima comercial (machos, 110 mm)
  '7204020101': 9, // Anchoíta
  '7218360101': 24, // Caballa
  '7218390102': 29, // Savorín
  '7218160501': 30, // Pescadilla de red
  '7218250101': 30, // Pez palo
  '7210030201': 32, // Polaca
  '7210040101': 35, // Merluza común
  '7210020101': 40, // Bacalao criollo
  '7106020201': 56, // Gatuzo
  '7210040201': 59, // Merluza de cola
  '7210040102': 61, // Merluza austral
  '7226030101': 70, // Abadejo manchado
  '7218280201': 82 // Merluza negra
}

export interface Juveniles {
  /** Talla límite de la especie, en cm */
  limiteCm: number
  cantidad: number
  /** 0..100 */
  porcentaje: number
}

/** Juveniles de una muestra; null si la especie no está en la tabla, se midió otro largo o no hay ejemplares. */
export function juvenilesDe(
  frecuencias: Frecuencia[], unidadTalla: string, codigoEspecie: string | null | undefined, modoMedicion = 0
): Juveniles | null {
  const limiteCm = TALLA_JUVENIL_CM[codigoEspecie ?? '']
  if (limiteCm === undefined || modoMedicion !== 0) return null
  const limiteX10 = limiteCm * (unidadTalla === 'mm' ? 100 : 10)
  let total = 0
  let cantidad = 0
  for (const f of frecuencias) {
    const n = ejemplaresDe(f)
    total += n
    if (f.tallaX10 < limiteX10) cantidad += n
  }
  return total ? { limiteCm, cantidad, porcentaje: (cantidad * 100) / total } : null
}
