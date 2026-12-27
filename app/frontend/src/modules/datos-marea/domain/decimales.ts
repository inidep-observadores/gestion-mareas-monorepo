// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
/**
 * Lee un decimal escrito con punto o coma como entero escalado (`"59,65"`, 2 → 5965).
 * Null si está vacío; NaN si no es un número o tiene más decimales de los admitidos.
 */
export function leerEscalado(texto: string, decimales: number): number | null {
  const limpio = texto.trim().replace(',', '.')
  if (limpio === '') return null
  const m = /^(-)?(\d*)(?:\.(\d*))?$/.exec(limpio)
  if (!m || (!m[2] && !m[3])) return NaN
  const fraccion = (m[3] ?? '').replace(/0+$/, '')
  if (fraccion.length > decimales) return NaN
  const valor = Number(m[2] || '0') * 10 ** decimales + Number(fraccion.padEnd(decimales, '0') || '0')
  return m[1] ? -valor : valor
}

/** Inversa de `leerEscalado`, con todos los decimales. */
export function formatearEscalado(valor: number | null | undefined, decimales: number): string {
  return valor === null || valor === undefined ? '' : (valor / 10 ** decimales).toFixed(decimales)
}
