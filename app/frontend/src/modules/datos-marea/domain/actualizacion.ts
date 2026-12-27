// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Actualizaciones de la app: qué dice el archivo `ultima-version.json` y cómo se compara con la versión instalada.
// Sin importaciones: también lo usa scripts/publicar-actualizacion.mjs.

export const NOMBRE_DEL_MANIFIESTO = 'ultima-version.json'

export type PlataformaPublicada = 'windows' | 'linux'

export interface ArchivoPublicado {
  archivo: string
  bytes: number
  sha256: string
}

export interface Manifiesto {
  version: string
  /** aaaa-mm-dd */
  fecha: string
  novedades: string[]
  windows?: ArchivoPublicado
  linux?: ArchivoPublicado
}

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/

/** > 0 si `a` es más nueva que `b`. */
export function compararVersiones(a: string, b: string): number {
  const partes = (v: string) => (VERSION.exec(v)?.slice(1) ?? ['0', '0', '0']).map(Number)
  const [x, y] = [partes(a), partes(b)]
  return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]!
}

const EXTENSION: Record<PlataformaPublicada, string> = { windows: '.exe', linux: '.AppImage' }

function archivoPublicado(valor: unknown, plataforma: PlataformaPublicada): ArchivoPublicado | undefined {
  if (valor === undefined) return undefined
  const a = valor as Partial<ArchivoPublicado> | null
  // Solo un nombre de archivo, nunca una ruta: se usa para guardarlo en el equipo
  if (
    !a || typeof a.archivo !== 'string' || !/^[\w][\w .()-]*$/.test(a.archivo) || !a.archivo.endsWith(EXTENSION[plataforma]) ||
    !Number.isSafeInteger(a.bytes) || a.bytes! <= 0 || typeof a.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(a.sha256)
  ) throw new Error(`El archivo de ${plataforma} está mal descripto`)
  return { archivo: a.archivo, bytes: a.bytes!, sha256: a.sha256 }
}

/** Comprueba la forma del manifiesto; lanza si algo no corresponde. */
export function leerManifiesto(valor: unknown): Manifiesto {
  const m = valor as Partial<Manifiesto> | null
  if (!m || typeof m.version !== 'string' || !VERSION.test(m.version)) throw new Error('Falta la versión')
  if (typeof m.fecha !== 'string' || !Array.isArray(m.novedades) || !m.novedades.every((n) => typeof n === 'string')) {
    throw new Error('Faltan la fecha o las novedades')
  }
  const windows = archivoPublicado(m.windows, 'windows')
  const linux = archivoPublicado(m.linux, 'linux')
  return { version: m.version, fecha: m.fecha, novedades: m.novedades, ...(windows && { windows }), ...(linux && { linux }) }
}

/** El texto que se firma y se verifica: siempre en el mismo orden, sin depender de cómo esté escrito el archivo. */
export function textoAFirmar(m: Manifiesto): string {
  const archivo = (a?: ArchivoPublicado) => (a ? [a.archivo, a.bytes, a.sha256] : null)
  return JSON.stringify(['OBS2027', m.version, m.fecha, m.novedades, archivo(m.windows), archivo(m.linux)])
}
