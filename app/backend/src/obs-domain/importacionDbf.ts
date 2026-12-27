// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Importación de mareas desde los DBF del sistema legacy: decodificación de sus formatos numéricos, armado de una
// marea neutra (`MareaLegacy`) y validaciones previas (BR-DBF). Funciones puras: la lectura de archivos, el catálogo
// y la base los resuelve el proceso principal.
import type { TablaDbf, ValorDbf } from './dbf'
import { advertencia, error, type Hallazgo } from './validacion'

// ───────────────────────────── Decodificadores ─────────────────────────────

/** `DD.mmd`: grados, minutos y décima de minuto (47.339 = 47° 33,9′). Hemisferios fijos S y O. */
export function decodificarCoordenada(v: number | null | undefined): { grados: number; minutosX100: number } | null {
  if (v == null || !(v > 0)) return null
  const grados = Math.floor(v + 1e-9)
  const resto = Math.round((v - grados) * 1000)
  const minutos = Math.floor(resto / 10)
  if (minutos >= 60) return null
  return { grados, minutosX100: minutos * 100 + (resto % 10) * 10 }
}

/** `HH.mm` (7.45 = 07:45) a minutos desde la medianoche. */
export function decodificarHora(v: number | null | undefined): number | null {
  if (v == null || v < 0) return null
  const h = Math.floor(v + 1e-9)
  const m = Math.round((v - h) * 100)
  return h > 23 || m > 59 ? null : h * 60 + m
}

export interface ConteoTalla {
  talla: number
  machos: number
  hembras: number
  indeterminados: number
  total: number
}

/** Talla empaquetada: `[talla][machos 3][hembras 3][indeterminados 3][total 3]`. */
export function decodificarTalla(v: number | null | undefined): ConteoTalla | null {
  if (v == null || !(v >= 1e12)) return null
  const talla = Math.floor(v / 1e12)
  const r = v - talla * 1e12
  const machos = Math.floor(r / 1e9)
  const hembras = Math.floor((r % 1e9) / 1e6)
  const indeterminados = Math.floor((r % 1e6) / 1e3)
  const total = r % 1e3
  // Sin discriminar sexo (descarte, algunas especies): todo el conteo va en el total
  if (machos + hembras + indeterminados === 0) return { talla, machos, hembras, indeterminados: total, total }
  return { talla, machos, hembras, indeterminados, total }
}

/** Madurez de langostino: `MMMHHHIII` (machos maduros, hembras maduras, hembras impregnadas). */
export function decodificarMadurez(v: number | null | undefined): { machosMaduros: number; hembrasMaduras: number; hembrasImpregnadas: number } | null {
  if (v == null || !(v > 0)) return null
  return { machosMaduros: Math.floor(v / 1e6), hembrasMaduras: Math.floor((v % 1e6) / 1e3), hembrasImpregnadas: v % 1e3 }
}

/** Nombre del archivo: prefijo + marea + año de 2 dígitos (`C3626` = marea 36 de 2026). */
export function interpretarNombreDbf(nombre: string): { prefijo: string; marea: number; anio: number } | null {
  const m = /^([A-Z]{1,2})(\d+)(\d{2})\.DBF$/i.exec(nombre.trim())
  if (!m) return null
  return { prefijo: m[1]!.toUpperCase(), marea: Number(m[2]), anio: 2000 + Number(m[3]) }
}

export const sinAcentos = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

// ──────────────────────────── Marea neutra ────────────────────────────

export interface CapturaLegacy {
  codigo: string
  kgG: number
  descarteG: number
  /** Solo palangre (0 = sin dato) */
  piezas?: number | null
}

export interface LanceLegacy {
  nro: number
  fecha: string
  horaIni: number | null
  horaFin: number | null
  latIni: { grados: number; minutosX100: number } | null
  lonIni: { grados: number; minutosX100: number } | null
  latFin: { grados: number; minutosX100: number } | null
  lonFin: { grados: number; minutosX100: number } | null
  rumbo: number | null
  tiempo: number | null
  mar: number | null
  vientoDireccion: number | null
  /** Velocidad del viento en nudos (0 = sin dato) */
  vientoNudos: number | null
  profundidadIniX10: number | null
  profundidadFinX10: number | null
  presionX10: number | null
  temperaturaAireX10: number | null
  temperaturaSuperficieX10: number | null
  temperaturaFondoX10: number | null
  capturaTotalG: number | null
  descarteTotalG: number | null
  comentarios: string | null
  tarte: number | null
  velocidadX10: number | null
  cableFiladoM: number | null
  aberturaVerticalX10: number | null
  mallaAlasMm: number | null
  mallaCopoMm: number | null
  mallaSobrecopoMm: number | null
  distanciaAlasX10: number | null
  distanciaPortonesX10: number | null
  /** Millas náuticas cuadradas; solo al exportar (el importador la ignora) */
  areaBarridaMn2?: number | null
  capturas: CapturaLegacy[]
  /** Palangre: `fecha`, `horaIni` y la posición inicial son del filado; `horaFin` y la final, del virado */
  palangre?: PalangreLegacy
}

type Coordenada = { grados: number; minutosX100: number } | null

export interface PalangreLegacy {
  fechaFinFilado: string
  horaFinFilado: number | null
  latFinFilado: Coordenada
  lonFinFilado: Coordenada
  profundidadFinFiladoM: number | null
  fechaVirado: string | null
  fechaFinVirado: string | null
  horaIniVirado: number | null
  latIniVirado: Coordenada
  lonIniVirado: Coordenada
  profundidadIniViradoM: number | null
  rumboVirado: number | null
  /** Lo que no cambia de un lance a otro: arma los palangres de la marea */
  fijo: {
    modalidad: string | null
    materialLineaMadre: string | null
    anzuelosPorTramo: number | null
    largoBrazoladaMX10: number | null
    separacionBrazoladasMX10: number | null
    tipoAnzuelo: string | null
    largoAnzueloMm: number | null
    anchoAnzueloMm: number | null
  }
  largoLineaMadreM: number | null
  tramosLineaMadre: number | null
  anzuelosTotal: number | null
  anzuelosConCarnada: number | null
  anzuelosSinCarnada: number | null
  carnada: string | null
}

export interface MuestraLegacy {
  lance: number
  codigo: string
  nombre: string
  descarte: boolean
  pesoMuestraG: number | null
  tallas: ConteoTalla[]
  intervalo: number
  /** Tallas fuera de su columna que se corrigieron, o repetidas que se sumaron */
  correcciones?: string[]
}

export interface EjemplarLegacy {
  lance: number
  nombreCientifico: string
  nro: number
  largoTotal: number | null
  largoEstandar: number | null
  pesoTotalGX10: number | null
  pesoEvisceradoGX10: number | null
  pesoGonadaGX10: number | null
  pesoHigadoGX10: number | null
  sexo: number | null
  estadio: number | null
  replecion: number | null
  contenido: string | null
  edad: number | null
}

export interface ProduccionLegacy {
  fecha: string
  especie: string
  producto: string
  categoria: string | null
  operarios: number | null
  factorX100: number | null
  pesoG: number
}

export interface MadurezLegacy {
  lance: number
  tallas: Array<{ talla: number; machosMaduros: number; hembrasMaduras: number; hembrasImpregnadas: number }>
}

export interface MareaLegacy {
  /** Sin dato, arrastre */
  tipoArte?: 'arrastre' | 'palangre'
  barcos: string[]
  /** Señal distintiva del buque (IDENTIFIC del C de palangre) */
  senal?: string
  mareas: number[]
  lances: LanceLegacy[]
  muestras: MuestraLegacy[]
  ejemplares: EjemplarLegacy[]
  produccion: ProduccionLegacy[]
  madurez: MadurezLegacy[]
}

export interface TablasLegacy {
  c?: TablaDbf
  m?: TablaDbf
  md?: TablaDbf
  x?: TablaDbf
  s?: TablaDbf
  l?: TablaDbf
  p?: TablaDbf
}

export interface HallazgoDbf extends Hallazgo {
  /** Dónde: archivo y registro (`C: lance 12`). */
  donde: string
}

const num = (v: ValorDbf | undefined): number | null => (typeof v === 'number' ? v : null)
const txt = (v: ValorDbf | undefined): string => (typeof v === 'string' ? v.trim() : '')
const codigo10 = (v: ValorDbf | undefined): string => (typeof v === 'number' && v > 0 ? String(Math.round(v)).padStart(10, '0') : '')
const kgAG = (v: number | null) => (v == null ? null : Math.round(v * 1000))
const x10 = (v: number | null) => (v == null ? null : Math.round(v * 10))
/** Fecha `AAAA-MM-DD` válida o null. */
const fecha = (v: ValorDbf | undefined) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)

const masDias = (f: string, d: number) => new Date(Date.parse(`${f}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10)
/** El día de fin de una maniobra: el de inicio, o el siguiente si cruzó la medianoche. */
const diaDeFin = (f: string, ini: number | null, fin: number | null) => (ini != null && fin != null && fin < ini ? masDias(f, 1) : f)
/** En el legacy el 0 es «sin dato». */
const dato = (v: ValorDbf | undefined) => num(v) || null

/** El archivo C de palangre se llama igual que el de arrastre: se reconoce por sus campos. */
export const esCapturaDePalangre = (t: TablaDbf | undefined) => !!t?.campos.some((c) => c.nombre === 'FECHA_FI')

function lancesDePalangre(t: TablaDbf): LanceLegacy[] {
  const lances: LanceLegacy[] = []
  for (const r of t.registros) {
    const nro = num(r.LANCE)
    const f = fecha(r.FECHA_FI)
    if (nro == null || !f) continue
    const capturas: CapturaLegacy[] = []
    for (let i = 1; i <= 10; i++) {
      const cod = codigo10(r[`ESPECIE_${i}`])
      const kg = num(r[`KG_${i}`])
      if (!cod && !kg) continue
      capturas.push({ codigo: cod, kgG: kgAG(kg) ?? 0, descarteG: kgAG(num(r[`DESCAR_${i}`])) ?? 0, piezas: dato(r[`PIEZA_${i}`]) })
    }
    const horaIni = decodificarHora(num(r.HORA_INI_F))
    const horaFinFilado = decodificarHora(num(r.HORA_FIN_F))
    const fechaVirado = fecha(r.FECHA_VI)
    const horaIniVirado = decodificarHora(num(r.HORA_INI_V))
    const horaFin = decodificarHora(num(r.HORA_FIN_V))
    const presion = num(r.PRESION_B)
    const con = num(r.ANZ_CCARN)
    const sin = num(r.ANZ_SCARN)
    const x10Dato = (v: ValorDbf | undefined) => x10(dato(v))
    lances.push({
      nro, fecha: f, horaIni, horaFin,
      latIni: decodificarCoordenada(num(r.LAT_INIC_F)), lonIni: decodificarCoordenada(num(r.LONG_IN_F)),
      latFin: decodificarCoordenada(num(r.LAT_FIN_V)), lonFin: decodificarCoordenada(num(r.LONG_FI_V)),
      rumbo: null, tiempo: num(r.TIEMPO), mar: num(r.MAR), vientoDireccion: num(r.DIR_VIENTO), vientoNudos: num(r.VEL_VIENTO),
      profundidadIniX10: x10Dato(r.PROF_INI_F), profundidadFinX10: x10Dato(r.PROF_FIN_V),
      presionX10: presion ? x10(presion) : null,
      temperaturaAireX10: x10Dato(r.TMP_AIRE), temperaturaSuperficieX10: x10Dato(r.TMP_MAR_S), temperaturaFondoX10: null,
      capturaTotalG: capturas.reduce((s, c) => s + c.kgG, 0), descarteTotalG: capturas.reduce((s, c) => s + c.descarteG, 0),
      comentarios: txt(r.OBSERVAC) || null, tarte: 0,
      velocidadX10: null, cableFiladoM: null, aberturaVerticalX10: null, mallaAlasMm: null, mallaCopoMm: null,
      mallaSobrecopoMm: null, distanciaAlasX10: null, distanciaPortonesX10: null,
      capturas,
      palangre: {
        fechaFinFilado: diaDeFin(f, horaIni, horaFinFilado), horaFinFilado,
        latFinFilado: decodificarCoordenada(num(r.LAT_FIN_F)), lonFinFilado: decodificarCoordenada(num(r.LONG_FI_F)),
        profundidadFinFiladoM: dato(r.PROF_FIN_F),
        fechaVirado, fechaFinVirado: fechaVirado && diaDeFin(fechaVirado, horaIniVirado, horaFin), horaIniVirado,
        latIniVirado: decodificarCoordenada(num(r.LAT_INIC_V)), lonIniVirado: decodificarCoordenada(num(r.LONG_IN_V)),
        profundidadIniViradoM: dato(r.PROF_INI_V), rumboVirado: num(r.RUMBO),
        fijo: {
          modalidad: txt(r.TIP_PALAN) || null, materialLineaMadre: txt(r.MATERIAL) || null, anzuelosPorTramo: dato(r.BRZ_NXTRMO),
          largoBrazoladaMX10: x10Dato(r.BRZ_LARGO), separacionBrazoladasMX10: x10Dato(r.BRZ_SEPAR),
          // Centímetros en el DBF, milímetros en la app
          tipoAnzuelo: txt(r.ANZ_TIPO) || null, largoAnzueloMm: x10Dato(r.ANZ_LARGO), anchoAnzueloMm: x10Dato(r.ANZ_ANCHO)
        },
        largoLineaMadreM: dato(r.LM_LARGO), tramosLineaMadre: dato(r.LM_TRAMOS), anzuelosTotal: dato(r.ANZ_NTOTAL),
        // Los dos en 0 es «sin dato»; con uno cargado, el 0 del otro es un dato
        anzuelosConCarnada: con || sin ? con : null, anzuelosSinCarnada: con || sin ? sin : null,
        carnada: txt(r.CARNADA) || null
      }
    })
  }
  return lances
}

/**
 * Las columnas de tallas van en orden y de a un intervalo. Una talla que no sigue a la anterior pero deja justo el
 * hueco para la siguiente está mal escrita (el programa anterior lo hace en la octava columna) y se corrige; las que
 * quedan repetidas se suman.
 */
export function ordenarTallas(tallas: ConteoTalla[], intervalo: number): { tallas: ConteoTalla[]; correcciones: string[] } {
  const correcciones: string[] = []
  const t = tallas.map((x) => ({ ...x }))
  for (let i = 1; i + 1 < t.length; i++) {
    const esperada = t[i - 1]!.talla + intervalo
    if (t[i]!.talla !== esperada && t[i + 1]!.talla === esperada + intervalo) {
      correcciones.push(`la talla ${t[i]!.talla} entre ${t[i - 1]!.talla} y ${t[i + 1]!.talla} se tomó como ${esperada}`)
      t[i]!.talla = esperada
    }
  }
  const porTalla = new Map<number, ConteoTalla>()
  for (const x of t) {
    const y = porTalla.get(x.talla)
    if (!y) porTalla.set(x.talla, x)
    else {
      correcciones.push(`la talla ${x.talla} estaba repetida y se sumó`)
      y.machos += x.machos
      y.hembras += x.hembras
      y.indeterminados += x.indeterminados
      y.total += x.total
    }
  }
  return { tallas: [...porTalla.values()], correcciones }
}

/** Arma la marea neutra desde las tablas. Las muestras `X` (tallas 91–150) se suman a su muestra de `M`. */
export function armarMareaLegacy(t: TablasLegacy): MareaLegacy {
  const palangre = esCapturaDePalangre(t.c)
  const lances: LanceLegacy[] = palangre ? lancesDePalangre(t.c!) : []
  for (const r of (palangre ? [] : t.c?.registros) ?? []) {
    const nro = num(r.LANCE)
    const f = fecha(r.FECHA)
    if (nro == null || !f) continue
    const capturas: CapturaLegacy[] = []
    for (let i = 1; i <= 25; i++) {
      const cod = codigo10(r[`ESPECIE_${i}`])
      const kg = num(r[`KG_${i}`])
      if (!cod && !kg) continue
      capturas.push({ codigo: cod, kgG: kgAG(kg) ?? 0, descarteG: kgAG(num(r[`DESCAR_${i}`])) ?? 0 })
    }
    const presion = num(r.PRESION_B)
    lances.push({
      nro, fecha: f,
      horaIni: decodificarHora(num(r.HORA_INIC)), horaFin: decodificarHora(num(r.HORA_FINAL)),
      latIni: decodificarCoordenada(num(r.LAT_INIC)), lonIni: decodificarCoordenada(num(r.LONG_INIC)),
      latFin: decodificarCoordenada(num(r.LAT_FINAL)), lonFin: decodificarCoordenada(num(r.LONG_FINAL)),
      rumbo: num(r.RUMBO), tiempo: num(r.TIEMPO), mar: num(r.MAR),
      vientoDireccion: num(r.DIR_VIENTO), vientoNudos: num(r.VEL_VIENTO),
      profundidadIniX10: x10(num(r.PROF_INIC)), profundidadFinX10: x10(num(r.PROF_FINAL)),
      presionX10: presion ? x10(presion) : null,
      temperaturaAireX10: x10(num(r.TMP_A_SECO) || null), temperaturaSuperficieX10: x10(num(r.TMP_MAR_S) || null), temperaturaFondoX10: x10(num(r.TMP_MAR_F) || null),
      capturaTotalG: kgAG(num(r.CAPT_TOTAL)) || null, descarteTotalG: kgAG(num(r.DESCARTE)),
      comentarios: txt(r.OBSERVAC) || null, tarte: num(r.TARTE),
      velocidadX10: x10(num(r.VEL_ARRAS)), cableFiladoM: num(r.CAB_FILAD), aberturaVerticalX10: x10(num(r.ABER_VERT)),
      mallaAlasMm: num(r.MALL_ALAS), mallaCopoMm: num(r.MALL_COPO), mallaSobrecopoMm: num(r.MALL_SOBRE),
      distanciaAlasX10: x10(num(r.DIST_ALAS)), distanciaPortonesX10: x10(num(r.DIST_E_POR)),
      capturas
    })
  }

  const muestras: MuestraLegacy[] = []
  const leerMuestras = (tabla: TablaDbf | undefined, descarte: boolean) => {
    for (const r of tabla?.registros ?? []) {
      const lance = num(r.LANCE)
      if (lance == null) continue
      const tallas: ConteoTalla[] = []
      for (let i = 1; i <= 90; i++) {
        const c = decodificarTalla(num(r[`TALLA_${i}`]))
        if (c) tallas.push(c)
      }
      muestras.push({
        lance, codigo: codigo10(r.COD_ESPEC), nombre: txt(r.ESPECIE), descarte,
        pesoMuestraG: kgAG(num(r.PESO_MUES)), tallas, intervalo: num(r.INTERVALO) ?? 1
      })
    }
  }
  leerMuestras(t.m, false)
  leerMuestras(t.md, true)
  // X: continúa la muestra de M con las tallas 91 a 150
  const usadas = new Set<MuestraLegacy>()
  for (const r of t.x?.registros ?? []) {
    const lance = num(r.LANCE)
    const cod = codigo10(r.COD_ESPEC)
    const m = muestras.find((x) => !x.descarte && x.lance === lance && x.codigo === cod && !usadas.has(x))
    if (!m) continue
    usadas.add(m)
    for (let i = 91; i <= 150; i++) {
      const c = decodificarTalla(num(r[`TALLA_${i}`]))
      if (c) m.tallas.push(c)
    }
  }

  for (const m of muestras) {
    const { tallas, correcciones } = ordenarTallas(m.tallas, m.intervalo || 1)
    m.tallas = tallas
    if (correcciones.length) m.correcciones = correcciones
  }

  const ejemplares: EjemplarLegacy[] = []
  // En palangre el peso total y el eviscerado vienen en kg
  const enGramos = (v: number | null) => (v == null || !palangre ? v : v * 1000)
  for (const r of t.s?.registros ?? []) {
    const lance = num(r.LANCE)
    if (lance == null) continue
    ejemplares.push({
      lance, nombreCientifico: txt(r.ESPECIE), nro: num(r.NEJEMPLAR) ?? ejemplares.length + 1,
      largoTotal: num(r.LARGO_TOT), largoEstandar: num(r.LARGO_STA), pesoTotalGX10: x10(enGramos(num(r.PESO_TOT))),
      pesoEvisceradoGX10: x10(enGramos(num(r.PESO_VAC))), pesoGonadaGX10: x10(num(r.PESO_GON)), pesoHigadoGX10: x10(num(r.PESO_HIG)),
      sexo: num(r.SEXO), estadio: num(r.ESTADIO), replecion: num(r.REPLESION), contenido: txt(r.CONTENIDO) || null, edad: num(r.EDAD)
    })
  }

  const madurez: MadurezLegacy[] = []
  for (const r of t.l?.registros ?? []) {
    const lance = num(r.LANCE)
    if (lance == null) continue
    const tallas: MadurezLegacy['tallas'] = []
    for (let i = 1; i <= 70; i++) {
      const d = decodificarMadurez(num(r[`TALLA_${i}`]))
      if (d) tallas.push({ talla: i, ...d })
    }
    madurez.push({ lance, tallas })
  }

  const produccion: ProduccionLegacy[] = []
  for (const r of t.p?.registros ?? []) {
    const f = fecha(r.FECHA)
    const kilos = num(r.KILOS)
    if (!f || kilos == null) continue
    const factor = num(r.FACTOR)
    produccion.push({
      fecha: f, especie: txt(r.ESPECIE), producto: txt(r.PRODUCTO), categoria: txt(r.CATEGORIA) === '000' ? null : txt(r.CATEGORIA) || null,
      operarios: num(r.OPERARIOS), factorX100: factor == null ? null : Math.round(factor * 100), pesoG: Math.round(kilos * 1000)
    })
  }

  const distintos = (xs: Array<ValorDbf | undefined>) => [...new Set(xs.filter((x) => x != null && x !== ''))]
  const filas = [t.c, t.m, t.p].flatMap((x) => x?.registros ?? [])
  return {
    tipoArte: palangre ? 'palangre' : 'arrastre',
    barcos: distintos(filas.map((r) => txt(r.BARCO))) as string[],
    senal: filas.map((r) => txt(r.IDENTIFIC)).find(Boolean) || undefined,
    mareas: distintos(filas.map((r) => num(r.MAREA))) as number[],
    lances, muestras, ejemplares, produccion, madurez
  }
}

// ───────────────────────────── Validaciones ─────────────────────────────

const PROFUNDIDAD_MAXIMA_ARRASTRE_X10 = 20000

export interface OpcionesValidacion {
  /** Número de marea del nombre de los archivos. */
  marea: number
  /** Si el descarte viene en porcentaje, ya convertido a kg (aviso). */
  descarteEnPorcentaje?: boolean
}

export type UnidadDescarte = 'kg' | 'porcentaje'

/**
 * Convierte a kg el descarte que viene en porcentaje. La unidad es la de las columnas por especie; el total del lance
 * puede venir en kg aunque aquellas estén en porcentaje, así que se rearma con ellas. Sin `unidad`, se deduce
 * (consenso > 80 % de los lances que permiten saberlo). Devuelve si convirtió.
 */
export function normalizarDescarte(m: MareaLegacy, unidad?: UnidadDescarte): { convertido: boolean; mezclado: boolean } {
  // Los valores se leyeron como kg: un 60 % es 60 000 «gramos»
  const aKg = (porcentaje: number, capturaG: number) => Math.round((porcentaje * capturaG) / 100_000)
  let pct = 0
  let kg = 0
  for (const l of m.lances) {
    const suma = l.capturas.reduce((s, c) => s + c.descarteG, 0)
    const total = l.descarteTotalG
    let esPorcentaje: boolean | null = null
    if (suma && total) {
      // El total dice cuál de las dos lecturas de las especies es la buena
      const comoPorcentaje = l.capturas.reduce((s, c) => s + aKg(c.descarteG, c.kgG), 0)
      if (l.capturas.some((c) => c.descarteG > c.kgG)) esPorcentaje = true
      else if (comoPorcentaje !== suma) esPorcentaje = Math.abs(comoPorcentaje - total) < Math.abs(suma - total)
    }
    // Un descarte mayor que la captura solo puede ser un porcentaje
    else if (suma) esPorcentaje = l.capturas.some((c) => c.descarteG > c.kgG) ? true : null
    else if (total && l.capturaTotalG) esPorcentaje = total > l.capturaTotalG
    if (esPorcentaje === true) pct++
    else if (esPorcentaje === false) kg++
  }
  if (unidad === 'kg' || (!unidad && !pct)) return { convertido: false, mezclado: false }
  if (!unidad && pct / (pct + kg) <= 0.8) return { convertido: false, mezclado: true }
  for (const l of m.lances) {
    const porEspecie = l.capturas.some((c) => c.descarteG)
    for (const c of l.capturas) if (c.descarteG) c.descarteG = aKg(c.descarteG, c.kgG)
    if (porEspecie) l.descarteTotalG = l.capturas.reduce((s, c) => s + c.descarteG, 0)
    else if (l.capturaTotalG != null && l.descarteTotalG) l.descarteTotalG = aKg(l.descarteTotalG, l.capturaTotalG)
  }
  return { convertido: true, mezclado: false }
}

/** Granadero comercial: el de la producción cuando ningún granadero se capturó en la marea. */
export const CODIGO_GRANADERO = '7210090401'

export interface EspecieCandidata {
  id: string
  codigo: string
  /** Nombre vulgar y científico, ya normalizados como el nombre que se busca */
  claves: string[]
  frecuente: boolean
}

/** Cómo se eligió la especie: `unica` y `capturada` no dejan dudas; las demás se avisan. */
export type MotivoEspecie = 'unica' | 'capturada' | 'mayor-captura' | 'granadero' | 'frecuente' | 'codigo-menor'

export interface EspecieResuelta {
  id: string
  codigo: string
  motivo: MotivoEspecie
  /** Códigos de las otras especies que tienen el mismo nombre */
  otros: string[]
}

/**
 * La producción nombra la especie por su nombre (vulgar o científico) y varios códigos pueden compartirlo. Se elige:
 * 1. si hay uno solo, ese;
 * 2. entre los que se capturaron en la marea (`capturaG`, por código): si es uno, ese; si son varios, el de mayor captura;
 * 3. si ninguno se capturó: el granadero comercial para «granadero»; si no, el marcado como frecuente; si no, el de menor código.
 * `clave` va normalizada igual que las `claves` de las candidatas. Devuelve null si ninguna tiene ese nombre.
 */
export function resolverEspeciePorNombre(clave: string, candidatas: EspecieCandidata[], capturaG: ReadonlyMap<string, number>): EspecieResuelta | null {
  const iguales = candidatas.filter((e) => e.claves.includes(clave)).toSorted((a, b) => a.codigo.localeCompare(b.codigo))
  const resolver = (e: EspecieCandidata, motivo: MotivoEspecie): EspecieResuelta => ({
    id: e.id, codigo: e.codigo, motivo, otros: iguales.filter((x) => x !== e).map((x) => x.codigo)
  })
  if (!iguales.length) return null
  if (iguales.length === 1) return resolver(iguales[0]!, 'unica')
  const capturadas = iguales.filter((e) => (capturaG.get(e.codigo) ?? 0) > 0)
  if (capturadas.length === 1) return resolver(capturadas[0]!, 'capturada')
  if (capturadas.length > 1) return resolver(capturadas.toSorted((a, b) => (capturaG.get(b.codigo) ?? 0) - (capturaG.get(a.codigo) ?? 0))[0]!, 'mayor-captura')
  const granadero = clave === 'granadero' ? iguales.find((e) => e.codigo === CODIGO_GRANADERO) : undefined
  if (granadero) return resolver(granadero, 'granadero')
  const frecuente = iguales.find((e) => e.frecuente)
  return frecuente ? resolver(frecuente, 'frecuente') : resolver(iguales[0]!, 'codigo-menor')
}


/** Validaciones de la marea por sí sola (sin catálogo ni etapas). */
export function validarMareaLegacy(m: MareaLegacy, tablas: TablasLegacy, o: OpcionesValidacion): HallazgoDbf[] {
  const h: HallazgoDbf[] = []
  const e = (codigo: string, donde: string, mensaje: string) => h.push({ ...error(codigo, mensaje), donde })
  const a = (codigo: string, donde: string, mensaje: string) => h.push({ ...advertencia(codigo, mensaje), donde })

  if (!tablas.c) e('BR-DBF-001', 'Archivos', 'Falta el archivo de captura (C)')
  else if (!m.lances.length) e('BR-DBF-001', 'C', 'El archivo de captura no tiene lances')
  if (!tablas.m) a('BR-DBF-002', 'Archivos', 'No hay archivo de muestras (M): la marea se importa sin muestras de tallas')
  if (!tablas.p) a('BR-DBF-002', 'Archivos', 'No hay archivo de producción (P): la marea se importa sin producción')

  if (m.barcos.length > 1) e('BR-DBF-003', 'Archivos', `Los archivos mezclan buques: ${m.barcos.join(', ')}`)
  if (m.mareas.length > 1 || (m.mareas.length === 1 && m.mareas[0] !== o.marea)) {
    e('BR-DBF-003', 'Archivos', `El número de marea de los datos (${m.mareas.join(', ')}) no coincide con el del nombre de los archivos (${o.marea})`)
  }

  const palangre = m.tipoArte === 'palangre'
  const maxima = palangre ? 50000 : PROFUNDIDAD_MAXIMA_ARRASTRE_X10
  if (palangre && m.ejemplares.some((x) => x.pesoTotalGX10)) a('BR-DBF-028', 'S', 'Los pesos de la submuestra venían en kg y se convierten a gramos')
  const nros = new Set<number>()
  for (const l of m.lances) {
    const d = `C: lance ${l.nro}`
    if (nros.has(l.nro)) e('BR-DBF-004', d, 'Lance duplicado')
    nros.add(l.nro)
    if (!palangre && l.horaIni != null && l.horaFin != null && l.horaFin === l.horaIni) a('BR-DBF-005', d, 'La hora de fin es igual a la de inicio')
    if (l.horaIni == null) a('BR-DBF-005', d, 'No tiene hora de inicio')
    if (!l.latIni || !l.lonIni) a('BR-DBF-006', d, 'No tiene la posición de inicio')
    for (const p of [l.profundidadIniX10, l.profundidadFinX10]) {
      if (p != null && p > maxima) e('BR-DBF-007', d, `La profundidad supera los ${maxima / 10} m`)
    }
    const suma = l.capturas.reduce((s, c) => s + c.kgG, 0)
    if (l.capturaTotalG != null && Math.abs(suma - l.capturaTotalG) > 100) {
      a('BR-DBF-008', d, `La captura total (${l.capturaTotalG / 1000} kg) no coincide con la suma de las especies (${suma / 1000} kg)`)
    }
    if (l.descarteTotalG != null && l.capturaTotalG != null && l.descarteTotalG > l.capturaTotalG) {
      e('BR-DBF-009', d, 'El descarte es mayor que la captura')
    }
    for (const c of l.capturas) {
      if (!c.codigo) e('BR-DBF-010', d, `Una especie con ${c.kgG / 1000} kg no tiene código`)
      if (c.descarteG > c.kgG) e('BR-DBF-009', d, `Especie ${c.codigo}: el descarte es mayor que la captura`)
    }
    const repetidas = l.capturas.map((c) => c.codigo).filter((c, i, v) => c && v.indexOf(c) !== i)
    for (const c of new Set(repetidas)) e('BR-DBF-010', d, `La especie ${c} está repetida`)
  }

  for (const mu of m.muestras) {
    const d = `${mu.descarte ? 'MD' : 'M'}: lance ${mu.lance}, ${mu.nombre || mu.codigo}`
    const lance = m.lances.find((l) => l.nro === mu.lance)
    if (!lance) e('BR-DBF-011', d, 'La muestra es de un lance que no está en el archivo de captura')
    else if (mu.codigo && !lance.capturas.some((c) => c.codigo === mu.codigo)) {
      a('BR-DBF-012', d, 'La especie de la muestra no figura en la captura del lance')
    }
    if (!mu.codigo) e('BR-DBF-010', d, 'La muestra no tiene código de especie')
    if (mu.correcciones) a('BR-DBF-029', d, `Tallas corregidas: ${mu.correcciones.join('; ')}`)
    if (!mu.tallas.length) a('BR-DBF-013', d, 'La muestra no tiene tallas')
    if (mu.pesoMuestraG == null || mu.pesoMuestraG <= 0) a('BR-DBF-013', d, 'La muestra no tiene peso')
    for (const t of mu.tallas) {
      if (t.machos + t.hembras + t.indeterminados !== t.total && t.machos + t.hembras > 0) {
        a('BR-DBF-013', d, `Talla ${t.talla}: el total no coincide con la suma de machos, hembras e indeterminados`)
        break
      }
    }
  }

  for (const s of new Set(m.ejemplares.map((x) => `${x.lance}|${x.nombreCientifico}`))) {
    const [lance, nombre] = s.split('|') as [string, string]
    const d = `S: lance ${lance}, ${nombre}`
    if (!m.lances.some((l) => l.nro === Number(lance))) e('BR-DBF-014', d, 'La submuestra es de un lance que no está en el archivo de captura')
    else if (!m.muestras.some((x) => !x.descarte && x.lance === Number(lance) && sinAcentos(x.nombre) === sinAcentos(nombre))) {
      e('BR-DBF-014', d, 'La submuestra no tiene la muestra de captura de su lance y especie')
    }
  }
  for (const e2 of m.ejemplares) {
    if (e2.largoTotal != null && e2.largoEstandar != null && e2.largoEstandar > e2.largoTotal) {
      a('BR-DBF-015', `S: lance ${e2.lance}, ejemplar ${e2.nro}`, 'El largo estándar es mayor que el total')
    }
  }

  for (const x of m.madurez) {
    if (!m.lances.some((l) => l.nro === x.lance)) e('BR-DBF-016', `L: lance ${x.lance}`, 'La madurez es de un lance que no está en el archivo de captura')
  }
  for (const p of m.produccion) {
    if (!(p.pesoG > 0)) a('BR-DBF-017', `P: ${p.fecha}, ${p.especie}`, 'Registro de producción sin peso')
  }
  return h
}
