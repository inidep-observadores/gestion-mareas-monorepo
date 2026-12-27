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

/** Un número como se escribe: con coma decimal y, a lo sumo, cuatro decimales. */
export const num = (v: number): string => String(Math.round(v * 10_000) / 10_000).replace('.', ',')

/** El valor de un campo entero escalado, según su sufijo (`…X10`, `…X100`): `esloraX100` 4550 es «45,5». */
export const escalado = (campo: string, v: number): string => num(v / Number(/X(10+)$/.exec(campo)?.[1] ?? 1))

/** `aaaa-mm-dd` como `dd/mm/aaaa`. */
export const fechaTexto = (fecha: string): string => fecha.split('-').reverse().join('/')

/** «0, 1, 2 o 3». */
export const alternativas = (valores: readonly (string | number)[]): string =>
  valores.length < 2 ? valores.join('') : `${valores.slice(0, -1).join(', ')} o ${valores[valores.length - 1]}`

/** Valores que aparecen más de una vez en la lista. */
export function repetidos<T>(valores: T[]): T[] {
  const vistos = new Set<T>()
  const dobles = new Set<T>()
  for (const v of valores) (vistos.has(v) ? dobles : vistos).add(v)
  return [...dobles]
}
