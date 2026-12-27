// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Exportación de una marea de arrastre a los DBF del sistema legacy (docs/importacion-exportacion-dbf.md §4): es el
// camino inverso de `armarMareaLegacy`. Recibe la marea neutra, con las unidades que usan esos archivos (kg, cm o mm,
// coordenadas decodificadas), y arma las tablas con la estructura exacta de cada archivo. Funciones puras: leer la
// base, elegir la carpeta y escribir los archivos lo resuelve el proceso principal.
import type { CampoDbf, TablaDbf, ValorDbf } from './dbf'
import type { ConteoTalla, EjemplarLegacy, LanceLegacy, MareaLegacy, MuestraLegacy, TablasLegacy } from './importacionDbf'

// ───────────────────────────── Codificadores ─────────────────────────────

/** Inversa de `decodificarCoordenada`: 47° 33,9′ → 47.339 (minutos y décima de minuto). */
export function codificarCoordenada(c: { grados: number; minutosX100: number } | null | undefined): number {
  if (!c) return 0
  let decimas = Math.round(c.minutosX100 / 10)
  let grados = c.grados
  if (decimas >= 600) {
    decimas -= 600
    grados += 1
  }
  return Math.round((grados + Math.floor(decimas / 10) / 100 + (decimas % 10) / 1000) * 1000) / 1000
}

/** Inversa de `decodificarHora`: minutos desde la medianoche → `HH.mm`. */
export function codificarHora(minutos: number | null | undefined): number {
  if (minutos == null || minutos < 0) return 0
  return Math.round((Math.floor(minutos / 60) + (minutos % 60) / 100) * 100) / 100
}

/** Talla empaquetada `[talla][M 3][H 3][I 3][T 3]`. Sin sexo (`sexada` falso) todo el conteo va al total. */
export function codificarTalla(talla: number, c: { machos: number; hembras: number; indeterminados: number }, sexada: boolean): number | null {
  const total = c.machos + c.hembras + c.indeterminados
  const [m, h, i] = sexada ? [c.machos, c.hembras, c.indeterminados] : [0, 0, 0]
  if (talla > 999 || [m, h, i, total].some((x) => x > 999)) return null
  return talla * 1e12 + m * 1e9 + h * 1e6 + i * 1e3 + total
}

/** Madurez de langostino `MMMHHHIII`; null si algún conteo pasa de 999. */
export function codificarMadurez(m: { machosMaduros: number; hembrasMaduras: number; hembrasImpregnadas: number }): number | null {
  if ([m.machosMaduros, m.hembrasMaduras, m.hembrasImpregnadas].some((x) => x > 999)) return null
  return m.machosMaduros * 1e6 + m.hembrasMaduras * 1e3 + m.hembrasImpregnadas
}

type Coord = { grados: number; minutosX100: number } | null | undefined

/**
 * Área estadística: grados de latitud ×100 más los de longitud, y un decimal que dice en qué cuarto del cuadro de
 * 1° cae la posición inicial (medido en los archivos reales): .1 lat < 30′ y lon ≥ 30′, .2 ambas < 30′,
 * .3 ambas ≥ 30′, .4 lat ≥ 30′ y lon < 30′.
 */
export function areaEstadistica(lat: Coord, lon: Coord): number {
  if (!lat || !lon) return 0
  const norte = lat.minutosX100 >= 3000
  const este = lon.minutosX100 >= 3000
  return lat.grados * 100 + lon.grados + (norte ? (este ? 0.3 : 0.4) : este ? 0.1 : 0.2)
}

// ───────────────────────────── Estructura de los archivos ─────────────────────────────

const C = (nombre: string, longitud: number): CampoDbf => ({ nombre, tipo: 'C', longitud, decimales: 0 })
const N = (nombre: string, longitud: number, decimales = 0): CampoDbf => ({ nombre, tipo: 'N', longitud, decimales })
const D = (nombre: string): CampoDbf => ({ nombre, tipo: 'D', longitud: 8, decimales: 0 })
const tallas = (desde: number, hasta: number, longitud: number) => Array.from({ length: hasta - desde + 1 }, (_, i) => N(`TALLA_${desde + i}`, longitud))

/** Máximo de especies por lance en el archivo de capturas del sistema anterior. */
export const MAXIMO_ESPECIES_POR_LANCE = 25
/** Tallas por registro de `M` / `MD` y total con `X`. */
export const TALLAS_EN_M = 90
export const TALLAS_MAXIMAS = 150

export const CAMPOS_C: CampoDbf[] = [
  C('BARCO', 20), N('MAREA', 3), N('LANCE', 3), N('MUS', 1), N('ESTAC_GRAL', 4), D('FECHA'), N('HORA_INIC', 5, 2), N('HORA_FINAL', 5, 2),
  N('LAT_INIC', 6, 3), N('LAT_FINAL', 6, 3), N('LONG_INIC', 6, 3), N('LONG_FINAL', 6, 3), N('ESTRATO', 4), N('RUMBO', 3), N('TIEMPO', 2), N('MAR', 2),
  N('EDAD_LUNA', 2), N('LUZ', 2), N('DIR_VIENTO', 3), N('VEL_VIENTO', 2), N('PROF_INIC', 4), N('PROF_FINAL', 4), N('TMP_A_SECO', 5, 2), N('TMP_A_HUM', 5, 2),
  N('TMP_MAR_S', 5, 2), N('TMP_MAR_F', 5, 2), N('PRESION_B', 6, 1), N('CAPT_TOTAL', 10, 1), N('DESCARTE', 10, 1), C('OBSERVAC', 50), N('TARTE', 2), N('NARTE', 2),
  N('VEL_ARRAS', 4, 2), N('AREA_BARR', 8, 5), N('CAB_FILAD', 4), N('DIST_ALAS', 5, 1), N('ABER_VERT', 4, 1), N('MALL_ALAS', 4), N('MALL_COPO', 3), N('MALL_SOBRE', 3), N('DIST_E_POR', 5, 1),
  ...Array.from({ length: MAXIMO_ESPECIES_POR_LANCE }, (_, i) => [N(`ESPECIE_${i + 1}`, 10), N(`KG_${i + 1}`, 9, 2), N(`DESCAR_${i + 1}`, 9, 2)]).flat()
]

const CAMPOS_M_CABECERA: CampoDbf[] = [
  C('BARCO', 20), D('FECHA'), N('MAREA', 3), N('LANCE', 3), C('ESPECIE', 34), N('COD_ESPEC', 10), N('FUENTE', 1), N('TARTE', 2), N('AREA', 6, 1),
  N('PRIM_TALLA', 3), N('ULT_TALLA', 3), N('INTERVALO', 2), N('PESO_MUES', 7, 2), N('FACT_POND', 17, 4)
]
export const CAMPOS_M: CampoDbf[] = [...CAMPOS_M_CABECERA, ...tallas(1, TALLAS_EN_M, 15)]
export const CAMPOS_X: CampoDbf[] = [...CAMPOS_M_CABECERA, ...tallas(TALLAS_EN_M + 1, TALLAS_MAXIMAS, 15)]

export const CAMPOS_S: CampoDbf[] = [
  C('BARCO', 20), N('MAREA', 3), N('LANCE', 3), D('FECHA'), N('TARTE', 2), N('FUENTE', 1), N('AREA', 6, 1), C('ESPECIE', 24), N('NEJEMPLAR', 3),
  N('LARGO_TOT', 3), N('LARGO_STA', 3), N('PESO_TOT', 7, 1), N('PESO_VAC', 6, 1), N('SEXO', 1), N('ESTADIO', 1), N('PESO_GON', 6, 2), N('PESO_HIG', 6, 2),
  N('REPLESION', 1), C('CONTENIDO', 30), N('EDAD', 2), N('R_TOTAL', 4, 2)
]

export const CAMPOS_L: CampoDbf[] = [C('BARCO', 20), N('MAREA', 3), N('LANCE', 3), D('FECHA'), ...tallas(1, 70, 9)]

export const MAXIMO_ESPECIES_PALANGRE = 10

/** El archivo de puente y captura de palangre: se llama C, como el de arrastre. */
export const CAMPOS_C_PALANGRE: CampoDbf[] = [
  C('IDENTIFIC', 6), C('BARCO', 20), N('MAREA', 3), N('LANCE', 3), D('FECHA_FI'), D('FECHA_VI'),
  N('HORA_INI_F', 5, 2), N('HORA_FIN_F', 6, 2), N('LAT_INIC_F', 6, 3), N('LAT_FIN_F', 6, 3), N('LONG_IN_F', 6, 3), N('LONG_FI_F', 6, 3),
  N('HORA_INI_V', 5, 2), N('HORA_FIN_V', 5, 2), N('LAT_INIC_V', 6, 3), N('LAT_FIN_V', 6, 3), N('LONG_IN_V', 6, 3), N('LONG_FI_V', 6, 3),
  N('RUMBO', 3), N('TIEMPO', 2), N('MAR', 2), N('DIR_VIENTO', 3), N('VEL_VIENTO', 2),
  N('PROF_INI_F', 4), N('PROF_FIN_F', 4), N('PROF_INI_V', 4), N('PROF_FIN_V', 4), N('TMP_AIRE', 5, 2), N('TMP_MAR_S', 5, 2), N('PRESION_B', 6, 1),
  C('TIP_PALAN', 10), C('MATERIAL', 10), N('LM_LARGO', 5), N('LM_TRAMOS', 3), N('BRZ_LARGO', 3), N('BRZ_SEPAR', 3), N('BRZ_NXTRMO', 3),
  C('ANZ_TIPO', 10), N('ANZ_LARGO', 2), N('ANZ_ANCHO', 2), N('ANZ_NTOTAL', 5), N('ANZ_CCARN', 5), N('ANZ_SCARN', 5), C('CARNADA', 10), C('OBSERVAC', 50),
  ...Array.from({ length: MAXIMO_ESPECIES_PALANGRE }, (_, i) => [N(`ESPECIE_${i + 1}`, 10), N(`KG_${i + 1}`, 9, 2), N(`PIEZA_${i + 1}`, 4), N(`DESCAR_${i + 1}`, 7, 1)]).flat()
]

export const CAMPOS_P: CampoDbf[] = [
  C('BARCO', 20), N('MAREA', 3), D('FECHA'), C('ESPECIE', 25), C('PRODUCTO', 25), C('CATEGORIA', 3), N('OPERARIOS', 3), N('FACTOR', 5, 2), N('KILOS', 9, 2)
]

// ───────────────────────────── Armado de las tablas ─────────────────────────────

export interface HallazgoExportacion {
  nivel: 'error' | 'advertencia'
  mensaje: string
}

export interface OpcionesExportacionLegacy {
  /** Nombre del buque (campo BARCO). */
  barco: string
  /** Número de marea (campo MAREA). */
  marea: number
  /** Señal distintiva del buque (campo IDENTIFIC del C de palangre). */
  senal?: string
}

export interface ResultadoArmado {
  tablas: TablasLegacy
  hallazgos: HallazgoExportacion[]
}

type Registro = Record<string, ValorDbf>
const tabla = (campos: CampoDbf[], registros: Registro[]): TablaDbf => ({ campos, paginaDeCodigos: 0, registros })
const kg = (g: number | null | undefined) => (g == null ? 0 : g / 1000)
const x10 = (v: number | null | undefined) => (v == null ? 0 : v / 10)
const entero = (v: number | null | undefined) => (v == null ? 0 : Math.round(v))

function registroC(l: LanceLegacy, o: OpcionesExportacionLegacy): Registro {
  const r: Registro = {
    BARCO: o.barco, MAREA: o.marea, LANCE: l.nro, MUS: null, ESTAC_GRAL: null, FECHA: l.fecha,
    HORA_INIC: codificarHora(l.horaIni), HORA_FINAL: codificarHora(l.horaFin),
    LAT_INIC: codificarCoordenada(l.latIni), LAT_FINAL: codificarCoordenada(l.latFin),
    LONG_INIC: codificarCoordenada(l.lonIni), LONG_FINAL: codificarCoordenada(l.lonFin),
    ESTRATO: null, RUMBO: entero(l.rumbo), TIEMPO: entero(l.tiempo), MAR: entero(l.mar), EDAD_LUNA: null, LUZ: null,
    DIR_VIENTO: entero(l.vientoDireccion), VEL_VIENTO: entero(l.vientoNudos),
    PROF_INIC: entero(x10(l.profundidadIniX10)), PROF_FINAL: entero(x10(l.profundidadFinX10)),
    TMP_A_SECO: x10(l.temperaturaAireX10), TMP_A_HUM: 0, TMP_MAR_S: x10(l.temperaturaSuperficieX10), TMP_MAR_F: x10(l.temperaturaFondoX10),
    PRESION_B: x10(l.presionX10), CAPT_TOTAL: kg(l.capturaTotalG), DESCARTE: kg(l.descarteTotalG), OBSERVAC: l.comentarios ?? '',
    TARTE: entero(l.tarte), NARTE: null, VEL_ARRAS: x10(l.velocidadX10), AREA_BARR: l.areaBarridaMn2 ?? 0, CAB_FILAD: entero(l.cableFiladoM),
    DIST_ALAS: x10(l.distanciaAlasX10), ABER_VERT: x10(l.aberturaVerticalX10), MALL_ALAS: entero(l.mallaAlasMm), MALL_COPO: entero(l.mallaCopoMm),
    MALL_SOBRE: entero(l.mallaSobrecopoMm), DIST_E_POR: x10(l.distanciaPortonesX10)
  }
  for (let i = 0; i < MAXIMO_ESPECIES_POR_LANCE; i++) {
    const c = l.capturas[i]
    r[`ESPECIE_${i + 1}`] = c ? Number(c.codigo) : 0
    r[`KG_${i + 1}`] = c ? kg(c.kgG) : 0
    r[`DESCAR_${i + 1}`] = c ? kg(c.descarteG) : 0
  }
  return r
}

function registroPalangre(l: LanceLegacy, o: OpcionesExportacionLegacy): Registro {
  const p = l.palangre!
  const f = p.fijo
  const r: Registro = {
    IDENTIFIC: o.senal ?? '', BARCO: o.barco, MAREA: o.marea, LANCE: l.nro, FECHA_FI: l.fecha, FECHA_VI: p.fechaVirado,
    HORA_INI_F: codificarHora(l.horaIni), HORA_FIN_F: codificarHora(p.horaFinFilado),
    LAT_INIC_F: codificarCoordenada(l.latIni), LAT_FIN_F: codificarCoordenada(p.latFinFilado),
    LONG_IN_F: codificarCoordenada(l.lonIni), LONG_FI_F: codificarCoordenada(p.lonFinFilado),
    HORA_INI_V: codificarHora(p.horaIniVirado), HORA_FIN_V: codificarHora(l.horaFin),
    LAT_INIC_V: codificarCoordenada(p.latIniVirado), LAT_FIN_V: codificarCoordenada(l.latFin),
    LONG_IN_V: codificarCoordenada(p.lonIniVirado), LONG_FI_V: codificarCoordenada(l.lonFin),
    RUMBO: entero(p.rumboVirado), TIEMPO: entero(l.tiempo), MAR: entero(l.mar), DIR_VIENTO: entero(l.vientoDireccion), VEL_VIENTO: entero(l.vientoNudos),
    PROF_INI_F: entero(x10(l.profundidadIniX10)), PROF_FIN_F: entero(p.profundidadFinFiladoM),
    PROF_INI_V: entero(p.profundidadIniViradoM), PROF_FIN_V: entero(x10(l.profundidadFinX10)),
    TMP_AIRE: x10(l.temperaturaAireX10), TMP_MAR_S: x10(l.temperaturaSuperficieX10), PRESION_B: x10(l.presionX10),
    TIP_PALAN: f.modalidad ?? '', MATERIAL: f.materialLineaMadre ?? '', LM_LARGO: entero(p.largoLineaMadreM), LM_TRAMOS: entero(p.tramosLineaMadre),
    BRZ_LARGO: entero(x10(f.largoBrazoladaMX10)), BRZ_SEPAR: entero(x10(f.separacionBrazoladasMX10)), BRZ_NXTRMO: entero(f.anzuelosPorTramo),
    // Centímetros en el DBF, milímetros en la app
    ANZ_TIPO: f.tipoAnzuelo ?? '', ANZ_LARGO: entero(x10(f.largoAnzueloMm)), ANZ_ANCHO: entero(x10(f.anchoAnzueloMm)),
    ANZ_NTOTAL: entero(p.anzuelosTotal), ANZ_CCARN: entero(p.anzuelosConCarnada), ANZ_SCARN: entero(p.anzuelosSinCarnada),
    CARNADA: p.carnada ?? '', OBSERVAC: l.comentarios ?? ''
  }
  for (let i = 0; i < MAXIMO_ESPECIES_PALANGRE; i++) {
    const c = l.capturas[i]
    r[`ESPECIE_${i + 1}`] = c ? Number(c.codigo) : 0
    r[`KG_${i + 1}`] = c ? kg(c.kgG) : 0
    r[`PIEZA_${i + 1}`] = c ? entero(c.piezas) : 0
    r[`DESCAR_${i + 1}`] = c ? kg(c.descarteG) : 0
  }
  return r
}

/** Las filas de tallas de una muestra: de la primera a la última, de a `intervalo`, con ceros donde no hay ejemplares. */
function celdasDeTallas(m: MuestraLegacy, sexada: boolean): { prim: number; ult: number; intervalo: number; celdas: Array<number | null>; invalida?: string } {
  const orden = m.tallas.toSorted((a, b) => a.talla - b.talla)
  const prim = orden[0]!.talla
  const ult = orden.at(-1)!.talla
  // El intervalo del legacy es entero; si alguna talla no cae en la grilla, se usa de a uno (siempre cae)
  let intervalo = Number.isInteger(m.intervalo) && m.intervalo >= 1 ? m.intervalo : 1
  if (orden.some((t) => (t.talla - prim) % intervalo !== 0)) intervalo = 1
  const cantidad = (ult - prim) / intervalo + 1
  const porTalla = new Map<number, ConteoTalla>(orden.map((t) => [t.talla, t]))
  const celdas: Array<number | null> = []
  for (let i = 0; i < TALLAS_MAXIMAS; i++) {
    const talla = prim + i * intervalo
    if (i >= cantidad) {
      celdas.push(null)
      continue
    }
    const c = porTalla.get(talla) ?? { talla, machos: 0, hembras: 0, indeterminados: 0, total: 0 }
    const v = codificarTalla(talla, c, sexada)
    if (v === null) return { prim, ult, intervalo, celdas, invalida: `la talla ${talla} tiene más de 999 ejemplares en una columna` }
    celdas.push(v)
  }
  if (cantidad > TALLAS_MAXIMAS) return { prim, ult, intervalo, celdas, invalida: `tiene ${cantidad} tallas y el sistema anterior admite ${TALLAS_MAXIMAS}` }
  return { prim, ult, intervalo, celdas }
}

function nombreMuestra(m: MuestraLegacy) {
  return `${m.descarte ? 'descarte' : 'captura'} de ${m.nombre || m.codigo} del lance ${m.lance}`
}

/** Arma las tablas del sistema anterior (C, M, MD, X, S, L, P) desde la marea neutra. Solo trae tablas con datos. */
export function armarTablasLegacy(m: MareaLegacy, o: OpcionesExportacionLegacy): ResultadoArmado {
  const hallazgos: HallazgoExportacion[] = []
  const lanceDe = new Map(m.lances.map((l) => [l.nro, l]))
  const areaDe = (nro: number) => areaEstadistica(lanceDe.get(nro)?.latIni, lanceDe.get(nro)?.lonIni)

  // C: con un máximo de especies por lance; si hay más, no se exporta (se perdería captura)
  const palangre = m.tipoArte === 'palangre'
  const maximo = palangre ? MAXIMO_ESPECIES_PALANGRE : MAXIMO_ESPECIES_POR_LANCE
  for (const l of m.lances) {
    if (l.capturas.length > maximo)
      hallazgos.push({ nivel: 'error', mensaje: `El lance ${l.nro} tiene ${l.capturas.length} especies y el sistema anterior admite ${maximo}: no se puede exportar` })
    for (const c of l.capturas) if (!/^\d{1,10}$/.test(c.codigo)) hallazgos.push({ nivel: 'error', mensaje: `Lance ${l.nro}: una especie no tiene código INIDEP numérico (${c.codigo || 'sin código'})` })
  }
  const lances = m.lances.toSorted((a, b) => a.nro - b.nro)
  const c = tabla(palangre ? CAMPOS_C_PALANGRE : CAMPOS_C,
    hallazgos.some((h) => h.nivel === 'error') ? [] : lances.map((l) => (palangre ? registroPalangre(l, o) : registroC(l, o))))

  // M, MD y X
  const registrosM: Registro[] = []
  const registrosMD: Registro[] = []
  const registrosX: Registro[] = []
  const conTallas = new Set<MuestraLegacy>()
  for (const mu of m.muestras) {
    const l = lanceDe.get(mu.lance)
    if (!l) continue
    if (!mu.tallas.length) {
      hallazgos.push({ nivel: 'advertencia', mensaje: `Se omitió la muestra de ${nombreMuestra(mu)}: no tiene tallas` })
      continue
    }
    const sexada = mu.tallas.some((t) => t.machos + t.hembras > 0)
    const t = celdasDeTallas(mu, sexada)
    if (t.invalida) {
      hallazgos.push({ nivel: 'advertencia', mensaje: `Se omitió la muestra de ${nombreMuestra(mu)}: ${t.invalida}` })
      continue
    }
    conTallas.add(mu)
    const cabecera: Registro = {
      BARCO: o.barco, FECHA: l.fecha, MAREA: o.marea, LANCE: mu.lance, ESPECIE: mu.nombre, COD_ESPEC: Number(mu.codigo) || 0, TARTE: entero(l.tarte),
      AREA: areaDe(mu.lance), PRIM_TALLA: t.prim, ULT_TALLA: t.ult, INTERVALO: t.intervalo, PESO_MUES: kg(mu.pesoMuestraG), FACT_POND: 1
    }
    const conExtension = t.celdas.slice(TALLAS_EN_M).some((x) => x !== null)
    const fila: Registro = { ...cabecera, ULT_TALLA: conExtension ? t.prim + (TALLAS_EN_M - 1) * t.intervalo : t.ult }
    for (let i = 0; i < TALLAS_EN_M; i++) fila[`TALLA_${i + 1}`] = t.celdas[i] ?? null
    ;(mu.descarte ? registrosMD : registrosM).push(fila)
    if (conExtension && !mu.descarte) {
      const x: Registro = { ...cabecera, PRIM_TALLA: t.prim + TALLAS_EN_M * t.intervalo }
      for (let i = TALLAS_EN_M; i < TALLAS_MAXIMAS; i++) x[`TALLA_${i + 1}`] = t.celdas[i] ?? null
      registrosX.push(x)
    }
  }

  // S: submuestras (de muestras de captura que se exportaron). En palangre el peso total y el eviscerado van en kg
  const enKg = palangre ? 1000 : 1
  const registrosS: Registro[] = m.ejemplares.flatMap((e: EjemplarLegacy) => {
    const l = lanceDe.get(e.lance)
    if (!l) return []
    return [{
      BARCO: o.barco, MAREA: o.marea, LANCE: e.lance, FECHA: l.fecha, TARTE: entero(l.tarte), AREA: areaDe(e.lance), ESPECIE: e.nombreCientifico,
      NEJEMPLAR: e.nro, LARGO_TOT: entero(e.largoTotal), LARGO_STA: entero(e.largoEstandar), PESO_TOT: x10(e.pesoTotalGX10) / enKg, PESO_VAC: x10(e.pesoEvisceradoGX10) / enKg,
      SEXO: entero(e.sexo), ESTADIO: entero(e.estadio), PESO_GON: x10(e.pesoGonadaGX10), PESO_HIG: x10(e.pesoHigadoGX10), REPLESION: entero(e.replecion),
      CONTENIDO: e.contenido ?? '', EDAD: entero(e.edad), R_TOTAL: 0
    } satisfies Registro]
  })

  // L: madurez de langostino, una fila por lance
  const registrosL: Registro[] = []
  for (const x of m.madurez) {
    const l = lanceDe.get(x.lance)
    if (!l) continue
    const fila: Registro = { BARCO: o.barco, MAREA: o.marea, LANCE: x.lance, FECHA: l.fecha }
    for (let i = 1; i <= 70; i++) fila[`TALLA_${i}`] = null
    let alguna = false
    for (const t of x.tallas) {
      const v = codificarMadurez(t)
      if (t.talla < 1 || t.talla > 70 || v === null) {
        hallazgos.push({ nivel: 'advertencia', mensaje: `Madurez del lance ${x.lance}: se omitió la talla ${t.talla} (fuera de 1 a 70 mm o con más de 999 ejemplares)` })
        continue
      }
      fila[`TALLA_${t.talla}`] = v
      alguna = true
    }
    if (alguna) registrosL.push(fila)
  }

  // P
  const registrosP: Registro[] = m.produccion.toSorted((a, b) => a.fecha.localeCompare(b.fecha)).map((p) => ({
    BARCO: o.barco, MAREA: o.marea, FECHA: p.fecha, ESPECIE: p.especie, PRODUCTO: p.producto, CATEGORIA: p.categoria ?? '', OPERARIOS: p.operarios,
    FACTOR: p.factorX100 == null ? null : p.factorX100 / 100, KILOS: kg(p.pesoG)
  }))

  const tablas: TablasLegacy = { c, p: tabla(CAMPOS_P, registrosP) }
  if (registrosM.length) tablas.m = tabla(CAMPOS_M, registrosM)
  if (registrosMD.length) tablas.md = tabla(CAMPOS_M, registrosMD)
  if (registrosX.length) tablas.x = tabla(CAMPOS_X, registrosX)
  if (registrosS.length) tablas.s = tabla(CAMPOS_S, registrosS)
  if (registrosL.length) tablas.l = tabla(CAMPOS_L, registrosL)
  return { tablas, hallazgos }
}
