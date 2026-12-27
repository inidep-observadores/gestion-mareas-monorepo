// BR-GEN-010 en los campos numéricos sueltos (las grillas), que no usan `Campo`: `v-cuenta` deja
// el resultado de la cuenta al salir del campo o al escribir «=», y mientras se escribe muestra
// el resultado en el `title`. Si no se puede resolver, el campo queda marcado.
//
// Los decimales se limitan al escribir (`v-cuenta="2"`; sin valor, enteros): una cifra de más no
// llega a escribirse, lo pegado se recorta y el resultado de una cuenta se redondea.
import { esCuenta, formatearCuenta, resolverCuenta } from '../domain'
import type { Directive } from 'vue'

/** Caracteres que sobran al final de un número (no de una cuenta) con esos decimales. */
export function decimalesDeMas(texto: string, decimales: number): number {
  if (esCuenta(texto)) return 0
  const m = /[.,](\d*)$/.exec(texto)
  if (!m) return 0
  // Sin decimales, tampoco la coma
  return decimales === 0 ? m[0].length : Math.max(0, m[1]!.length - decimales)
}

export const recortarDecimales = (texto: string, decimales: number) => texto.slice(0, texto.length - decimalesDeMas(texto, decimales))

/** Para `beforeinput`: no deja escribir una cifra decimal (o una coma) de más. */
export function frenarDecimales(e: InputEvent, decimales: number) {
  if (e.inputType !== 'insertText' || !e.data) return
  const c = e.target as HTMLInputElement
  const desde = c.selectionStart ?? c.value.length
  const hasta = c.selectionEnd ?? desde
  if (decimalesDeMas(c.value.slice(0, desde) + e.data + c.value.slice(hasta), decimales)) e.preventDefault()
}

/** Redondea a esos decimales (para el resultado de una cuenta). */
export const redondear = (valor: number, decimales: number) => Math.round(valor * 10 ** decimales) / 10 ** decimales

const decimalesDe = (campo: HTMLInputElement) => Number(campo.dataset.decimales ?? 0)

function resolverEn(campo: HTMLInputElement) {
  if (!esCuenta(campo.value)) return
  const leida = resolverCuenta(campo.value)
  const r = leida === null ? null : redondear(leida, decimalesDe(campo))
  if (r === null) {
    campo.setAttribute('aria-invalid', 'true')
    campo.title = 'No se puede resolver la cuenta'
    return
  }
  campo.value = formatearCuenta(r)
  campo.title = ''
  // Para que `v-model` tome el resultado
  campo.dispatchEvent(new Event('input', { bubbles: true }))
}

function alEscribir(e: Event) {
  const campo = e.target as HTMLInputElement
  // Lo pegado con decimales de más se recorta (y `v-model` toma el valor recortado)
  const recortado = recortarDecimales(campo.value, decimalesDe(campo))
  if (recortado !== campo.value) {
    campo.value = recortado
    campo.dispatchEvent(new Event('input', { bubbles: true }))
    return
  }
  campo.removeAttribute('aria-invalid')
  const r = esCuenta(campo.value) ? resolverCuenta(campo.value) : null
  campo.title = r === null ? '' : `= ${formatearCuenta(r)}`
}
const alSalir = (e: Event) => resolverEn(e.target as HTMLInputElement)
const antesDeEscribir = (e: Event) => frenarDecimales(e as InputEvent, decimalesDe(e.target as HTMLInputElement))
function alTeclear(e: KeyboardEvent) {
  const campo = e.target as HTMLInputElement
  if (e.key === '=' && campo.value.trim()) {
    e.preventDefault()
    resolverEn(campo)
  }
}

export const vCuenta: Directive<HTMLInputElement, number | undefined> = {
  mounted(campo, { value }) {
    campo.dataset.decimales = String(value ?? 0)
    campo.addEventListener('beforeinput', antesDeEscribir)
    campo.addEventListener('input', alEscribir)
    campo.addEventListener('blur', alSalir)
    campo.addEventListener('keydown', alTeclear)
  },
  updated(campo, { value }) {
    campo.dataset.decimales = String(value ?? 0)
  },
  beforeUnmount(campo) {
    campo.removeEventListener('beforeinput', antesDeEscribir)
    campo.removeEventListener('input', alEscribir)
    campo.removeEventListener('blur', alSalir)
    campo.removeEventListener('keydown', alTeclear)
  }
}
