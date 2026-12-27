// Separadores que se escriben solos, para cargar horas y posiciones con el teclado numérico.

/** `0930` → `09:30`. Un primer dígito de 3 a 9 solo puede ser una hora de una cifra: `930` → `09:30`. */
export function mascaraHora(texto: string): string {
  // El punto o la coma del teclado numérico valen como separador, y un ":" repetido se ignora
  const t = texto.replace(/[.,]/g, ':').replace(/:{2,}/g, ':')
  if (t.includes(':')) return t.replace(/^(\d):/, '0$1:')
  if (!/^\d+$/.test(t)) return t
  const digitos = /^[3-9]/.test(t) ? `0${t}` : t
  return digitos.length < 2 ? digitos : `${digitos.slice(0, 2)}:${digitos.slice(2)}`
}

/** Minutos de latitud o longitud: el punto va después del segundo dígito (`5965` → `59.65`). */
export function mascaraMinutos(texto: string): string {
  const t = texto.replace(/,/g, '.').replace(/\.{2,}/g, '.')
  return /^\d{2,}$/.test(t) ? `${t.slice(0, 2)}.${t.slice(2)}` : t
}

/**
 * Aplica la máscara mientras se escribe al final del campo. Al borrar o corregir en medio
 * no se toca nada, para no pelear con quien está editando.
 */
export function enmascarar(evento: Event, mascara: ((texto: string) => string) | undefined): string {
  const campo = evento.target as HTMLInputElement
  const borrando = (evento as InputEvent).inputType?.startsWith('delete')
  if (!mascara || borrando || campo.selectionStart !== campo.value.length) return campo.value
  const nuevo = mascara(campo.value)
  if (nuevo !== campo.value) campo.value = nuevo
  return nuevo
}

/** BR-GEN-006: completa la hora al salir del campo. "930" → "09:30"; "01" → "01:00". */
export function completarHora(texto: string): string {
  // Sin minutos se entiende la hora en punto: «01» → «01:00»
  const enPunto = /^(\d{1,2}):?$/.exec(texto.trim())
  if (enPunto) return `${enPunto[1]!.padStart(2, '0')}:00`
  const m = /^(\d{1,2}):?(\d{2})$/.exec(texto.trim())
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : texto
}

/**
 * Fecha `dd/mm/aaaa` con las barras escritas solas: `05122026` → `05/12/2026`. Un día que
 * empieza con 4 a 9 o un mes que empieza con 2 a 9 solo pueden ser de una cifra (`5` → `05/`).
 */
export function mascaraFecha(texto: string): string {
  const t = texto.replace(/[.\-\s]/g, '/')
  if (/[^\d/]/.test(t)) return texto
  let dia = ''
  let mes = ''
  let anio = ''
  let parte = 0
  for (const c of t) {
    if (c === '/') {
      if (parte === 0 && dia) [dia, parte] = [dia.padStart(2, '0'), 1]
      else if (parte === 1 && mes) [mes, parte] = [mes.padStart(2, '0'), 2]
    } else if (parte === 0) {
      dia = dia || c <= '3' ? dia + c : `0${c}`
      if (dia.length === 2) parte = 1
    } else if (parte === 1) {
      mes = mes || c <= '1' ? mes + c : `0${c}`
      if (mes.length === 2) parte = 2
    } else if (anio.length < 4) {
      anio += c
    }
  }
  return `${dia}${parte >= 1 ? '/' : ''}${mes}${parte >= 2 ? '/' : ''}${anio}`
}

/**
 * BR-GEN-009: completa la fecha al salir del campo y la devuelve en ISO (`aaaa-mm-dd`).
 * Sin año se toma el de hoy, y sin mes, el mes de hoy (`5` → el 5 de este mes); un año de
 * dos cifras es del 2000 (`26` → 2026). Vacío → `''`; una fecha que no existe → `null`.
 */
export function completarFecha(texto: string, hoy: string): string | null {
  const t = mascaraFecha(texto.trim()).replace(/\/$/, '')
  if (!t) return ''
  const [dia, mes = hoy.slice(5, 7), anio = hoy.slice(0, 4)] = t.split('/')
  if (!dia || !/^\d{1,2}$/.test(mes) || !/^(\d{2}|\d{4})$/.test(anio)) return null
  const a = anio.length === 2 ? 2000 + Number(anio) : Number(anio)
  const [m, d] = [Number(mes), Number(dia)]
  const fecha = new Date(Date.UTC(a, m - 1, d))
  if (fecha.getUTCFullYear() !== a || fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) return null
  return fecha.toISOString().slice(0, 10)
}
