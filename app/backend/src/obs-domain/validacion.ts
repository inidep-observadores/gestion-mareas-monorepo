// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
/** BR-GEN-001: un error no deja guardar; una advertencia deja guardar y marca el registro. */
export type Nivel = 'error' | 'advertencia'

export interface Hallazgo {
  /** Código de la regla (`BR-LAN-007`). */
  codigo: string
  nivel: Nivel
  mensaje: string
  /** Campo al que se refiere, para marcarlo en el formulario. */
  campo?: string
}

export const error = (codigo: string, mensaje: string, campo?: string): Hallazgo => ({ codigo, nivel: 'error', mensaje, campo })
export const advertencia = (codigo: string, mensaje: string, campo?: string): Hallazgo => ({
  codigo,
  nivel: 'advertencia',
  mensaje,
  campo
})

export const hayErrores = (hallazgos: Hallazgo[]): boolean => hallazgos.some((h) => h.nivel === 'error')

/** Valores que aparecen más de una vez en la lista. */
export function repetidos<T>(valores: T[]): T[] {
  const vistos = new Set<T>()
  const dobles = new Set<T>()
  for (const v of valores) (vistos.has(v) ? dobles : vistos).add(v)
  return [...dobles]
}
