// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
/**
 * Conversión de unidades de uso náutico y de coordenadas (herramienta Conversor). Funciones puras.
 * Cada grupo es lineal: una unidad base y, por cada unidad, cuántas unidades base vale 1 de ella.
 */
export interface UnidadLineal {
  id: string
  /** Unidades base que vale 1 de esta unidad. */
  factor: number
}

export type GrupoDeUnidades = 'profundidad' | 'distanciaLarga' | 'distanciaCorta' | 'velocidad' | 'presion'

/** 1 milla náutica = 1852 m; 1 cable = 0,1 Mn = 185,2 m; 1 braza = 1,8288 m; 1 mmHg = 1,33322387415 hPa. */
export const BRAZA_M = 1.8288
export const CABLE_M = 185.2
export const MMHG_HPA = 1.33322387415

export const GRUPOS_DE_UNIDADES: Record<GrupoDeUnidades, UnidadLineal[]> = {
  /** Base: metros. */
  profundidad: [
    { id: 'm', factor: 1 },
    { id: 'braza', factor: BRAZA_M }
  ],
  /** Base: metros. */
  distanciaLarga: [
    { id: 'mn', factor: 1852 },
    { id: 'km', factor: 1000 }
  ],
  /** Base: metros. */
  distanciaCorta: [
    { id: 'm', factor: 1 },
    { id: 'cable', factor: CABLE_M }
  ],
  /** Base: m/s. 1 nudo = 1852 m / 3600 s. */
  velocidad: [
    { id: 'nudo', factor: 1852 / 3600 },
    { id: 'kmh', factor: 1000 / 3600 },
    { id: 'ms', factor: 1 }
  ],
  /** Base: hPa. */
  presion: [
    { id: 'hpa', factor: 1 },
    { id: 'mmhg', factor: MMHG_HPA }
  ]
}

/** Convierte un valor de la unidad `desde` a todas las del grupo (incluida ella misma). */
export function convertirTodas(grupo: GrupoDeUnidades, desde: string, valor: number): Record<string, number> {
  const unidades = GRUPOS_DE_UNIDADES[grupo]
  const origen = unidades.find((u) => u.id === desde)
  if (!origen) throw new Error(`Unidad desconocida: ${grupo}/${desde}`)
  const base = valor * origen.factor
  return Object.fromEntries(unidades.map((u) => [u.id, base / u.factor]))
}

/**
 * Número escrito por una persona: acepta coma o punto decimal, espacios y signo menos. `null` si no es un número
 * (vacío, texto, varios separadores…).
 */
export function leerNumero(texto: string): number | null {
  const t = texto.trim().replace(/\s+/g, '').replace(',', '.')
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null
  const v = Number(t)
  return Number.isFinite(v) ? v : null
}

// ── Coordenadas: grados decimales ⇄ grados y minutos decimales ⇄ grados, minutos y segundos ─────────────────────

export interface GradosMinutos {
  grados: number
  /** Minutos con decimales, en [0, 60). */
  minutos: number
  /** `true` para sur u oeste. */
  negativo: boolean
}

export interface GradosMinutosSegundos {
  grados: number
  minutos: number
  segundos: number
  negativo: boolean
}

/** Grados decimales → grados y minutos (redondeados a `decimales`), con acarreo correcto (59,9996′ → 1°). */
export function aGradosMinutos(valor: number, decimales = 3): GradosMinutos {
  const escala = 10 ** decimales
  const total = Math.round(Math.abs(valor) * 60 * escala)
  const porGrado = 60 * escala
  return { grados: Math.floor(total / porGrado), minutos: (total % porGrado) / escala, negativo: valor < 0 }
}

/** Grados decimales → grados, minutos y segundos (redondeados a `decimales`), con acarreo correcto. */
export function aGradosMinutosSegundos(valor: number, decimales = 2): GradosMinutosSegundos {
  const escala = 10 ** decimales
  const total = Math.round(Math.abs(valor) * 3600 * escala)
  const porGrado = 3600 * escala
  const porMinuto = 60 * escala
  const resto = total % porGrado
  return { grados: Math.floor(total / porGrado), minutos: Math.floor(resto / porMinuto), segundos: (resto % porMinuto) / escala, negativo: valor < 0 }
}

export type EjeCoordenada = 'lat' | 'lon'
export const LIMITE_COORDENADA: Record<EjeCoordenada, number> = { lat: 90, lon: 180 }

/** `true` si el valor (con signo) cabe en el eje: latitud ±90°, longitud ±180°. */
export const coordenadaEnRango = (eje: EjeCoordenada, valor: number) => Math.abs(valor) <= LIMITE_COORDENADA[eje] + 1e-12

/** Las tres formas de escribir una coordenada, como números sin signo (el hemisferio va aparte). */
export interface FormasDeCoordenada {
  negativo: boolean
  decimal: number
  gm: { grados: number; minutos: number }
  gms: { grados: number; minutos: number; segundos: number }
}

export function formasDeCoordenada(valor: number): FormasDeCoordenada {
  const gm = aGradosMinutos(valor, 6)
  const gms = aGradosMinutosSegundos(valor, 4)
  return {
    negativo: valor < 0,
    decimal: Math.abs(valor),
    gm: { grados: gm.grados, minutos: gm.minutos },
    gms: { grados: gms.grados, minutos: gms.minutos, segundos: gms.segundos }
  }
}

const conSigno = (v: number, negativo: boolean) => (negativo ? -v : v)
export const desdeDecimal = (decimal: number, negativo: boolean) => conSigno(Math.abs(decimal), negativo)
export const desdeGradosMinutos = (grados: number, minutos: number, negativo: boolean) => conSigno(Math.abs(grados) + Math.abs(minutos) / 60, negativo)
export const desdeGradosMinutosSegundos = (grados: number, minutos: number, segundos: number, negativo: boolean) =>
  conSigno(Math.abs(grados) + Math.abs(minutos) / 60 + Math.abs(segundos) / 3600, negativo)

/** Una coordenada como la escribe el GPS: `38° 00,330′ S` (grados con ceros: 2 cifras en latitud, 3 en longitud). */
export function textoDeCoordenada(valor: number, eje: EjeCoordenada): string {
  const { grados, minutos, negativo } = aGradosMinutos(valor, 3)
  const [entero, decimales] = minutos.toFixed(3).split('.') as [string, string]
  const letra = eje === 'lat' ? (negativo ? 'S' : 'N') : negativo ? 'O' : 'E'
  return `${String(grados).padStart(eje === 'lat' ? 2 : 3, '0')}° ${entero.padStart(2, '0')},${decimales}′ ${letra}`
}
