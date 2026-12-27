const ENFOCABLES = 'input, select, textarea, button'
const ADELANTE = ['Enter', 'ArrowDown', 'ArrowRight']
const ATRAS = ['ArrowUp', 'ArrowLeft']

/**
 * Indica si la flecha queda libre para navegar. Donde ya hace algo (mover el cursor del
 * texto, cambiar la fecha o la opción de una lista) se respeta ese comportamiento.
 */
function flechaLibre(campo: HTMLElement, tecla: string): boolean {
  if (campo instanceof HTMLButtonElement) return true
  // La coordenada solo deja pasar la flecha cuando está en un extremo
  if ('coordenada' in campo.dataset) return true
  if (campo instanceof HTMLInputElement && campo.type === 'checkbox') return true
  const esArea = campo instanceof HTMLTextAreaElement
  if (!esArea && !(campo instanceof HTMLInputElement && campo.type === 'text')) return false
  // En un campo de una línea, arriba y abajo no mueven nada
  if (!esArea && (tecla === 'ArrowUp' || tecla === 'ArrowDown')) return true
  // En el resto, solo con el cursor ya en el extremo y sin texto seleccionado
  const extremo = ADELANTE.includes(tecla) ? campo.value.length : 0
  return campo.selectionStart === extremo && campo.selectionEnd === extremo
}

/**
 * BR-GEN-004: Enter avanza al campo siguiente, y las flechas recorren campos y botones.
 * Al avanzar desde un campo se saltea «Cancelar» (`data-cancelar`), para no perder lo cargado.
 */
export function navegar(evento: KeyboardEvent) {
  const actual = evento.target as HTMLElement
  const { key } = evento
  const adelante = ADELANTE.includes(key)
  if ((!adelante && !ATRAS.includes(key)) || evento.defaultPrevented) return
  if (evento.shiftKey || evento.ctrlKey || evento.altKey || evento.metaKey) return
  // La grilla de tallas maneja sus propias teclas
  if (actual.dataset.celda) return
  if (key === 'Enter' ? actual.tagName === 'BUTTON' : !flechaLibre(actual, key)) return

  const campos = [...(evento.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(ENFOCABLES)].filter(
    (c) =>
      c === actual ||
      ((c.tabIndex >= 0 || 'cancelar' in c.dataset) && !(c as HTMLInputElement).disabled && c.offsetParent !== null)
  )
  const paso = adelante ? 1 : -1
  let i = campos.indexOf(actual) + paso
  if (adelante && campos[i] && 'cancelar' in campos[i]!.dataset) i += paso
  const destino = campos[i]
  if (!destino && key !== 'Enter') return
  evento.preventDefault()
  destino?.focus()
  if (destino instanceof HTMLInputElement && destino.type === 'text') destino.select()
}

/** Tab y Mayús+Tab dan la vuelta dentro de la ventana o diálogo, sin escaparse a lo de atrás. */
export function atraparFoco(evento: KeyboardEvent) {
  if (evento.key !== 'Tab') return
  const campos = [...(evento.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(ENFOCABLES)].filter(
    (c) => c.tabIndex >= 0 && !(c as HTMLButtonElement).disabled && c.offsetParent !== null
  )
  const primero = campos[0]
  const ultimo = campos.at(-1)
  if (!primero || !ultimo) return
  if (document.activeElement === (evento.shiftKey ? primero : ultimo)) {
    evento.preventDefault()
    ;(evento.shiftKey ? ultimo : primero).focus()
  }
}
