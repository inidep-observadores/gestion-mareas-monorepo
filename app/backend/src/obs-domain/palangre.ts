// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
import { armarPosicion, finLance, inicioLance, posicionFinal, posicionInicial, proponerFechaFin, validarPosicion, type DatosLance } from './lance'
import { distanciaMillas, type Posicion } from './posicion'
import { formatearHora, instante, type Momento } from './tiempo'
import { advertencia, error, fechaTexto, type Hallazgo, num } from './validacion'

type N = number | null | undefined

/**
 * Extensión de palangre. En la parte común del lance, el inicio es el inicio del filado y el fin es el fin del
 * virado (docs/modelo-datos.md §3).
 */
export interface DatosPalangre {
  fechaFinFilado?: string | null
  horaFinFilado?: N
  profundidadFinFiladoM?: N
  fechaVirado?: string | null
  horaIniVirado?: N
  profundidadIniViradoM?: N
  tramosLineaMadre?: N
  largoLineaMadreM?: N
  anzuelosTotal?: N
  anzuelosConCarnada?: N
  anzuelosSinCarnada?: N
  gradosLatFinFilado?: N
  minutosLatFinFiladoX100?: N
  gradosLonFinFilado?: N
  minutosLonFinFiladoX100?: N
  gradosLatIniVirado?: N
  minutosLatIniViradoX100?: N
  gradosLonIniVirado?: N
  minutosLonIniViradoX100?: N
}

export interface MomentosPalangre {
  inicioFilado: Momento | null
  finFilado: Momento | null
  inicioVirado: Momento | null
  finVirado: Momento | null
}

/** Sin fecha de fin del filado (datos importados), es la del lance, o el día siguiente si cruzó la medianoche. */
export function momentosPalangre(l: DatosLance, p: DatosPalangre): MomentosPalangre {
  const inicioFilado = inicioLance(l)
  const finFilado =
    p.horaFinFilado == null
      ? null
      : { fecha: p.fechaFinFilado ?? (l.horaIni == null ? l.fecha : proponerFechaFin(l.fecha, l.horaIni, p.horaFinFilado)), hora: p.horaFinFilado }
  const inicioVirado = p.horaIniVirado == null || !p.fechaVirado ? null : { fecha: p.fechaVirado, hora: p.horaIniVirado }
  return { inicioFilado, finFilado, inicioVirado, finVirado: finLance(l) }
}

/** BR-PRO-006: en palangre la captura cuenta para el día del virado. */
export const fechaDeCapturaPalangre = (l: DatosLance, p: DatosPalangre): string => p.fechaVirado ?? l.fechaFin ?? l.fecha

/** Tiempo de reposo de la línea (fin del filado → inicio del virado), en minutos. */
export function reposoMinutos(l: DatosLance, p: DatosPalangre): number | null {
  const { finFilado, inicioVirado } = momentosPalangre(l, p)
  return finFilado && inicioVirado ? instante(inicioVirado) - instante(finFilado) : null
}

const PROFUNDIDAD = [50, 5000] as const
const momentoTexto = (m: Momento) => `${fechaTexto(m.fecha)} ${formatearHora(m.hora)}`
/** Las profundidades del lance van en décimas de metro; las propias del palangre, en metros. */
const metros = (x10: number | null | undefined) => (x10 == null ? x10 : x10 / 10)
const REPOSO_MAXIMO_MIN = 72 * 60

/** Lo del palangre de la marea que interviene en las cuentas del lance. */
export interface DatosPalangreMarea {
  largoTramoM?: N
  anzuelosPorTramo?: N
}

/** Tramos calados × lo que tiene cada uno (metros o anzuelos); null si falta alguno de los dos. */
export const porTramos = (tramos: N, porTramo: N): number | null => (tramos && porTramo ? tramos * porTramo : null)

/** BR-PLG-001: el palangre de la marea se identifica por su nombre. */
export function validarPalangreMarea(datos: { nombre: string }, otrosNombres: string[]): Hallazgo[] {
  const nombre = datos.nombre.trim().toLocaleLowerCase('es')
  if (!nombre) return [error('BR-PLG-001', 'Falta el nombre del palangre', 'nombre')]
  return otrosNombres.some((o) => o.trim().toLocaleLowerCase('es') === nombre)
    ? [error('BR-PLG-001', `Ya hay un palangre «${datos.nombre.trim()}» en la marea`, 'nombre')]
    : []
}

/** BR-PLG-002 y 004: el lance elige un palangre, y su largo calado cierra con los tramos. */
export function validarPalangreDelLance(p: DatosPalangre, palangre: DatosPalangreMarea | null | undefined): Hallazgo[] {
  if (!palangre) return [advertencia('BR-PLG-002', 'Falta elegir el palangre', 'palangreId')]
  const largo = porTramos(p.tramosLineaMadre, palangre.largoTramoM)
  return largo !== null && p.largoLineaMadreM != null && p.largoLineaMadreM !== largo
    ? [advertencia('BR-PLG-004', `El largo calado no cierra con los tramos: ${p.tramosLineaMadre} × ${palangre.largoTramoM} m son ${largo} m`, 'largoLineaMadreM')]
    : []
}

const MANIOBRA_MAXIMA_MN = 20
const VELOCIDAD_FILADO_MAXIMA_KN = 12
const NAVEGACION_MAXIMA_KN = 15
/** Margen entre las puntas de la línea al filarla y al virarla (deriva y error de la posición). */
const DERIVA_MAXIMA_MN = 5

const millas = (mn: number) => mn.toLocaleString('es-AR', { maximumFractionDigits: 1 })

/** Las puntas de la línea: inicio y fin del filado, e inicio y fin del virado. */
export function posicionesPalangre(l: DatosLance, p: DatosPalangre) {
  return {
    iniFilado: posicionInicial(l),
    finFilado: armarPosicion(p.gradosLatFinFilado, p.minutosLatFinFiladoX100, p.gradosLonFinFilado, p.minutosLonFinFiladoX100),
    iniVirado: armarPosicion(p.gradosLatIniVirado, p.minutosLatIniViradoX100, p.gradosLonIniVirado, p.minutosLonIniViradoX100),
    finVirado: posicionFinal(l)
  }
}

/** BR-PAL-009 a 011: largo de cada maniobra, puntas de la línea y navegación desde el filado anterior. */
function validarDistancias(l: DatosLance, p: DatosPalangre, anterior?: { lance: DatosLance; palangre: DatosPalangre } | null): Hallazgo[] {
  const h: Hallazgo[] = []
  const x = posicionesPalangre(l, p)
  const m = momentosPalangre(l, p)
  const horas = (a: Momento | null, b: Momento | null) => (a && b ? (instante(b) - instante(a)) / 60 : null)

  const maniobras = [
    ['El filado', x.iniFilado, x.finFilado, horas(m.inicioFilado, m.finFilado), 'latFinFilado'],
    ['El virado', x.iniVirado, x.finVirado, horas(m.inicioVirado, m.finVirado), 'latFin']
  ] as const
  for (const [cual, desde, hasta, duracion, campo] of maniobras) {
    if (!desde || !hasta) continue
    const d = distanciaMillas(desde, hasta)
    const v = duracion && duracion > 0 ? d / duracion : null
    if (d > MANIOBRA_MAXIMA_MN) h.push(advertencia('BR-PAL-009', `${cual} va de una punta a otra ${millas(d)} millas: revise las posiciones`, campo))
    else if (v !== null && v > VELOCIDAD_FILADO_MAXIMA_KN)
      h.push(advertencia('BR-PAL-009', `${cual} implica ${millas(v)} nudos entre sus posiciones`, campo))
  }

  // Se puede virar desde cualquiera de las dos puntas: se toma el sentido que mejor coincide
  type Par = [Posicion | null, Posicion | null, string, string]
  const sentidos: Par[][] = [
    [[x.iniFilado, x.iniVirado, 'El inicio del filado y el inicio del virado', 'latIniVirado'], [x.finFilado, x.finVirado, 'El fin del filado y el fin del virado', 'latFin']],
    [[x.iniFilado, x.finVirado, 'El inicio del filado y el fin del virado', 'latFin'], [x.finFilado, x.iniVirado, 'El fin del filado y el inicio del virado', 'latIniVirado']]
  ]
  // Con alguna posición sin cargar no se puede saber desde qué punta se viró
  const peores = Object.values(x).some((p) => !p) ? [] : sentidos.map((pares) =>
    pares.map(([a, b, cuales, campo]) => ({ d: distanciaMillas(a!, b!), cuales, campo })).toSorted((a, b) => b.d - a.d)[0]!)
  const peor = peores.toSorted((a, b) => a.d - b.d)[0]
  if (peor && peor.d > DERIVA_MAXIMA_MN)
    h.push(advertencia('BR-PAL-010', `${peor.cuales} están a ${millas(peor.d)} millas: la línea se vira cerca de donde se filó`, peor.campo))

  if (anterior && x.iniFilado) {
    const previas = posicionesPalangre(anterior.lance, anterior.palangre)
    // Si el filado anterior ya es imposible, su posición no sirve de referencia: el aviso va en ese lance
    const dudosa = previas.iniFilado && previas.finFilado && distanciaMillas(previas.iniFilado, previas.finFilado) > MANIOBRA_MAXIMA_MN
    const desde = dudosa ? null : previas.finFilado
    const duracion = horas(momentosPalangre(anterior.lance, anterior.palangre).finFilado, m.inicioFilado)
    if (desde && duracion && duracion > 0) {
      const v = distanciaMillas(desde, x.iniFilado) / duracion
      if (v > NAVEGACION_MAXIMA_KN)
        h.push(advertencia('BR-PAL-011', `Desde el fin del filado anterior hay ${millas(v)} nudos de velocidad implícita`, 'posicionInicial'))
    }
  }
  return h
}

/** BR-PAL-001 a 006 y 009 a 011. `anterior` es el lance anterior. */
export function validarPalangre(
  l: DatosLance, p: DatosPalangre, anterior?: { lance: DatosLance; palangre: DatosPalangre } | null
): Hallazgo[] {
  const h: Hallazgo[] = []
  const profundidades = [
    ['profundidadIniX10', metros(l.profundidadIniX10), 'de inicio del filado'],
    ['profundidadFinFiladoM', p.profundidadFinFiladoM, 'de fin del filado'],
    ['profundidadIniViradoM', p.profundidadIniViradoM, 'de inicio del virado'],
    ['profundidadFinX10', metros(l.profundidadFinX10), 'de fin del virado']
  ] as const
  for (const [campo, valor, cual] of profundidades) {
    if (valor != null && (valor < PROFUNDIDAD[0] || valor > PROFUNDIDAD[1]))
      h.push(error('BR-PAL-001', `La profundidad ${cual} cargada es ${num(valor)} m; debe ser de ${PROFUNDIDAD[0]} a ${PROFUNDIDAD[1]} m`, campo))
  }

  // Sin ella, el fin del virado se tomaría como del día del filado
  if (!p.fechaVirado) h.push(error('BR-PAL-002', 'Falta la fecha del virado', 'fechaVirado'))

  const m = momentosPalangre(l, p)
  const orden: [Momento | null, Momento | null, string, string][] = [
    [m.inicioFilado, m.finFilado, 'El fin del filado debe ser posterior a su inicio', 'horaFinFilado'],
    [m.finFilado, m.inicioVirado, 'El virado debe empezar después del fin del filado', 'horaIniVirado'],
    [m.inicioVirado, m.finVirado, 'El fin del virado debe ser posterior a su inicio', 'horaFin']
  ]
  for (const [antes, despues, mensaje, campo] of orden) {
    if (antes && despues && instante(despues) <= instante(antes))
      h.push(error('BR-PAL-002', `${mensaje} (va de ${momentoTexto(antes)} a ${momentoTexto(despues)})`, campo))
  }

  // Puede haber varias líneas en el agua; lo que no se puede es filar dos a la vez
  const finAnterior = anterior ? momentosPalangre(anterior.lance, anterior.palangre).finFilado : null
  if (finAnterior && m.inicioFilado && instante(m.inicioFilado) < instante(finAnterior))
    h.push(advertencia('BR-PAL-003', `El filado empieza (${momentoTexto(m.inicioFilado)}) antes de que termine el filado del lance anterior (${momentoTexto(finAnterior)})`, 'horaIni'))

  const reposo = reposoMinutos(l, p)
  if (reposo !== null && (reposo <= 0 || reposo > REPOSO_MAXIMO_MIN))
    h.push(advertencia('BR-PAL-004', reposo <= 0 ? `El tiempo de reposo es nulo o negativo (${num(Math.round(reposo / 6) / 10)} horas)` : `El tiempo de reposo (${num(Math.round(reposo / 6) / 10)} horas) supera las 72 horas`, 'horaIniVirado'))

  const intermedias = [
    [armarPosicion(p.gradosLatFinFilado, p.minutosLatFinFiladoX100, p.gradosLonFinFilado, p.minutosLonFinFiladoX100), 'del fin del filado', 'latFinFilado'],
    [armarPosicion(p.gradosLatIniVirado, p.minutosLatIniViradoX100, p.gradosLonIniVirado, p.minutosLonIniViradoX100), 'del inicio del virado', 'latIniVirado']
  ] as const
  for (const [pos, cual, campo] of intermedias) if (pos) h.push(...validarPosicion(pos, cual, campo))
  h.push(...validarDistancias(l, p, anterior))

  if (!(p.anzuelosTotal && p.anzuelosTotal > 0)) h.push(error('BR-PAL-005', 'Falta la cantidad total de anzuelos', 'anzuelosTotal'))
  else if (p.anzuelosConCarnada != null && p.anzuelosSinCarnada != null && p.anzuelosConCarnada + p.anzuelosSinCarnada !== p.anzuelosTotal)
    h.push(advertencia('BR-PAL-006', `Anzuelos con carnada (${p.anzuelosConCarnada}) más sin carnada (${p.anzuelosSinCarnada}) dan ${p.anzuelosConCarnada + p.anzuelosSinCarnada}, no el total (${p.anzuelosTotal})`, 'anzuelosTotal'))
  return h
}
