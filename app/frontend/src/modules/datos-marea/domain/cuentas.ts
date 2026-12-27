// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// BR-GEN-010: en un campo numérico se puede escribir una cuenta (`800+250+120`, `3,5*60`,
// `(1200-80)/2`) y al salir del campo queda el resultado. Sin `eval`: un analizador propio que
// solo entiende números, las cuatro operaciones y paréntesis.

/** `×`, `x` y `*` multiplican; `÷` y `/` dividen; la coma o el punto separan decimales. */
const OPERADOR = /[+*/×x÷()]/i

/** Indica si el texto es una cuenta y no un número suelto (un signo menos inicial no cuenta). */
export function esCuenta(texto: string): boolean {
  const t = texto.trim()
  if (t.startsWith('=')) return t.length > 1
  return OPERADOR.test(t) || t.slice(1).includes('-')
}

/** Resultado de la cuenta, o `null` si no se puede resolver (mal escrita o dividida por cero). */
export function resolverCuenta(texto: string): number | null {
  const fuente = texto.trim().replace(/^=/, '').replace(/\s+/g, '').replace(/[×x]/gi, '*').replace(/÷/g, '/')
  if (!fuente) return null
  let i = 0

  const numero = (): number | null => {
    const m = /^(\d+(?:[.,]\d*)?|[.,]\d+)/.exec(fuente.slice(i))
    if (!m) return null
    i += m[0].length
    return Number(m[0].replace(',', '.'))
  }
  const factor = (): number | null => {
    const c = fuente[i]
    if (c === '-' || c === '+') {
      i++
      const v = factor()
      return v === null ? null : c === '-' ? -v : v
    }
    if (c === '(') {
      i++
      const v = suma()
      if (v === null || fuente[i] !== ')') return null
      i++
      return v
    }
    return numero()
  }
  const producto = (): number | null => {
    let v = factor()
    while (v !== null && (fuente[i] === '*' || fuente[i] === '/')) {
      const op = fuente[i++]
      const otro = factor()
      if (otro === null || (op === '/' && otro === 0)) return null
      v = op === '*' ? v * otro : v / otro
    }
    return v
  }
  const suma = (): number | null => {
    let v = producto()
    while (v !== null && (fuente[i] === '+' || fuente[i] === '-')) {
      const op = fuente[i++]
      const otro = producto()
      if (otro === null) return null
      v = op === '+' ? v + otro : v - otro
    }
    return v
  }

  const resultado = suma()
  return resultado !== null && i === fuente.length && Number.isFinite(resultado) ? resultado : null
}

/** El resultado como se escribe en el campo: coma decimal y sin el ruido del punto flotante (`0,1+0,2` → `0,3`). */
export function formatearCuenta(valor: number): string {
  const redondeado = Math.round(valor * 1e6) / 1e6
  return String(Object.is(redondeado, -0) ? 0 : redondeado).replace('.', ',')
}
