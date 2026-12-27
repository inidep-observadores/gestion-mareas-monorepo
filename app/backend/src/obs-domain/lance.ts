// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
import { distanciaMillas, gradosDecimales, type Posicion } from './posicion'
import { fechaDeInstante, formatearHora, instante, type Momento } from './tiempo'
import { advertencia, error, fechaTexto, type Hallazgo, num } from './validacion'

type N = number | null | undefined

/** Campos del lance que usan los cálculos y validaciones (los nombres son los de la base). */
export interface DatosLance {
  nroLance: number
  arteId?: string | null
  fecha: string
  horaIni?: N
  fechaFin?: string | null
  horaFin?: N
  gradosLatIni?: N
  minutosLatIniX100?: N
  gradosLonIni?: N
  minutosLonIniX100?: N
  gradosLatFin?: N
  minutosLatFinX100?: N
  gradosLonFin?: N
  minutosLonFinX100?: N
  profundidadIniX10?: N
  profundidadFinX10?: N
  rumboGrados?: N
  estadoTiempoCodigo?: N
  estadoMarCodigo?: N
  vientoDireccion?: N
  vientoVelocidadX10?: N
  temperaturaAireX10?: N
  temperaturaSuperficieX10?: N
  temperaturaFondoX10?: N
  presionX10?: N
}

export const VELOCIDAD_MAXIMA_NUDOS = 15
const DURACION_MAXIMA_MIN = 12 * 60

/** BR-LAN-008: rango de posición del Mar Argentino, en grados (S y W). */
export const RANGO_POSICION = { latitud: [30, 65], longitud: [30, 70] } as const

/** BR-LAN-013: rangos razonables de ambiente (advertencia fuera de ellos). Valores propuestos, a confirmar. */
export const RANGOS_AMBIENTE = {
  temperaturaAireX10: [-300, 450, 'temperatura del aire', '°C'],
  temperaturaSuperficieX10: [-20, 350, 'temperatura de superficie', '°C'],
  temperaturaFondoX10: [-20, 300, 'temperatura de fondo', '°C'],
  presionX10: [9000, 11000, 'presión', 'hPa'],
  vientoVelocidadX10: [0, 1000, 'velocidad del viento', 'nudos']
} as const

export const inicioLance = (l: Pick<DatosLance, 'fecha' | 'horaIni'>): Momento | null =>
  l.horaIni == null ? null : { fecha: l.fecha, hora: l.horaIni }

export const finLance = (l: Pick<DatosLance, 'fecha' | 'fechaFin' | 'horaFin'>): Momento | null =>
  l.horaFin == null ? null : { fecha: l.fechaFin ?? l.fecha, hora: l.horaFin }

/** Minutos entre inicio y fin; null si falta alguno. */
export function duracionMinutos(l: DatosLance): number | null {
  const ini = inicioLance(l)
  const fin = finLance(l)
  return ini && fin ? instante(fin) - instante(ini) : null
}

/** Fecha más `dias` días. */
export const sumarDias = (fecha: string, dias: number): string => fechaDeInstante(instante({ fecha, hora: 0 }) + dias * 1440)

/** BR-LAN-004: si la hora de fin es menor que la de inicio, el lance cruzó la medianoche. */
export const proponerFechaFin = (fecha: string, horaIni: number, horaFin: number): string =>
  horaFin < horaIni ? sumarDias(fecha, 1) : fecha

export function armarPosicion(gLat: N, mLat: N, gLon: N, mLon: N): Posicion | null {
  if (gLat == null || gLon == null) return null
  return { latitud: { grados: gLat, minutosX100: mLat ?? 0 }, longitud: { grados: gLon, minutosX100: mLon ?? 0 } }
}

export const posicionInicial = (l: DatosLance): Posicion | null =>
  armarPosicion(l.gradosLatIni, l.minutosLatIniX100, l.gradosLonIni, l.minutosLonIniX100)

export const posicionFinal = (l: DatosLance): Posicion | null =>
  armarPosicion(l.gradosLatFin, l.minutosLatFinX100, l.gradosLonFin, l.minutosLonFinX100)

/** Velocidad en nudos para recorrer la distancia en ese tiempo; null si el tiempo no es positivo. */
export function velocidadNudos(desde: Posicion, hasta: Posicion, minutos: number): number | null {
  return minutos > 0 ? (distanciaMillas(desde, hasta) * 60) / minutos : null
}

/**
 * BR-LAN-014: cuadrícula estadística. Base = grados de latitud × 100 + grados de longitud, más .1 a .4 según el
 * cuadrante de 30' (SPEC REQ-3.3.1). Menos de 3500 es inválida (REQ-3.3.2).
 */
export function cuadricula({ latitud, longitud }: Posicion): { codigo: string; valida: boolean } {
  const base = latitud.grados * 100 + longitud.grados
  const latBaja = latitud.minutosX100 <= 3000
  const lonBaja = longitud.minutosX100 <= 3000
  const cuadrante = latBaja ? (lonBaja ? 2 : 1) : lonBaja ? 4 : 3
  return { codigo: `${base}.${cuadrante}`, valida: base >= 3500 }
}

export interface ContextoLance {
  /** Números de los demás lances de la marea: la numeración es correlativa en toda la marea */
  otrosNumeros?: number[]
  /** Lance anterior por número, si existe */
  anterior?: DatosLance | null
  /** Artes de la marea (BR-LAN-015) */
  artesMarea?: string[]
  /** Arribo de la etapa en la que cae el lance (BR-LAN-019); que caiga en una etapa es BR-MAR-008 */
  arriboEtapa?: string | null
  /** Fecha de hoy (AAAA-MM-DD), para BR-LAN-019 */
  hoy?: string
  /**
   * En palangre el fin del lance es el del virado, días después y con otras líneas en el agua: no valen la duración, el orden con el
   * anterior ni las velocidades implícitas (BR-LAN-005 a 007, 010 y 011). El orden lo revisa BR-PAL.
   */
  palangre?: boolean
}

/** Límite inferior de cada número de la escala Beaufort, en nudos (0: menos de 1 nudo). */
const BEAUFORT_NUDOS = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64]

/** Viento de un grado Beaufort, para mostrarlo: «menos de 1 kn», «7–10 kn», «64 kn o más». */
export function rangoBeaufort(grado: number): string {
  if (grado <= 0) return `menos de ${BEAUFORT_NUDOS[0]} kn`
  const desde = BEAUFORT_NUDOS[grado - 1]
  const hasta = BEAUFORT_NUDOS[grado]
  if (desde === undefined) return ''
  return hasta === undefined ? `${desde} kn o más` : `${desde}–${hasta - 1} kn`
}

/** Viento medio, en nudos, de un grado Beaufort (el DBF legacy guarda la fuerza del viento en esa escala). */
export function nudosDeBeaufort(grado: number): number {
  const desde = BEAUFORT_NUDOS[grado - 1]
  if (desde === undefined) return 0
  const hasta = BEAUFORT_NUDOS[grado]
  return hasta === undefined ? desde : Math.round((desde + hasta - 1) / 2)
}

/** Número de la escala Beaufort que corresponde a un viento en nudos. */
export const beaufort = (nudos: number): number => BEAUFORT_NUDOS.filter((limite) => nudos >= limite).length

const horaTexto = (hora: number | null | undefined) => (hora == null ? 'sin hora' : formatearHora(hora))

/** BR-LAN-018: el estado del mar suele ir con el viento; se admite un grado de diferencia. */
export const TOLERANCIA_BEAUFORT = 1

const gradosTexto = (c: { grados: number; minutosX100: number }) => `${Math.abs(c.grados)}° ${num(c.minutosX100 / 100)}'`

export function validarPosicion(p: Posicion, cual: string, campo: string): Hallazgo[] {
  const h: Hallazgo[] = []
  const lat = gradosDecimales(p.latitud)
  const lon = gradosDecimales(p.longitud)
  if (lat === 0 && lon === 0) return [error('BR-LAN-009', `La posición ${cual} es 0, 0`, campo)]
  const [latMin, latMax] = RANGO_POSICION.latitud
  const [lonMin, lonMax] = RANGO_POSICION.longitud
  if (lat < latMin || lat > latMax) h.push(error('BR-LAN-008', `La latitud ${cual} (${gradosTexto(p.latitud)} S) está fuera de ${latMin}°S–${latMax}°S`, campo))
  if (lon < lonMin || lon > lonMax) h.push(error('BR-LAN-008', `La longitud ${cual} (${gradosTexto(p.longitud)} O) está fuera de ${lonMin}°W–${lonMax}°W`, campo))
  if (p.latitud.minutosX100 >= 6000 || p.longitud.minutosX100 >= 6000)
    h.push(error('BR-LAN-008', `Los minutos de la posición ${cual} (${num(p.latitud.minutosX100 / 100)}' de latitud y ${num(p.longitud.minutosX100 / 100)}' de longitud) deben ser menores que 60`, campo))
  return h
}

/** Reglas comunes del lance: BR-LAN-001 a 016. */
export function validarLance(l: DatosLance, ctx: ContextoLance = {}): Hallazgo[] {
  const h: Hallazgo[] = []
  if (!(l.nroLance > 0)) h.push(error('BR-LAN-001', `El número de lance cargado es ${l.nroLance}; debe ser mayor que 0`, 'nroLance'))
  else if (ctx.otrosNumeros?.includes(l.nroLance))
    h.push(error('BR-LAN-001', `Ya hay un lance ${l.nroLance} en la marea`, 'nroLance'))
  if (ctx.anterior && l.nroLance !== ctx.anterior.nroLance + 1)
    h.push(advertencia('BR-LAN-002', `Salto en la numeración: el lance anterior es el ${ctx.anterior.nroLance}`, 'nroLance'))
  if (!l.fecha) h.push(error('BR-LAN-003', 'Falta la fecha del lance', 'fecha'))

  const duracion = l.fecha && !ctx.palangre ? duracionMinutos(l) : null
  if (duracion !== null) {
    if (duracion < 0) h.push(error('BR-LAN-005', `El fin del lance (${horaTexto(l.horaFin)}) es anterior al inicio (${horaTexto(l.horaIni)})`, 'horaFin'))
    else if (duracion === 0) h.push(advertencia('BR-LAN-005', `El inicio y el fin del lance son iguales (${horaTexto(l.horaIni)})`, 'horaFin'))
    else if (duracion > DURACION_MAXIMA_MIN) h.push(advertencia('BR-LAN-006', `El lance dura ${num(Math.round(duracion / 6) / 10)} horas (más de 12)`, 'horaFin'))
  }

  const anteriorFin = ctx.anterior && !ctx.palangre ? finLance(ctx.anterior) : null
  const inicio = l.fecha ? inicioLance(l) : null
  if (anteriorFin && inicio && instante(inicio) < instante(anteriorFin))
    h.push(error('BR-LAN-007', `El lance empieza (${horaTexto(inicio.hora)} del ${fechaTexto(inicio.fecha)}) antes de que termine el anterior (${horaTexto(anteriorFin.hora)} del ${fechaTexto(anteriorFin.fecha)})`, 'horaIni'))

  const pIni = posicionInicial(l)
  const pFin = posicionFinal(l)
  if (pIni) h.push(...validarPosicion(pIni, 'inicial', 'posicionInicial'))
  if (pFin) h.push(...validarPosicion(pFin, 'final', 'posicionFinal'))
  if (pIni && pFin && duracion && duracion > 0) {
    const v = velocidadNudos(pIni, pFin, duracion)
    if (v !== null && v > VELOCIDAD_MAXIMA_NUDOS)
      h.push(advertencia('BR-LAN-010', `Entre el inicio y el fin hay ${v.toFixed(1)} nudos de velocidad implícita`, 'posicionFinal'))
  }
  const pFinAnterior = ctx.anterior ? posicionFinal(ctx.anterior) : null
  if (pFinAnterior && pIni && anteriorFin && inicio) {
    const v = velocidadNudos(pFinAnterior, pIni, instante(inicio) - instante(anteriorFin))
    if (v !== null && v > VELOCIDAD_MAXIMA_NUDOS)
      h.push(advertencia('BR-LAN-011', `Desde el fin del lance anterior hay ${v.toFixed(1)} nudos de velocidad implícita`, 'posicionInicial'))
  }

  for (const [campo, [min, max, nombre, unidad]] of Object.entries(RANGOS_AMBIENTE)) {
    const v = l[campo as keyof typeof RANGOS_AMBIENTE]
    if (v != null && (v < min || v > max))
      h.push(advertencia('BR-LAN-013', `La ${nombre} (${num(v / 10)} ${unidad}) está fuera de ${min / 10}–${max / 10} ${unidad}`, campo))
  }
  if (l.vientoDireccion != null && (l.vientoDireccion < 0 || l.vientoDireccion > 360))
    h.push(error('BR-LAN-013', `La dirección del viento cargada es ${l.vientoDireccion}; debe ser de 1 a 360 (0 sin dato)`, 'vientoDireccion'))

  if (l.arteId == null) h.push(error('BR-LAN-015', 'Falta el arte de pesca', 'arteId'))
  else if (ctx.artesMarea && !ctx.artesMarea.includes(l.arteId))
    h.push(error('BR-LAN-015', 'El arte no es una de las artes de la marea', 'arteId'))

  if (l.vientoVelocidadX10 != null && l.estadoMarCodigo != null && l.estadoMarCodigo >= 0 && l.estadoMarCodigo <= 12) {
    const nudos = l.vientoVelocidadX10 / 10
    const escala = beaufort(nudos)
    if (Math.abs(escala - l.estadoMarCodigo) > TOLERANCIA_BEAUFORT)
      h.push(advertencia('BR-LAN-018',
        `Un viento de ${String(nudos).replace('.', ',')} kn es Beaufort ${escala}, y el estado del mar figura ${l.estadoMarCodigo}`,
        'vientoVelocidadX10'))
  }

  if (l.fecha) {
    const termina = l.fechaFin ?? l.fecha
    if (ctx.arriboEtapa && termina > ctx.arriboEtapa)
      h.push(advertencia('BR-LAN-019', `El lance termina (${fechaTexto(termina)}) después del arribo de la etapa (${fechaTexto(ctx.arriboEtapa)})`, 'fechaFin'))
    if (ctx.hoy && termina > ctx.hoy) h.push(advertencia('BR-LAN-019', `El lance tiene fecha futura (${fechaTexto(termina)})`, l.fecha > ctx.hoy ? 'fecha' : 'fechaFin'))
  }

  if (l.estadoTiempoCodigo != null && (l.estadoTiempoCodigo < 1 || l.estadoTiempoCodigo > 9))
    h.push(error('BR-LAN-016', `El estado del tiempo cargado es ${l.estadoTiempoCodigo}; debe ser de 1 a 9`, 'estadoTiempoCodigo'))
  if (l.estadoMarCodigo != null && (l.estadoMarCodigo < 0 || l.estadoMarCodigo > 12))
    h.push(error('BR-LAN-016', `El estado del mar cargado es ${l.estadoMarCodigo}; debe ser de 0 a 12 (Beaufort)`, 'estadoMarCodigo'))
  return h
}
