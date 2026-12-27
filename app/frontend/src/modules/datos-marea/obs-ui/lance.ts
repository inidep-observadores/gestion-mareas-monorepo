// Conversión entre los textos del formulario de lance y los enteros escalados de la base.
import { formatearEscalado, formatearHora, leerEscalado, leerHora, type DatoCaptura } from '../domain'

const dos = (n: number) => String(n).padStart(2, '0')

/** `GGmm.mm` (texto de CampoCoordenada) → grados y minutos ×100; null vacío; 'incompleta' si faltan cifras. */
export function leerCoordenada(texto: string): { grados: number; minutosX100: number } | null | 'incompleta' {
  if (!texto) return null
  const cifras = texto.replace('.', '')
  if (cifras.slice(0, 4).includes('_') || cifras.length < 4) return 'incompleta'
  return { grados: Number(cifras.slice(0, 2)), minutosX100: Number(cifras.slice(2, 4)) * 100 + Number(cifras.slice(4, 6).replaceAll('_', '0').padEnd(2, '0')) }
}

export function textoCoordenada(grados: number | null, minutosX100: number | null): string {
  if (grados === null) return ''
  const m = minutosX100 ?? 0
  return `${dos(grados)}${dos(Math.floor(m / 100))}.${dos(m % 100)}`
}

/** Gramos a kilos para leer: 2 decimales fijos, coma decimal y punto de miles. 311140000 → "311.140,00". Solo para mostrar, no para campos que se editan. */
export function textoKg(gramos: number | null | undefined): string {
  return gramos == null ? '' : (Math.round(gramos / 10) / 100).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** 1230, 2 → "12,3": con coma y sin ceros de más. */
export function textoEscalado(valor: number | null | undefined, decimales: number): string {
  if (valor == null) return ''
  const t = formatearEscalado(valor, decimales)
  return (t.includes('.') ? t.replace(/0+$/, '').replace(/\.$/, '') : t).replace('.', ',')
}

export const textoEntero = (valor: number | null | undefined) => (valor == null ? '' : String(valor))

export const textoHora = (minutos: number | null) => (minutos === null ? '' : formatearHora(minutos))

/** Texto → número escalado; null vacío; NaN inválido (lo marca el formulario). */
export const numero = (texto: string, decimales = 0) => leerEscalado(texto, decimales)

/** Texto → minutos; null vacío; NaN inválido. */
export const hora = (texto: string) => (texto.trim() ? (leerHora(texto) ?? NaN) : null)

/** Una especie de la grilla de captura, como se escribe. */
export interface FilaCaptura {
  /** La captura ya guardada; sin él, es nueva */
  id?: string
  especieId: string | null
  /** null hasta que se elige el primero de la marea (obligatorio) */
  tipoDatoCaptura: 0 | 1 | 2 | null
  dato: string
  tipoDatoDescarte: 0 | 1 | null
  descarte: string
  /** Número de individuos; vacío si no se cargó */
  individuos: string
  /** El campo de individuos se ve aunque la especie no lo pida (Ctrl+I) */
  conIndividuos?: boolean
}

/** Las filas completas, como las usa el dominio; null en las que faltan datos o tienen números inválidos. */
export function datosDe(lista: FilaCaptura[]): (DatoCaptura | null)[] {
  return lista.map((f) => {
    const dato = numero(f.dato, 2)
    const descarte = numero(f.descarte, 2) ?? 0
    const piezas = numero(f.individuos ?? '', 0)
    if (!f.especieId || dato === null || Number.isNaN(dato) || Number.isNaN(descarte) || Number.isNaN(piezas)) return null
    if (f.tipoDatoCaptura === null || f.tipoDatoDescarte === null) return null
    return {
      especieId: f.especieId, tipoDatoCaptura: f.tipoDatoCaptura, datoCapturaX100: dato,
      tipoDatoDescarte: f.tipoDatoDescarte, datoDescarteX100: descarte, piezas
    }
  })
}
