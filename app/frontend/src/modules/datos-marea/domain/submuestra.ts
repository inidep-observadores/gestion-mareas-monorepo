// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
import { esCalamar, ESTADIO_MAXIMO, estadioMaximo, pesoIndividualG, type Frecuencia, type FrecuenciaEstadio, type RelacionLargoPeso } from './muestra'
import { advertencia, alternativas, error, type Hallazgo, num, repetidos } from './validacion'

type N = number | null | undefined

/** Repleción gástrica (Manual del Observador, 7.3.3), más el estómago regurgitado («vomitado»). */
export const REPLECIONES: readonly { codigo: number; texto: string }[] = [
  { codigo: 0, texto: 'Vacío' },
  { codigo: 1, texto: 'Menos de 1/4' },
  { codigo: 2, texto: 'Hasta la mitad' },
  { codigo: 3, texto: 'Lleno' },
  { codigo: 9, texto: 'Regurgitado' }
]
/** Repleción del estómago del calamar. */
export const REPLECIONES_CALAMAR: readonly { codigo: number; texto: string }[] = [
  { codigo: 0, texto: 'Vacío' },
  { codigo: 1, texto: 'Medio lleno' },
  { codigo: 2, texto: 'Lleno' },
  { codigo: 3, texto: 'Muy lleno y dilatado' }
]
/** La escala de repleción depende de la especie. */
export const replecionesDe = (codigoEspecie?: string | null) => (esCalamar(codigoEspecie) ? REPLECIONES_CALAMAR : REPLECIONES)
/** Sexo del ejemplar, como en el sobre del otolito. */
export const SEXOS: readonly { codigo: number; texto: string }[] = [
  { codigo: 1, texto: 'Macho' },
  { codigo: 2, texto: 'Hembra' },
  { codigo: 3, texto: 'Indeterminado' }
]

export interface ItemContenido {
  grupoCodigo: string
  porcentajeX10?: N
  piezas?: N
}

export interface DatosEjemplar {
  nroEjemplar: number
  sexo?: N
  estadio?: N
  largoTotalMm?: N
  largoEstandarMm?: N
  pesoTotalGX10?: N
  replecionGastrica?: N
  contenido?: ItemContenido[]
}

export interface ContextoEjemplar {
  /** Especie de la muestra: decide las escalas de madurez y de repleción. */
  codigoEspecie?: string | null
  /** Último estadío, si no se da la especie (por defecto, el de los peces óseos). */
  estadioMaximo?: number
  /** Tallas de la muestra, en mm: la mínima y el final de la clase de la máxima. */
  rangoMm?: { desde: number; hasta: number } | null
  /** Relaciones largo-peso de la especie, si el largo medido es el de esas relaciones. */
  relaciones?: RelacionLargoPeso[]
}

/** BR-SUB-012: cuánto puede apartarse el peso de un ejemplar del que da su largo por largo-peso (±30 %). */
export const TOLERANCIA_LARGO_PESO = 0.3

const TOLERANCIA_PESO_G = 50

/** Tallas de la muestra en mm (la talla se guarda ×10 en su unidad), hasta el final de la clase de la máxima. */
export function rangoMuestraMm(minimaX10: N, maximaX10: N, intervaloX10: number, unidadTalla: string) {
  if (minimaX10 == null || maximaX10 == null) return null
  const mm = (x10: number) => (unidadTalla === 'mm' ? x10 / 10 : x10)
  return { desde: mm(minimaX10), hasta: mm(maximaX10 + Math.max(intervaloX10, 0)) }
}

const redondo = (g: number) => (g < 10 ? g.toFixed(1).replace('.', ',') : String(Math.round(g)))

/** BR-SUB-004 a 008 y 010 a 012 sobre un ejemplar. */
export function validarEjemplar(e: DatosEjemplar, ctx: ContextoEjemplar = {}): Hallazgo[] {
  const h: Hallazgo[] = []
  const n = `Ejemplar ${e.nroEjemplar}`
  if (e.largoTotalMm != null && e.largoEstandarMm != null && e.largoEstandarMm > e.largoTotalMm)
    h.push(error('BR-SUB-004', `${n}: el largo estándar (${e.largoEstandarMm} mm) supera al largo total (${e.largoTotalMm} mm)`, 'largoEstandarMm'))
  // BR-SUB-005: el ejemplar sale de la muestra, así que su largo cae en el rango de tallas de la muestra
  const r = ctx.rangoMm
  if (r && e.largoTotalMm != null && (e.largoTotalMm < r.desde || e.largoTotalMm >= r.hasta))
    h.push(advertencia('BR-SUB-005', `${n}: el largo (${e.largoTotalMm} mm) está fuera de las tallas de la muestra (desde ${num(r.desde)} mm y menos de ${num(r.hasta)} mm)`, 'largoTotalMm'))
  // BR-SUB-006: a bordo el peso no siempre se puede tomar; lo que no cierra es un peso sin largo
  if (e.pesoTotalGX10 != null && e.largoTotalMm == null && e.largoEstandarMm == null)
    h.push(advertencia('BR-SUB-006', `${n}: tiene peso (${num(e.pesoTotalGX10 / 10)} g) pero no largo`, 'largoTotalMm'))
  // BR-SUB-012: el peso tiene que condecir con el largo según la relación largo-peso de la especie
  if (e.largoTotalMm != null && e.pesoTotalGX10 != null && ctx.relaciones?.length) {
    const esperado = pesoIndividualG(e.largoTotalMm, e.sexo, ctx.relaciones)
    const peso = e.pesoTotalGX10 / 10
    if (esperado && Math.abs(peso - esperado) > esperado * TOLERANCIA_LARGO_PESO)
      h.push(advertencia('BR-SUB-012', `${n}: el peso (${redondo(peso)} g) no condice con el largo; por largo-peso serían unos ${redondo(esperado)} g`, 'pesoTotalGX10'))
  }
  if (e.sexo != null && !SEXOS.some((s) => s.codigo === e.sexo))
    h.push(error('BR-SUB-007', `${n}: el sexo cargado es ${e.sexo}; debe ser 1 (macho), 2 (hembra) o 3 (indeterminado)`, 'sexo'))
  const maximo = esCalamar(ctx.codigoEspecie) ? estadioMaximo(ctx.codigoEspecie, e.sexo) : (ctx.estadioMaximo ?? ESTADIO_MAXIMO)
  if (e.estadio != null && !(Number.isInteger(e.estadio) && e.estadio >= 1 && e.estadio <= maximo))
    h.push(error('BR-SUB-007', `${n}: el estadío cargado es ${e.estadio}; debe ser de 1 a ${maximo}`, 'estadio'))
  const repleciones = replecionesDe(ctx.codigoEspecie)
  if (e.replecionGastrica != null && !repleciones.some((x) => x.codigo === e.replecionGastrica))
    h.push(error('BR-SUB-010', `${n}: la repleción cargada es ${e.replecionGastrica}; debe ser ${alternativas(repleciones.map((x) => x.codigo))}`, 'replecionGastrica'))
  const contenido = e.contenido ?? []
  if (e.replecionGastrica === 0 && contenido.length)
    h.push(advertencia('BR-SUB-011', `${n}: el estómago está vacío (repleción 0) pero tiene contenido: ${contenido.map((c) => c.grupoCodigo).join(', ')}`, 'contenido'))
  for (const g of repetidos(contenido.map((c) => c.grupoCodigo)))
    h.push(error('BR-SUB-008', `${n}: el grupo ${g} está repetido en el contenido`, 'contenido'))
  if (contenido.reduce((s, c) => s + (c.porcentajeX10 ?? 0), 0) > 1000)
    h.push(error('BR-SUB-008', `${n}: los porcentajes del contenido suman ${num(contenido.reduce((s, c) => s + (c.porcentajeX10 ?? 0), 0) / 10)} %; no pueden pasar de 100 %`, 'contenido'))
  return h
}

/** De la muestra se submuestrea 1 de cada 5 ejemplares de cada talla y sexo (el primero de cada cinco). */
export const RAZON_SUBMUESTRA = 5

export interface FilaProporcion {
  tallaX10: number
  /** 1 machos, 2 hembras, 3 indeterminados (o la muestra sin sexo) */
  sexo: 1 | 2 | 3
  muestra: number
  /** Los que corresponden: uno de cada `razon`, el primero de cada grupo, o sea ⌈muestra / razón⌉ */
  esperados: number
  cargados: number
}

/**
 * Cuántos ejemplares de la submuestra hay por talla y sexo frente a los de la muestra (BR-SUB-009 y 013). Cada ejemplar
 * va a la clase de la muestra en la que cae su largo total; los que no caen en ninguna se cuentan aparte (`fuera`), y
 * los que no tienen largo no se pueden ubicar (`sinLargo`). La submuestra se carga en el orden en que aparecen los
 * ejemplares, así que la proporción se controla después, no al cargar.
 */
export function controlProporcion(
  frecuencias: Frecuencia[],
  ejemplares: { largoTotalMm?: N; sexo?: N }[],
  intervaloX10: number,
  unidadTalla: string,
  razon = RAZON_SUBMUESTRA
) {
  const porSexo = frecuencias.some((f) => f.machos || f.hembras)
  const tallas = frecuencias.map((f) => f.tallaX10).toSorted((a, b) => a - b)
  const cargadosDe = new Map<string, number>()
  let fuera = 0
  let sinLargo = 0
  for (const e of ejemplares) {
    if (e.largoTotalMm == null) {
      sinLargo++
      continue
    }
    const largoX10 = unidadTalla === 'mm' ? e.largoTotalMm * 10 : e.largoTotalMm
    const talla = tallas.findLast((t) => t <= largoX10)
    if (talla === undefined || largoX10 >= talla + Math.max(intervaloX10, 1)) {
      fuera++
      continue
    }
    const sexo = porSexo && (e.sexo === 1 || e.sexo === 2) ? e.sexo : 3
    const clave = `${talla}-${sexo}`
    cargadosDe.set(clave, (cargadosDe.get(clave) ?? 0) + 1)
  }
  const filas: FilaProporcion[] = []
  const celdas = (f: Frecuencia) => [[1, f.machos], [2, f.hembras], [3, f.indeterminados]] as const
  for (const f of frecuencias.toSorted((a, b) => a.tallaX10 - b.tallaX10)) {
    for (const [sexo, muestra] of celdas(f)) {
      const cargados = cargadosDe.get(`${f.tallaX10}-${sexo}`) ?? 0
      if (muestra || cargados) filas.push({ tallaX10: f.tallaX10, sexo, muestra, esperados: Math.ceil(muestra / razon), cargados })
    }
  }
  // Ejemplares en una talla que la muestra no tiene como fila
  for (const [clave, cargados] of cargadosDe) {
    const [talla, sexo] = clave.split('-').map(Number)
    if (!filas.some((x) => x.tallaX10 === talla && x.sexo === sexo)) filas.push({ tallaX10: talla!, sexo: sexo as 1 | 2 | 3, muestra: 0, esperados: 0, cargados })
  }
  return { filas, fuera, sinLargo, esperados: filas.reduce((s, x) => s + x.esperados, 0), cargados: filas.reduce((s, x) => s + x.cargados, 0) }
}

const NOMBRE_SEXO = { 1: 'machos', 2: 'hembras', 3: 'indeterminados' } as const
const textoTalla = (tallaX10: number) => String(tallaX10 / 10).replace('.', ',')

/** BR-SUB-009 (otra proporción que 1 de cada 5) y BR-SUB-013 (más ejemplares que los de la muestra): advertencias. */
export function validarProporcion(filas: FilaProporcion[], razon = RAZON_SUBMUESTRA): Hallazgo[] {
  const lista = (xs: FilaProporcion[], detalle: (x: FilaProporcion) => string) => {
    const partes = xs.slice(0, 4).map((x) => `${textoTalla(x.tallaX10)} ${NOMBRE_SEXO[x.sexo]} (${detalle(x)})`)
    return partes.join(', ') + (xs.length > 4 ? ` y ${xs.length - 4} más` : '')
  }
  const h: Hallazgo[] = []
  const excede = filas.filter((x) => x.cargados > x.muestra)
  if (excede.length)
    h.push(advertencia('BR-SUB-013', `Hay más ejemplares en la submuestra que en la muestra: ${lista(excede, (x) => `${x.cargados} de ${x.muestra}`)}`, 'ejemplares'))
  const otra = filas.filter((x) => x.cargados <= x.muestra && x.cargados !== x.esperados)
  if (otra.length)
    h.push(advertencia('BR-SUB-009', `No se cumple 1 de cada ${razon} en ${otra.length} ${otra.length === 1 ? 'talla y sexo' : 'tallas y sexos'}: ${lista(otra, (x) => `${x.cargados} de ${x.esperados}`)}`, 'ejemplares'))
  return h
}

export interface ContextoSubmuestra {
  /** 1 estándar, 2 descarte */
  tipoMuestra: number
  pesoMuestraG?: N
}

/** BR-SUB-001 a 003 sobre el conjunto de ejemplares de una muestra. */
export function validarSubmuestra(ejemplares: DatosEjemplar[], { tipoMuestra, pesoMuestraG }: ContextoSubmuestra): Hallazgo[] {
  const h: Hallazgo[] = []
  for (const n of repetidos(ejemplares.map((e) => e.nroEjemplar)))
    h.push(error('BR-SUB-001', `El ejemplar ${n} está repetido`, 'nroEjemplar'))
  if (ejemplares.length && tipoMuestra !== 1) h.push(error('BR-SUB-002', 'La submuestra debe colgar de una muestra estándar, no de descarte'))
  const sumaG = ejemplares.reduce((s, e) => s + (e.pesoTotalGX10 ?? 0), 0) / 10
  if (pesoMuestraG != null && sumaG > pesoMuestraG + TOLERANCIA_PESO_G)
    h.push(advertencia('BR-SUB-003', `La suma de los pesos individuales (${num(sumaG)} g) supera el peso de la muestra (${num(pesoMuestraG)} g) en más de ${TOLERANCIA_PESO_G} g`, 'pesoTotalGX10'))
  return h
}

// ── Muestra cargada por ejemplares (especies poco abundantes: cada ejemplar se submuestrea) ───────────────

export interface MedicionMuestra {
  intervaloX10: number
  unidadTalla: string
  /** 0 largo habitual (total), 1 largo estándar */
  modoMedicion: number
  discriminaSexo: boolean
  conEstadio: boolean
}

type EjemplarLargo = { largoTotalMm?: N; largoEstandarMm?: N; sexo?: N; estadio?: N }

/** El largo con que se ubica al ejemplar en las tallas: el que mide la muestra. */
const largoDe = (e: EjemplarLargo, m: MedicionMuestra) => (m.modoMedicion === 1 ? e.largoEstandarMm : e.largoTotalMm)

/**
 * Las frecuencias de talla (y los estadíos, si la muestra es con estadío) que salen de los ejemplares cuando la muestra
 * se carga por ejemplares. La clase de un ejemplar empieza en el múltiplo del intervalo que no supera su largo. Los que
 * no tienen largo no se pueden ubicar (`sinLargo`); sin sexo cuentan como indeterminados (`sinSexo`); en una muestra con
 * estadío, los machos y hembras sin estadío no se cuentan en `estadios` (`sinEstadio`).
 */
export function frecuenciasDeEjemplares(ejemplares: EjemplarLargo[], m: MedicionMuestra) {
  const intervalo = Math.max(m.intervaloX10, 1)
  const tallas = new Map<number, Required<Frecuencia>>()
  const estadios = new Map<string, FrecuenciaEstadio>()
  let sinLargo = 0
  let sinSexo = 0
  let sinEstadio = 0
  for (const e of ejemplares) {
    const largo = largoDe(e, m)
    if (largo == null) {
      sinLargo++
      continue
    }
    const largoX10 = m.unidadTalla === 'mm' ? largo * 10 : largo
    const tallaX10 = Math.floor(largoX10 / intervalo) * intervalo
    const f = tallas.get(tallaX10) ?? { tallaX10, machos: 0, hembras: 0, indeterminados: 0, langostinoMachosMaduros: 0, langostinoHembrasMaduras: 0, langostinoHembrasImpregnadas: 0 }
    tallas.set(tallaX10, f)
    if (e.sexo !== 1 && e.sexo !== 2 && e.sexo !== 3) sinSexo++
    const sexo = m.discriminaSexo && (e.sexo === 1 || e.sexo === 2) ? e.sexo : 3
    if (sexo === 1) f.machos++
    else if (sexo === 2) f.hembras++
    else f.indeterminados++
    if (m.conEstadio && sexo !== 3) {
      if (e.estadio == null) {
        sinEstadio++
        continue
      }
      const clave = `${tallaX10}-${sexo}-${e.estadio}`
      const x = estadios.get(clave) ?? { tallaX10, sexo, estadio: e.estadio, cantidad: 0 }
      x.cantidad++
      estadios.set(clave, x)
    }
  }
  const frecuencias = [...tallas.values()].toSorted((a, b) => a.tallaX10 - b.tallaX10)
  return {
    frecuencias,
    estadios: [...estadios.values()].toSorted((a, b) => a.tallaX10 - b.tallaX10 || a.sexo - b.sexo || a.estadio - b.estadio),
    hayIndeterminados: frecuencias.some((f) => f.indeterminados > 0),
    sinLargo, sinSexo, sinEstadio
  }
}

/**
 * BR-SUB-014 a 016: la muestra se arma con los ejemplares, así que cada uno necesita su largo (error), su sexo (si la
 * muestra se separa por sexo) y, si es con estadío, su estadío cuando es macho o hembra.
 */
export function validarCargaPorEjemplares(ejemplares: (DatosEjemplar & EjemplarLargo)[], m: MedicionMuestra): Hallazgo[] {
  const h: Hallazgo[] = []
  const medida = m.modoMedicion === 1 ? 'largo estándar' : 'largo total'
  const campoLargo = m.modoMedicion === 1 ? 'largoEstandarMm' : 'largoTotalMm'
  for (const e of ejemplares) {
    const n = `Ejemplar ${e.nroEjemplar}`
    if (largoDe(e, m) == null) h.push(error('BR-SUB-014', `${n}: falta el ${medida}, con el que se arma la muestra`, campoLargo))
    if (m.discriminaSexo && e.sexo == null) h.push(advertencia('BR-SUB-015', `${n}: sin sexo; en la muestra cuenta como indeterminado`, 'sexo'))
    if (m.conEstadio && (e.sexo === 1 || e.sexo === 2) && e.estadio == null)
      h.push(error('BR-SUB-016', `${n}: falta el estadío; la muestra es con estadío`, 'estadio'))
  }
  return h
}
