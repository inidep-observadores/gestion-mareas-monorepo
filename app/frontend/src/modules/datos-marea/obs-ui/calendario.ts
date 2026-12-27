// Cuentas de fechas del calendario, sobre fechas ISO (`aaaa-mm-dd`) en UTC: sin husos ni horas
// que corran un día.

const aFecha = (iso: string) => new Date(`${iso}T00:00:00Z`)
const aIso = (d: Date) => d.toISOString().slice(0, 10)

export function sumarDias(iso: string, dias: number): string {
  const d = aFecha(iso)
  d.setUTCDate(d.getUTCDate() + dias)
  return aIso(d)
}

/** Mismo día en otro mes; si ese mes es más corto, el último día (31/01 + 1 mes → 28/02). */
export function sumarMeses(iso: string, meses: number): string {
  const d = aFecha(iso)
  const dia = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + meses)
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(dia, ultimo))
  return aIso(d)
}

export interface Dia {
  iso: string
  numero: number
  /** Del mes anterior o del siguiente, para completar las semanas. */
  fuera: boolean
}

/** Las seis semanas (de lunes a domingo) que muestran el mes de la fecha. */
export function semanasDelMes(iso: string): Dia[][] {
  const primero = aFecha(`${iso.slice(0, 8)}01`)
  // Lunes = 0
  const desde = sumarDias(aIso(primero), -((primero.getUTCDay() + 6) % 7))
  const mes = iso.slice(0, 7)
  return Array.from({ length: 6 }, (_, s) =>
    Array.from({ length: 7 }, (_, d) => {
      const dia = sumarDias(desde, s * 7 + d)
      return { iso: dia, numero: Number(dia.slice(8)), fuera: dia.slice(0, 7) !== mes }
    })
  )
}

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
export const DIAS_SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']
