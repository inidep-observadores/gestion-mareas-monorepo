// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Lectura de archivos dBASE III (DBF) del sistema legacy. Función pura: recibe los bytes y un
// decodificador de texto (la página de códigos la resuelve quien llama, p. ej. con iconv-lite).

export interface CampoDbf {
  nombre: string
  /** Tipo dBASE: C carácter, N numérico, F flotante, D fecha, L lógico. */
  tipo: string
  longitud: number
  decimales: number
}

export type ValorDbf = string | number | null | boolean

export interface TablaDbf {
  campos: CampoDbf[]
  /** Byte de la página de códigos de la cabecera (0 si no la declara). */
  paginaDeCodigos: number
  registros: Array<Record<string, ValorDbf>>
}

export type DecodificadorTexto = (bytes: Uint8Array) => string

/** Latin-1: sirve para detectar la página de códigos y como respaldo. */
export const decodificarLatin1: DecodificadorTexto = (b) => {
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return s
}

export function leerDbf(bytes: Uint8Array, decodificar: DecodificadorTexto = decodificarLatin1): TablaDbf {
  if (bytes.length < 33) throw new Error('El archivo no es un DBF válido (demasiado corto)')
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const version = bytes[0]! & 0x07
  if (version !== 3 && version !== 4) throw new Error('Versión de DBF no soportada')
  const cantidad = vista.getUint32(4, true)
  const largoCabecera = vista.getUint16(8, true)
  const largoRegistro = vista.getUint16(10, true)
  const paginaDeCodigos = bytes[29]!
  const campos: CampoDbf[] = []
  for (let o = 32; o + 32 <= largoCabecera && bytes[o] !== 0x0d; o += 32) {
    let fin = o
    while (fin < o + 11 && bytes[fin] !== 0) fin++
    campos.push({
      nombre: decodificarLatin1(bytes.subarray(o, fin)).trim().toUpperCase(),
      tipo: String.fromCharCode(bytes[o + 11]!),
      longitud: bytes[o + 16]!,
      decimales: bytes[o + 17]!
    })
  }
  if (campos.reduce((s, c) => s + c.longitud, 1) !== largoRegistro) throw new Error('Estructura del DBF inconsistente')
  const registros: TablaDbf['registros'] = []
  for (let i = 0; i < cantidad; i++) {
    let o = largoCabecera + i * largoRegistro
    if (o + largoRegistro > bytes.length) break
    if (bytes[o] === 0x2a) continue // registro marcado como borrado
    o++
    const reg: Record<string, ValorDbf> = {}
    for (const c of campos) {
      reg[c.nombre] = valor(c, bytes.subarray(o, o + c.longitud), decodificar)
      o += c.longitud
    }
    registros.push(reg)
  }
  return { campos, paginaDeCodigos, registros }
}

function valor(c: CampoDbf, b: Uint8Array, decodificar: DecodificadorTexto): ValorDbf {
  if (c.tipo === 'C') return decodificar(b).replace(/[\s\0]+$/, '')
  const t = decodificarLatin1(b).trim()
  if (c.tipo === 'N' || c.tipo === 'F') {
    if (t === '' || /^[*\s.-]+$/.test(t)) return null
    const n = Number(t)
    return Number.isFinite(n) ? n : null
  }
  if (c.tipo === 'D') return /^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : null
  if (c.tipo === 'L') return t === '' || t === '?' ? null : 'TtYy'.includes(t)
  return t
}

// ───────────────────────────── Escritura ─────────────────────────────

export type CodificadorTexto = (texto: string) => Uint8Array

/** Latin-1 con `?` donde no entra: respaldo cuando no se da un codificador. */
export const codificarLatin1: CodificadorTexto = (t) => Uint8Array.from(t, (c) => (c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 0x3f))

export interface OpcionesEscrituraDbf {
  /** Byte de la página de códigos de la cabecera (0 como los archivos del sistema anterior). */
  paginaDeCodigos?: number
  /** Fecha de la última actualización de la cabecera. */
  fecha?: Date
}

/** Texto de un campo numérico alineado a la derecha; lanza si el valor no entra en la longitud del campo. */
function numeroDbf(c: CampoDbf, v: number): string {
  // Redondeo «de escuela» (14586.55 → 14586.6): toFixed lo hace mal con los decimales que no son exactos en binario
  const k = 10 ** c.decimales
  const t = c.decimales ? (Math.sign(v) * Math.round(Math.abs(v) * k * (1 + 1e-12) + 1e-9) / k).toFixed(c.decimales) : String(Math.round(v))
  const texto = /^-0(\.0+)?$/.test(t) ? t.slice(1) : t
  if (texto.length > c.longitud) throw new Error(`El valor ${v} no entra en el campo ${c.nombre} (${c.longitud} posiciones)`)
  return texto.padStart(c.longitud, ' ')
}

/**
 * Escribe un archivo dBASE III (versión 0x03, sin memo) con las columnas y los registros dados. Los valores `null`
 * quedan en blanco. Un número que no entra en su campo es un error: no se trunca en silencio.
 */
export function escribirDbf(
  campos: CampoDbf[],
  registros: Array<Record<string, ValorDbf | undefined>>,
  codificar: CodificadorTexto = codificarLatin1,
  o: OpcionesEscrituraDbf = {}
): Uint8Array {
  const largoCabecera = 32 + 32 * campos.length + 1
  const largoRegistro = campos.reduce((s, c) => s + c.longitud, 1)
  const bytes = new Uint8Array(largoCabecera + largoRegistro * registros.length + 1)
  const vista = new DataView(bytes.buffer)
  const f = o.fecha ?? new Date()
  bytes[0] = 0x03
  bytes[1] = f.getFullYear() % 100
  bytes[2] = f.getMonth() + 1
  bytes[3] = f.getDate()
  vista.setUint32(4, registros.length, true)
  vista.setUint16(8, largoCabecera, true)
  vista.setUint16(10, largoRegistro, true)
  bytes[29] = o.paginaDeCodigos ?? 0
  campos.forEach((c, i) => {
    const d = 32 + 32 * i
    const nombre = codificarLatin1(c.nombre.slice(0, 10))
    bytes.set(nombre, d)
    bytes[d + 11] = c.tipo.charCodeAt(0)
    bytes[d + 16] = c.longitud
    bytes[d + 17] = c.decimales
  })
  bytes[largoCabecera - 1] = 0x0d
  let o2 = largoCabecera
  for (const r of registros) {
    bytes[o2] = 0x20
    let p = o2 + 1
    for (const c of campos) {
      const v = r[c.nombre]
      let b: Uint8Array
      if (c.tipo === 'C') {
        const t = codificar(v == null ? '' : String(v)).subarray(0, c.longitud)
        b = new Uint8Array(c.longitud).fill(0x20)
        b.set(t)
      } else if (c.tipo === 'N' || c.tipo === 'F') {
        b = codificarLatin1(typeof v === 'number' && Number.isFinite(v) ? numeroDbf(c, v) : ''.padStart(c.longitud, ' '))
      } else if (c.tipo === 'D') {
        b = codificarLatin1(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.replaceAll('-', '') : '        ')
      } else if (c.tipo === 'L') {
        b = codificarLatin1(v === true ? 'T' : v === false ? 'F' : '?')
      } else throw new Error(`Tipo de campo no soportado: ${c.tipo}`)
      bytes.set(b.subarray(0, c.longitud), p)
      p += c.longitud
    }
    o2 += largoRegistro
  }
  bytes[bytes.length - 1] = 0x1a
  return bytes
}
