// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
import { advertencia, alternativas, error, type Hallazgo, num, repetidos } from './validacion'

/** Código INIDEP de *Pleoticus muelleri*: las reglas de langostino se aplican solo a esta especie (D10). */
export const CODIGO_LANGOSTINO = '5139030101'

export interface Frecuencia {
  tallaX10: number
  machos: number
  hembras: number
  indeterminados: number
  langostinoMachosMaduros?: number
  langostinoHembrasMaduras?: number
  langostinoHembrasImpregnadas?: number
}

/** Ejemplares de una talla y un sexo en un estadío de madurez (muestra con estadío). */
export interface FrecuenciaEstadio {
  tallaX10: number
  /** 1 macho, 2 hembra */
  sexo: 1 | 2
  estadio: number
  cantidad: number
}

// ── Estadíos de madurez (muestra con estadío) ─────────────────────────────────

/**
 * Último estadío de la escala de madurez de los peces óseos. Se anota un dígito por ejemplar, así que una escala
 * no puede pasar de 9.
 */
export const ESTADIO_MAXIMO = 5
/** Especies con otra escala: código INIDEP → último estadío (por ejemplo, si la merluza negra resultara distinta). */
export const ESTADIO_MAXIMO_POR_ESPECIE: Readonly<Record<string, number>> = {}
/** Escala de madurez de 1 a 5 (`ESTADIO_MAXIMO`): nombre y descripción de cada estadío. */
export const ESTADIOS: readonly { codigo: number; nombre: string; descripcion: string }[] = [
  { codigo: 1, nombre: 'Inmaduro / Juvenil', descripcion: 'Ejemplares que aún no se han reproducido. Las gónadas son pequeñas, de aspecto traslúcido o rosado claro y membrana delgada.' },
  { codigo: 2, nombre: 'Maduración', descripcion: 'El pez entra en fase reproductiva activa; las gónadas aumentan de tamaño y avanzan en su desarrollo gamético.' },
  { codigo: 3, nombre: 'Fluyente / Desove', descripcion: 'Individuos listos para reproducirse o en plena actividad de desove.' },
  { codigo: 4, nombre: 'En regresión / Post-desove', descripcion: 'Fase posterior al desove, con reducción de tamaño y reabsorción de remanentes reproductivos.' },
  {
    codigo: 5,
    nombre: 'Reposo',
    descripcion: 'Etapa de recuperación tras haberse reproducido, que puede extenderse varios meses antes de un nuevo ciclo. En hembras, las gónadas son más grandes que en juveniles y presentan pared más gruesa y opaca.'
  }
]
/** Calamares (Teuthoidea): tienen sus propias escalas de madurez y de repleción. */
export const esCalamar = (codigoEspecie?: string | null) => !!codigoEspecie?.startsWith('5702')
/** Madurez del calamar: machos I a VII, hembras I a VIII. */
export const ESTADIO_MAXIMO_CALAMAR = { macho: 7, hembra: 8 } as const

/** Sin sexo, el calamar admite el mayor de los dos. */
export const estadioMaximo = (codigoEspecie?: string | null, sexo?: number | null) =>
  esCalamar(codigoEspecie)
    ? sexo === 1 ? ESTADIO_MAXIMO_CALAMAR.macho : ESTADIO_MAXIMO_CALAMAR.hembra
    : (ESTADIO_MAXIMO_POR_ESPECIE[codigoEspecie ?? ''] ?? ESTADIO_MAXIMO)

/**
 * La sucesión de estadíos de una celda, un dígito por ejemplar («11232»: dos en 1, dos en 2, uno en 3). Los espacios
 * se ignoran; lo que no es un estadío de la escala queda en `invalidos`.
 */
export function leerEstadios(texto: string, maximo: number) {
  const conteos = new Map<number, number>()
  const invalidos: string[] = []
  for (const c of texto.replace(/\s+/g, '')) {
    const e = Number(c)
    if (/^\d$/.test(c) && e >= 1 && e <= maximo) conteos.set(e, (conteos.get(e) ?? 0) + 1)
    else invalidos.push(c)
  }
  const ejemplares = [...conteos.values()].reduce((a, b) => a + b, 0)
  return { conteos, ejemplares, invalidos }
}

/** Los conteos por estadío otra vez como sucesión, de menor a mayor (el orden en que se anotaron no importa). */
export const textoEstadios = (conteos: { estadio: number; cantidad: number }[]) =>
  conteos.toSorted((a, b) => a.estadio - b.estadio).map((c) => String(c.estadio).repeat(c.cantidad)).join('')

/** Ejemplares por estadío y sexo: `[estadio]` → machos y hembras, del 1 al máximo. */
export function resumenEstadios(estadios: FrecuenciaEstadio[], maximo: number) {
  return Array.from({ length: maximo }, (_, i) => {
    const deEste = estadios.filter((e) => e.estadio === i + 1)
    const suma = (sexo: 1 | 2) => deEste.filter((e) => e.sexo === sexo).reduce((s, e) => s + e.cantidad, 0)
    return { estadio: i + 1, machos: suma(1), hembras: suma(2) }
  })
}

export interface RelacionLargoPeso {
  /** 0 total, 1 machos, 2 hembras */
  sexo: number
  paramA: string
  paramB: string
  /** LT, LC, LM, LPA */
  tipoMedida: string
}

/**
 * Largo de la talla en la unidad que esperan los parámetros: milímetros para el largo de cefalotórax (LC,
 * langostino) y centímetros para el resto (LT, LM, LPA). La talla se guarda ×10 en la unidad de la muestra.
 */
function largoParaRelacion(tallaX10: number, unidadTalla: string, tipoMedida: string): number {
  const mm = unidadTalla === 'mm' ? tallaX10 / 10 : tallaX10
  return tipoMedida === 'LC' ? mm : mm / 10
}

/**
 * BR-MUE-008: peso estimado de la muestra por largo-peso, Σ ejemplares × A × L^B, con la relación del sexo
 * (o la total si no la hay). Null si falta alguna relación necesaria. Se propone, nunca se completa solo.
 */
/** Peso de un ejemplar por largo-peso (A × L^B), con la relación de su sexo o la total. Null si no hay relación. */
export function pesoIndividualG(largoMm: number, sexo: number | null | undefined, relaciones: RelacionLargoPeso[]): number | null {
  const r = relaciones.find((x) => x.sexo === sexo && sexo !== 0) ?? relaciones.find((x) => x.sexo === 0)
  if (!r || largoMm <= 0) return null
  return Number(r.paramA) * largoParaRelacion(largoMm * 10, 'mm', r.tipoMedida) ** Number(r.paramB)
}

export function pesoEstimadoG(frecuencias: Frecuencia[], relaciones: RelacionLargoPeso[], unidadTalla = 'cm'): number | null {
  const relacion = (sexo: number) => relaciones.find((r) => r.sexo === sexo) ?? relaciones.find((r) => r.sexo === 0)
  let total = 0
  for (const f of frecuencias) {
    for (const [sexo, cantidad] of [[1, f.machos], [2, f.hembras], [0, f.indeterminados]] as const) {
      if (!cantidad) continue
      const r = relacion(sexo)
      if (!r) return null
      total += cantidad * Number(r.paramA) * largoParaRelacion(f.tallaX10, unidadTalla, r.tipoMedida) ** Number(r.paramB)
    }
  }
  return Math.round(total)
}

export interface DatosMuestra {
  especieId?: string | null
  pesoMuestraG?: number | null
  /** Origen producción (BR-MUE-016): producto de la marea al que corresponde y, en el langostino, su categoría */
  mareaProductoId?: string | null
  categoria?: string | null
  /** Solo origen producción (BR-MUE-015): la caja con fondo, nylon y agua; el neto es pesoMuestraG */
  pesoBrutoG?: number | null
  /** Solo langostino (BR-MUE-014): pie de la planilla */
  pesoMachosG?: number | null
  pesoHembrasG?: number | null
  pesoDescartadoG?: number | null
  ejemplaresDescartados?: number | null
  intervaloX10: number
  discriminaSexo?: boolean
  conEstadio?: boolean
  /** Las tallas salen de los ejemplares de la submuestra (BR-MUE-012) */
  cargaPorEjemplares?: boolean
  /** 0 captura, 1 descarte, 2 producción */
  origen?: number
  /** Ejemplares de la submuestra que arma la muestra (BR-MUE-013); solo con `cargaPorEjemplares` */
  cantidadEjemplares?: number
}

export interface ContextoMuestra {
  /** Código INIDEP de la especie de la muestra */
  codigoEspecie?: string
  /** False si la especie no está entre las capturas del lance */
  especieConCaptura?: boolean
  /** Captura calculada de la especie en el lance */
  capturaEspecieG?: number | null
  /** El producto de la marea elegido en una muestra de producción; null si no existe (BR-MUE-016) */
  producto?: { especieId: string; categorias: string[] | null } | null
}

/** BR-MUE-001, 003 a 011 y 013 a 016. */
export function validarMuestra(m: DatosMuestra, frecuencias: Frecuencia[], ctx: ContextoMuestra = {}, estadios: FrecuenciaEstadio[] = []): Hallazgo[] {
  const h: Hallazgo[] = []
  if (m.especieId == null) h.push(error('BR-MUE-001', 'Falta la especie de la muestra', 'especieId'))
  if (m.pesoMuestraG != null && m.pesoMuestraG <= 0) h.push(error('BR-MUE-001', `El peso de la muestra cargado es ${num(m.pesoMuestraG / 1000)} kg; debe ser mayor que 0`, 'pesoMuestraG'))
  if (m.pesoMuestraG == null && frecuencias.length)
    h.push(advertencia('BR-MUE-007', 'Hay tallas pero falta el peso de la muestra', 'pesoMuestraG'))
  if (ctx.especieConCaptura === false && m.especieId != null)
    h.push(error('BR-MUE-003', 'La especie muestreada no tiene captura en el lance', 'especieId'))
  if (ctx.capturaEspecieG != null && m.pesoMuestraG != null && m.pesoMuestraG > ctx.capturaEspecieG)
    h.push(error('BR-MUE-004', `El peso de la muestra (${num(m.pesoMuestraG / 1000)} kg) supera la captura de la especie en el lance (${num(ctx.capturaEspecieG / 1000)} kg)`, 'pesoMuestraG'))

  if (!(m.intervaloX10 > 0 && m.intervaloX10 <= 100)) h.push(error('BR-MUE-005', `El intervalo de talla cargado es ${num(m.intervaloX10 / 10)}; debe ser mayor que 0 y no superar 10`, 'intervaloX10'))
  if (frecuencias.some((f) => f.tallaX10 <= 0)) h.push(error('BR-MUE-005', `Las tallas deben ser mayores que 0; hay cargada una talla ${num(Math.min(...frecuencias.map((f) => f.tallaX10)) / 10)}`, 'tallaX10'))
  for (const t of repetidos(frecuencias.map((f) => f.tallaX10)))
    h.push(error('BR-MUE-006', `La talla ${t / 10} está repetida`, 'tallaX10'))

  if (ctx.codigoEspecie === CODIGO_LANGOSTINO) {
    for (const f of frecuencias) {
      if ((f.langostinoMachosMaduros ?? 0) > f.machos)
        h.push(error('BR-MUE-009', `Talla ${f.tallaX10 / 10}: más machos maduros (${f.langostinoMachosMaduros}) que machos (${f.machos})`, 'langostinoMachosMaduros'))
      if ((f.langostinoHembrasMaduras ?? 0) + (f.langostinoHembrasImpregnadas ?? 0) > f.hembras)
        h.push(error('BR-MUE-009', `Talla ${f.tallaX10 / 10}: hembras maduras e impregnadas (${(f.langostinoHembrasMaduras ?? 0) + (f.langostinoHembrasImpregnadas ?? 0)}) superan a las hembras (${f.hembras})`, 'langostinoHembrasMaduras'))
    }
  }
  // BR-MUE-014: el pie de la planilla de langostino (pesos por sexo y ejemplares descartados)
  const pie = [m.pesoMachosG, m.pesoHembrasG, m.pesoDescartadoG, m.ejemplaresDescartados].some((x) => x != null)
  if (pie && ctx.codigoEspecie !== CODIGO_LANGOSTINO)
    h.push(error('BR-MUE-014', 'Los pesos por sexo y los ejemplares descartados son solo de la muestra de langostino', 'pesoMachosG'))
  // En el langostino el peso de la muestra no se pide: es el de machos más el de hembras (sin los descartados)
  if (ctx.codigoEspecie === CODIGO_LANGOSTINO && (m.pesoMachosG != null || m.pesoHembrasG != null) && m.pesoMuestraG !== (m.pesoMachosG ?? 0) + (m.pesoHembrasG ?? 0))
    h.push(error('BR-MUE-014', `El peso de la muestra (${num((m.pesoMuestraG ?? 0) / 1000)} kg) no es el de los machos más el de las hembras (${num(((m.pesoMachosG ?? 0) + (m.pesoHembrasG ?? 0)) / 1000)} kg)`, 'pesoMachosG'))
  // BR-MUE-016: la muestra de producción dice a qué producto (y categoría, si es langostino) corresponde
  if (m.origen === 2) {
    if (m.mareaProductoId == null) h.push(error('BR-MUE-016', 'Elija el producto de la muestra de producción', 'mareaProductoId'))
    else if (ctx.producto === null) h.push(error('BR-MUE-016', 'El producto de la muestra ya no está en la marea', 'mareaProductoId'))
    else if (ctx.producto) {
      if (ctx.producto.especieId !== m.especieId) h.push(error('BR-MUE-016', 'El producto no es de la especie de la muestra', 'mareaProductoId'))
      else if (ctx.producto.categorias?.length) {
        if (!m.categoria) h.push(error('BR-MUE-016', 'Elija la categoría de la muestra', 'categoria'))
        else if (!ctx.producto.categorias.includes(m.categoria)) h.push(error('BR-MUE-016', `La categoría cargada es «${m.categoria}»; debe ser ${alternativas(ctx.producto.categorias)}`, 'categoria'))
      }
      else if (m.categoria) h.push(error('BR-MUE-016', 'Este producto no tiene categorías', 'categoria'))
    }
  } else if (m.mareaProductoId != null || m.categoria) h.push(error('BR-MUE-016', 'El producto y la categoría son solo de las muestras de producción', 'mareaProductoId'))
  // BR-MUE-015: el peso bruto es de las muestras de producción y nunca menor que el neto
  if (m.pesoBrutoG != null) {
    if (m.pesoBrutoG <= 0) h.push(error('BR-MUE-015', `El peso bruto cargado es ${num(m.pesoBrutoG / 1000)} kg; debe ser mayor que 0`, 'pesoBrutoG'))
    else if (m.origen !== 2) h.push(error('BR-MUE-015', 'El peso bruto es solo de las muestras de producción', 'pesoBrutoG'))
    else if (m.pesoMuestraG != null && m.pesoBrutoG < m.pesoMuestraG) h.push(error('BR-MUE-015', `El peso bruto (${num(m.pesoBrutoG / 1000)} kg) no puede ser menor que el neto (${num(m.pesoMuestraG / 1000)} kg)`, 'pesoBrutoG'))
  }
  // BR-MUE-013: nunca una muestra sin ejemplares
  if (m.cargaPorEjemplares) {
    if (!(m.cantidadEjemplares && m.cantidadEjemplares > 0)) h.push(error('BR-MUE-013', 'La muestra no tiene ejemplares: cargue la submuestra', 'cargaPorEjemplares'))
  } else if (!frecuencias.some((f) => ejemplaresDe(f) > 0)) h.push(error('BR-MUE-013', 'La muestra no tiene ejemplares: cargue al menos una talla', 'tallas'))
  if (m.cargaPorEjemplares) {
    if (m.origen === 1) h.push(error('BR-MUE-012', 'La muestra de descarte no tiene submuestra: no se puede armar con ejemplares', 'cargaPorEjemplares'))
    if (ctx.codigoEspecie === CODIGO_LANGOSTINO) h.push(error('BR-MUE-012', 'El langostino no se carga por ejemplares', 'cargaPorEjemplares'))
  }
  h.push(...validarEstadios(m, frecuencias, ctx, estadios))
  return h
}

/** BR-MUE-010/011: la muestra con estadío. */
function validarEstadios(m: DatosMuestra, frecuencias: Frecuencia[], ctx: ContextoMuestra, estadios: FrecuenciaEstadio[]): Hallazgo[] {
  const h: Hallazgo[] = []
  if (!m.conEstadio) {
    if (estadios.length) h.push(error('BR-MUE-010', 'Hay estadíos en una muestra que no es con estadío', 'conEstadio'))
    return h
  }
  if (m.discriminaSexo === false) h.push(error('BR-MUE-010', 'La muestra con estadío se separa por sexo', 'conEstadio'))
  if (ctx.codigoEspecie === CODIGO_LANGOSTINO) h.push(error('BR-MUE-010', 'El langostino no lleva muestra con estadío', 'conEstadio'))
  for (const e of estadios.filter((e) => !(Number.isInteger(e.estadio) && e.estadio >= 1 && e.estadio <= estadioMaximo(ctx.codigoEspecie, e.sexo))))
    h.push(error('BR-MUE-010', `Talla ${e.tallaX10 / 10}: el estadío ${e.estadio} no está en la escala (1 a ${estadioMaximo(ctx.codigoEspecie, e.sexo)})`, 'estadio'))
  // BR-MUE-011: los machos y las hembras de cada talla son los ejemplares con estadío
  const suma = (tallaX10: number, sexo: 1 | 2) => estadios.filter((e) => e.tallaX10 === tallaX10 && e.sexo === sexo).reduce((s, e) => s + e.cantidad, 0)
  const tallas = new Set([...frecuencias.map((f) => f.tallaX10), ...estadios.map((e) => e.tallaX10)])
  for (const t of tallas) {
    const f = frecuencias.find((x) => x.tallaX10 === t)
    if ((f?.machos ?? 0) !== suma(t, 1) || (f?.hembras ?? 0) !== suma(t, 2))
      h.push(error('BR-MUE-011', `Talla ${t / 10}: hay ${f?.machos ?? 0} machos y ${f?.hembras ?? 0} hembras, pero sus estadíos suman ${suma(t, 1)} y ${suma(t, 2)}`, 'estadio'))
  }
  return h
}

// ── Carga de tallas ──────────────────────────────────────────────────────────

/** Ejemplares de una talla (los conteos de langostino son parte de machos y hembras, no se suman). */
export const ejemplaresDe = (f: Frecuencia) => f.machos + f.hembras + f.indeterminados

/** Totales de la muestra y su rango de tallas (las tallas sin ejemplares no cuentan). */
export function resumenTallas(frecuencias: Frecuencia[]) {
  const conEjemplares = frecuencias.filter((f) => ejemplaresDe(f) > 0)
  const tallas = conEjemplares.map((f) => f.tallaX10)
  const suma = (campo: 'machos' | 'hembras' | 'indeterminados') => conEjemplares.reduce((s, f) => s + f[campo], 0)
  const machos = suma('machos')
  const hembras = suma('hembras')
  const indeterminados = suma('indeterminados')
  return {
    machos, hembras, indeterminados, ejemplares: machos + hembras + indeterminados,
    minimaX10: tallas.length ? Math.min(...tallas) : null,
    maximaX10: tallas.length ? Math.max(...tallas) : null
  }
}

/** Nombre del largo que miden las relaciones largo-peso de la especie (LT total, LC cefalotórax, LM manto, LPA preanal). */
export const NOMBRE_MEDIDA: Record<string, string> = { LT: 'Total', LC: 'Cefalotórax', LM: 'Manto', LPA: 'Preanal' }
