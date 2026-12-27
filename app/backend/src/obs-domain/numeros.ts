// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
/** Redondeo al par (el `Round` de Pascal). */
export function redondearAlPar(x: number): number {
  const base = Math.floor(x)
  const resto = x - base
  if (resto > 0.5) return base + 1
  if (resto < 0.5) return base
  return base % 2 === 0 ? base : base + 1
}

/** `numerador / denominador` con la mitad hacia arriba; solo enteros no negativos. */
export function dividirRedondeando(numerador: number, denominador: number): number {
  return Math.floor((2 * numerador + denominador) / (2 * denominador))
}
