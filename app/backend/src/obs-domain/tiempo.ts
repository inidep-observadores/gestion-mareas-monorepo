// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
/** Fecha "AAAA-MM-DD" y hora en minutos desde medianoche. Sin zonas horarias. */
export interface Momento {
  fecha: string
  hora: number
}

const MINUTOS_DIA = 1440

/** Minutos absolutos desde 1970-01-01, solo para comparar y restar. */
export function instante({ fecha, hora }: Momento): number {
  const [anio, mes, dia] = fecha.split('-').map(Number) as [number, number, number]
  return Date.UTC(anio, mes - 1, dia) / 60_000 + hora
}

/** Fecha que corresponde a un instante. */
export function fechaDeInstante(minutos: number): string {
  return new Date(Math.floor(minutos / MINUTOS_DIA) * MINUTOS_DIA * 60_000).toISOString().slice(0, 10)
}

/** BR-GEN-006: "HH:MM" válida → minutos desde medianoche; si no, null. */
export function leerHora(texto: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(texto.trim())
  if (!m) return null
  const horas = Number(m[1])
  const minutos = Number(m[2])
  return horas < 24 && minutos < 60 ? horas * 60 + minutos : null
}

export function formatearHora(hora: number): string {
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(Math.floor(hora / 60))}:${dos(hora % 60)}`
}
