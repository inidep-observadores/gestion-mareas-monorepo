// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Reglas y cálculos propios del calamar (poteras). Plan y decisiones en docs/calamar.md; códigos en docs/reglas-negocio.md.
import { fechaDeInstante, formatearHora, instante } from './tiempo'
import { advertencia, error, fechaTexto, type Hallazgo, num } from './validacion'

type N = number | null | undefined
type T = string | null | undefined

// ── Captura ──────────────────────────────────────────────────────────────────

/** *Illex argentinus*, el calamar cuya captura se calcula desde la producción. */
export const CODIGO_ILLEX = '5702150101'
/** Los productos que van en blocks, en el orden de la planilla. */
export const PRODUCTOS_BLOCK = ['ENTERO', 'VAINA', 'REJO'] as const

/** Factor de captura (peso vivo / peso de producto, ×100) de la planilla `Muestreo_OBs`: la vaina cuenta doble. */
export const FACTOR_CALAMAR_X100: Readonly<Record<string, number>> = { ENTERO: 100, VAINA: 200 }
/** El rejo (tentáculos) suma en la producción pero no en la captura. */
export const PRODUCTO_SIN_CAPTURA = 'REJO'

export interface ProduccionCalamar {
  /** Código del producto (`ENTERO`, `VAINA`, `REJO`…) */
  producto: string
  pesoG: number
  /** El de la marea; si falta, el de la planilla */
  factorConversionX100?: N
}

/** «ENTERO S» → «Entero S», para los mensajes. */
export const nombreDeBlock = (producto: string, categoria = '') =>
  `${producto.charAt(0)}${producto.slice(1).toLowerCase()} ${categoria}`.trim()

/** Peso de la producción en blocks. */
export const pesoBlocksG = (blocks: number, pesoBlockG: number) => blocks * pesoBlockG

/**
 * La captura de un lance no se declara, se calcula siempre: producción llevada a peso vivo + muestra + descarte de
 * producción. Sin nada de eso, null.
 */
export function capturaCalamarG(d: { produccion: ProduccionCalamar[]; pesoMuestraG?: N; descarteProduccionG?: N }): number | null {
  if (!d.produccion.length && d.pesoMuestraG == null && d.descarteProduccionG == null) return null
  const deProduccion = d.produccion
    .filter((p) => p.producto !== PRODUCTO_SIN_CAPTURA)
    .reduce((s, p) => s + (p.pesoG * (p.factorConversionX100 ?? FACTOR_CALAMAR_X100[p.producto] ?? 100)) / 100, 0)
  return Math.round(deProduccion + (d.pesoMuestraG ?? 0) + (d.descarteProduccionG ?? 0))
}

// ── Muestra biológica ────────────────────────────────────────────────────────

/** Ejemplares que pide el protocolo por muestra. */
export const EJEMPLARES_POR_MUESTRA = 150
export const LARGO_MANTO_MM = { desde: 50, hasta: 400 }
export const PESO_EJEMPLAR_G = { desde: 35, hasta: 1200 }
/**
 * BR-CAL-010: cuánto puede apartarse la balanza de la suma de los ejemplares: 1 % de la suma y no menos de 50 g. Los pesos
 * individuales se anotan redondeados y, en 150 ejemplares, eso solo ya puede pasar de 50 g.
 */
export const toleranciaPesoMuestraG = (sumaG: number): number => Math.max(50, sumaG * 0.01)

export interface EjemplarCalamar {
  nroEjemplar: number
  sexo?: N
  estadio?: N
  /** Largo de manto */
  largoTotalMm?: N
  pesoTotalGX10?: N
  nidamentalMm?: N
  hectocotiloTotalMm?: N
  hectocotiloSinVentosasMm?: N
}

const sumaPesosG = (ejemplares: { pesoTotalGX10?: N }[]) => ejemplares.reduce((s, e) => s + (e.pesoTotalGX10 ?? 0), 0) / 10

/** El peso de la muestra es el de la balanza, si se cargó; si no, la suma de los ejemplares. */
export function pesoMuestraCalamarG(ejemplares: { pesoTotalGX10?: N }[], medidoG?: N): number | null {
  if (medidoG != null) return medidoG
  const suma = sumaPesosG(ejemplares)
  return suma ? Math.round(suma) : null
}

/** Porcentaje del brazo hectocotilizado que ya no tiene ventosas. */
export function hectocotilizacionPct(e: { hectocotiloTotalMm?: N; hectocotiloSinVentosasMm?: N }): number | null {
  const { hectocotiloTotalMm: total, hectocotiloSinVentosasMm: sin } = e
  return total && sin != null ? Math.round((sin * 100) / total) : null
}

/**
 * BR-CAL-001 a 008 y 020 sobre un ejemplar. La escala de estadios (según el sexo) y la de repleción las controla
 * `validarEjemplar`, que las toma de la especie.
 */
export function validarEjemplarCalamar(e: EjemplarCalamar, { sinMedidasSexuales = false } = {}): Hallazgo[] {
  const h: Hallazgo[] = []
  const n = `Ejemplar ${e.nroEjemplar}`
  // Sin sexo determinado no hay gónada que mirar: el indeterminado no lleva estadío
  const indeterminado = e.sexo === 3
  for (const [campo, nombre] of [['largoTotalMm', 'el largo de manto'], ['sexo', 'el sexo'], ['estadio', 'el estadío']] as const)
    if (e[campo] == null && !(campo === 'estadio' && indeterminado)) h.push(error('BR-CAL-001', `${n}: falta ${nombre}`, campo))
  if (indeterminado && e.estadio != null) h.push(error('BR-CAL-020', `${n}: un ejemplar de sexo indeterminado no lleva estadío`, 'estadio'))
  const conHectocotilo = e.hectocotiloTotalMm != null || e.hectocotiloSinVentosasMm != null
  if (e.nidamentalMm != null && e.sexo != null && e.sexo !== 2)
    h.push(error('BR-CAL-002', `${n}: las glándulas nidamentales son de las hembras`, 'nidamentalMm'))
  if (conHectocotilo && e.sexo != null && e.sexo !== 1)
    h.push(error('BR-CAL-003', `${n}: el hectocotilo es de los machos`, 'hectocotiloTotalMm'))
  if (e.hectocotiloTotalMm != null && e.hectocotiloSinVentosasMm != null && e.hectocotiloSinVentosasMm > e.hectocotiloTotalMm)
    h.push(error('BR-CAL-004', `${n}: la porción sin ventosas (${e.hectocotiloSinVentosasMm} mm) supera el largo total del brazo (${e.hectocotiloTotalMm} mm)`, 'hectocotiloSinVentosasMm'))
  const largo = e.largoTotalMm
  if (largo != null && (largo < LARGO_MANTO_MM.desde || largo > LARGO_MANTO_MM.hasta))
    h.push(advertencia('BR-CAL-005', `${n}: el largo de manto (${largo} mm) está fuera de ${LARGO_MANTO_MM.desde}–${LARGO_MANTO_MM.hasta} mm`, 'largoTotalMm'))
  const peso = e.pesoTotalGX10 == null ? null : e.pesoTotalGX10 / 10
  if (peso != null && (peso < PESO_EJEMPLAR_G.desde || peso > PESO_EJEMPLAR_G.hasta))
    h.push(advertencia('BR-CAL-006', `${n}: el peso (${num(peso)} g) está fuera de ${PESO_EJEMPLAR_G.desde}–${PESO_EJEMPLAR_G.hasta} g`, 'pesoTotalGX10'))
  if (sinMedidasSexuales) return h
  // BR-CAL-007: orientativo. Desde el estadio IV la hectocotilización es de 35 % o más; antes no pasa de 45 %
  const pct = e.sexo === 1 ? hectocotilizacionPct(e) : null
  if (pct != null && e.estadio != null && (e.estadio >= 4 ? pct < 35 : pct > 45))
    h.push(advertencia('BR-CAL-007', `${n}: ${pct} % de hectocotilización no concuerda con el estadío ${e.estadio}`, 'estadio'))
  if (e.sexo === 1 && e.estadio != null && e.estadio >= 4 && !conHectocotilo)
    h.push(advertencia('BR-CAL-008', `${n}: macho maduro sin medidas del hectocotilo`, 'hectocotiloTotalMm'))
  if (e.sexo === 2 && e.estadio != null && e.estadio >= 3 && e.nidamentalMm == null)
    h.push(advertencia('BR-CAL-008', `${n}: hembra madura sin largo de la glándula nidamental`, 'nidamentalMm'))
  return h
}

// ── Lectura en voz alta, para cotejar con la planilla de papel ───────────────

export type EjemplarLeido = Omit<EjemplarCalamar, 'nroEjemplar'> & { replecionGastrica?: N }

/**
 * Los valores de un ejemplar, sin nombrar los campos, en el orden de la planilla: largo, peso, sexo, estadío, repleción,
 * nidamental, hectocotilo total y sin ventosas. El punto y coma hace la pausa (la coma se confundiría con un decimal).
 * Lo que falta y la muestra sí registra se dice «vacío», para que no se corra el orden; `muestra` son todos sus ejemplares.
 */
export function textoLecturaEjemplar(e: EjemplarLeido, muestra: EjemplarLeido[]): string {
  const registra = (campo: keyof EjemplarLeido) => muestra.some((x) => x[campo] != null)
  const valores: [N, boolean][] = [
    [e.largoTotalMm, true],
    [e.pesoTotalGX10 == null ? null : e.pesoTotalGX10 / 10, registra('pesoTotalGX10')],
    [e.sexo, true],
    // El indeterminado no lo lleva: solo se dice «vacío» si detrás viene la repleción
    [e.estadio, e.sexo !== 3 || registra('replecionGastrica')],
    [e.replecionGastrica, registra('replecionGastrica')],
    // Las medidas del sexo van al final: si no se tomaron, no corren nada
    [e.nidamentalMm, false],
    [e.hectocotiloTotalMm, e.hectocotiloSinVentosasMm != null],
    [e.hectocotiloSinVentosasMm, false]
  ]
  return valores.flatMap(([v, avisar]) => (v == null ? (avisar ? ['vacío'] : []) : [String(v).replace('.', ',')])).join('; ')
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const fechaDicha = (iso: string) => {
  const [anio, mes, dia] = iso.split('-').map(Number)
  return `${dia} de ${MESES[mes! - 1]} de ${anio}`
}

/** Lo que se dice al empezar, pausar, retomar y terminar. */
export const FRASES_LECTURA = {
  inicio: (nro: number) => `Iniciamos el control en el ejemplar número ${nro}.`,
  pausa: 'Pausa.',
  continuar: (nro: number) => `Continuamos el control desde el ejemplar número ${nro}.`,
  detener: (nro: number) => `Finalizamos el control en el ejemplar número ${nro}.`,
  fin: (lance?: { nroLance: number; fecha: string }) =>
    `Finalizamos el control de la muestra${lance ? ` correspondiente al lance número ${lance.nroLance}, del día ${fechaDicha(lance.fecha)}` : ''}.`
}

/** BR-CAL-009 y 010 sobre la muestra completa. */
export function validarMuestraCalamar(ejemplares: { pesoTotalGX10?: N }[], pesoMedidoG?: N): Hallazgo[] {
  const h: Hallazgo[] = []
  if (ejemplares.length < EJEMPLARES_POR_MUESTRA)
    h.push(advertencia('BR-CAL-009', `La muestra tiene ${ejemplares.length} ejemplares de los ${EJEMPLARES_POR_MUESTRA} del protocolo`, 'ejemplares'))
  const suma = sumaPesosG(ejemplares)
  if (pesoMedidoG != null && suma && Math.abs(pesoMedidoG - suma) > toleranciaPesoMuestraG(suma))
    h.push(advertencia('BR-CAL-010', `El peso medido de la muestra (${num(pesoMedidoG)} g) no coincide con la suma de los ejemplares (${num(suma)} g)`, 'pesoMuestraG'))
  // Sin pesos individuales (tipo de muestra 3 de arrastreros) hace falta el total de la muestra
  if (ejemplares.length && pesoMedidoG == null && !suma)
    h.push(advertencia('BR-CAL-010', 'Falta el peso de la muestra: sin peso por ejemplar, cargue el de la balanza', 'pesoMuestraG'))
  return h
}

// ── Lances y días ────────────────────────────────────────────────────────────

/** La planilla espera un lance por día. Es regla del dominio: la base admite más. */
export const LANCES_POR_DIA = 1

export interface TiemposLance {
  fecha: string
  horaIni?: N
  fechaFin?: T
  horaFin?: N
}

const momento = (fecha: T, hora: N) => (fecha && hora != null ? instante({ fecha, hora }) : null)

/**
 * El fin del lance de calamar no se anota: la planilla de a bordo trae el inicio y las horas de pesca. La base guarda
 * nulos y el fin se calcula al leer (suele caer al día siguiente).
 */
export function finDePotera(l: Pick<TiemposLance, 'fecha' | 'horaIni'>, minutosPesca: N): { fechaFin: string | null; horaFin: number | null } {
  const inicio = momento(l.fecha, l.horaIni)
  if (inicio == null || minutosPesca == null || minutosPesca <= 0) return { fechaFin: null, horaFin: null }
  const fecha = fechaDeInstante(inicio + minutosPesca)
  return { fechaFin: fecha, horaFin: inicio + minutosPesca - instante({ fecha, hora: 0 }) }
}

/** BR-CAL-011: el lance de calamar lleva la hora de inicio y el tiempo de pesca, de donde sale su fin. */
export function validarTiemposLance(l: Pick<TiemposLance, 'horaIni'>, minutosPesca: N): Hallazgo[] {
  const h: Hallazgo[] = []
  if (l.horaIni == null) h.push(error('BR-CAL-011', 'Falta la hora de inicio', 'horaIni'))
  if (minutosPesca == null || minutosPesca <= 0) h.push(error('BR-CAL-011', 'Falta el tiempo de pesca', 'minutosPesca'))
  return h
}

/** BR-CAL-019: las líneas no pasan del fondo. */
export function validarEsfuerzoPotera(
  l: { profundidadIniX10?: N }, p: { profundidadLineaX10?: N } | null | undefined
): Hallazgo[] {
  return p?.profundidadLineaX10 != null && l.profundidadIniX10 != null && p.profundidadLineaX10 > l.profundidadIniX10
    ? [advertencia('BR-CAL-019', `Las líneas (${num(p.profundidadLineaX10 / 10)} m) están a más profundidad que el fondo (${num(l.profundidadIniX10 / 10)} m)`, 'profundidadLineaX10')]
    : []
}

/**
 * La hoja de muestra trae solo la hora de la toma: si es anterior a la de inicio del lance, es de la madrugada
 * siguiente.
 */
export function fechaDeLaToma(l: Pick<TiemposLance, 'fecha' | 'horaIni'>, horaToma: number): string {
  return l.horaIni != null && horaToma < l.horaIni ? fechaDeInstante(instante({ fecha: l.fecha, hora: 0 }) + 1440) : l.fecha
}

function momentoTexto(minutos: number): string {
  const fecha = fechaDeInstante(minutos)
  return `${fechaTexto(fecha)} ${formatearHora(minutos - instante({ fecha, hora: 0 }))}`
}

/**
 * BR-CAL-012: la muestra se toma desde que empieza el lance. Después del fin, en poteras no puede ser (`enElLance`:
 * se pesca mientras dura el lance); en un arrastrero se muestrea lo ya virado y solo se avisa.
 */
export function validarToma(l: TiemposLance, fechaToma: T, horaToma: N, enElLance = false): Hallazgo[] {
  const toma = momento(fechaToma, horaToma)
  if (toma == null) return []
  const inicio = momento(l.fecha, l.horaIni)
  const fin = momento(l.fechaFin, l.horaFin)
  if (inicio != null && toma < inicio) return [error('BR-CAL-012', `La toma de la muestra (${momentoTexto(toma)}) es anterior al inicio del lance (${momentoTexto(inicio)})`, 'horaToma')]
  if (fin != null && toma > fin) return [(enElLance ? error : advertencia)('BR-CAL-012', `La toma de la muestra (${momentoTexto(toma)}) es posterior al fin del lance (${momentoTexto(fin)})`, 'horaToma')]
  return []
}

/** BR-CAL-013: `fechasDeOtros` son las de los demás lances de la marea. */
export function validarLancesDelDia(fecha: string, fechasDeOtros: string[]): Hallazgo[] {
  return fechasDeOtros.filter((f) => f === fecha).length >= LANCES_POR_DIA
    ? [error('BR-CAL-013', 'Ya hay un lance en esa fecha', 'fecha')]
    : []
}

/** Notas de un día sin lance (la lista de la planilla, sin «Pescando»). */
export const NOTAS_JORNADA = [
  { codigo: 'zarpada', texto: 'Zarpada' },
  { codigo: 'arribo', texto: 'Arribo' },
  { codigo: 'en_puerto', texto: 'En Puerto' },
  { codigo: 'navegando', texto: 'Navegando' },
  { codigo: 'explorando', texto: 'Explorando' },
  { codigo: 'trasbordo', texto: 'Trasbordo de producción' },
  { codigo: 'en_rada', texto: 'En Rada' },
  { codigo: 'a_la_capa', texto: 'A la Capa' },
  { codigo: 'averia', texto: 'Avería técnica' }
] as const

/** BR-CAL-014: un día sin pesca no tiene lance, y su nota es de la lista. */
export function validarJornada(j: { fecha: string; nota: string }, fechasDeLances: string[]): Hallazgo[] {
  const h: Hallazgo[] = []
  if (fechasDeLances.includes(j.fecha)) h.push(error('BR-CAL-014', 'Ese día tiene un lance', 'fecha'))
  if (!NOTAS_JORNADA.some((n) => n.codigo === j.nota)) h.push(error('BR-CAL-014', 'Elija qué hizo el buque ese día', 'nota'))
  return h
}

/** Días de `desde` a `hasta` (inclusive) sin lance ni jornada: la planilla necesita una fila por cada uno. */
export function diasSinRegistro(desde: string, hasta: string, registrados: string[]): string[] {
  const hay = new Set(registrados)
  const dias: string[] = []
  const fin = instante({ fecha: hasta, hora: 0 })
  for (let t = instante({ fecha: desde, hora: 0 }); t <= fin; t += 1440) {
    const fecha = new Date(t * 60_000).toISOString().slice(0, 10)
    if (!hay.has(fecha)) dias.push(fecha)
  }
  return dias
}

/**
 * Los días sin registro de una etapa: de la zarpada al arribo o, si sigue en curso, al último día cargado (sin ninguno, la
 * zarpada). Los que todavía no llegaron no faltan.
 */
export function diasFaltantesDeEtapa(e: { fechaZarpada: string; fechaArribo?: T }, registrados: string[], hoy: string): string[] {
  const hasta = e.fechaArribo ?? registrados.filter((f) => f >= e.fechaZarpada).toSorted().at(-1) ?? e.fechaZarpada
  return diasSinRegistro(e.fechaZarpada, hasta < hoy ? hasta : hoy, registrados)
}

/** BR-CAL-015 */
export const validarDias = (dias: string[]): Hallazgo[] =>
  dias.map((f) =>
    advertencia('BR-CAL-015', `El ${f.split('-').reverse().join('/')} no tiene lance ni día sin pesca`)
  )

// ── Muestreo de blocks ───────────────────────────────────────────────────────

/** Rango teórico del largo de manto, en cm, de cada clasificación por talla (protocolo). */
export const RANGOS_BLOCK_CM: Readonly<Record<string, readonly [number, number]>> = {
  SSS: [10, 13.9], SS: [14, 17.9], S: [18, 22.9], SM: [23, 24.9], M: [25, 27.9], L: [28, 32.9]
}
/** Blocks a muestrear de cada producto y clasificación en la marea. */
/** El curso de observadores 2026 pide cinco; el protocolo, anterior, decía cuatro. */
export const BLOCKS_POR_CLASIFICACION = 5

/** BR-CAL-016: las clasificaciones son nombres libres; solo se controlan las del protocolo. */
export function validarTallasBlock(clasificacion: string, tallasCm: number[]): Hallazgo[] {
  const rango = RANGOS_BLOCK_CM[clasificacion.trim().toUpperCase()]
  if (!rango) return []
  const fuera = tallasCm.filter((t) => t < Math.floor(rango[0]) || t > Math.floor(rango[1]))
  return fuera.length
    ? [advertencia('BR-CAL-016', `Hay tallas fuera del rango de ${clasificacion} (${rango[0]} a ${String(rango[1]).replace('.', ',')} cm): ${[...new Set(fuera)].join(', ')}`, 'tallas')]
    : []
}

/**
 * BR-CAL-017: `muestreados` es la clave «producto clasificación» de cada block medido en la marea y `producidos`, las de
 * lo producido (se avisa también de lo que no tiene ninguno medido). El rejo no se muestrea.
 */
export function validarBlocksMuestreados(muestreados: string[], producidos: string[] = []): Hallazgo[] {
  const claves = [...new Set([...producidos, ...muestreados])].filter((c) => !c.startsWith(PRODUCTO_SIN_CAPTURA))
  return claves.flatMap((clave) => {
    const n = muestreados.filter((x) => x === clave).length
    return n < BLOCKS_POR_CLASIFICACION
      ? [advertencia('BR-CAL-017', `${nombreDeBlock(clave.split(' ')[0]!, clave.split(' ').slice(1).join(' '))}: ${n} de ${BLOCKS_POR_CLASIFICACION} blocks muestreados en la marea`)]
      : []
  })
}

// ── Planilla Muestreo_OBs ────────────────────────────────────────────────────

/** Coordenada como la pide la planilla: GG.MM (44.57 = 44° 57'), con los minutos enteros. */
export function gradosPuntoMinutos(grados: N, minutosX100: N): number | null {
  if (grados == null) return null
  const total = grados * 60 + Math.round((minutosX100 ?? 0) / 100)
  return (Math.floor(total / 60) * 100 + (total % 60)) / 100
}

/** Horas de pesca como Hs.min (7.30 = 7 h 30 min). */
export const horasPuntoMinutos = (minutos: N): number | null => (minutos == null ? null : (Math.floor(minutos / 60) * 100 + (minutos % 60)) / 100)
