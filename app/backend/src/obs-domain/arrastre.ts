// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
import { posicionFinal, posicionInicial, duracionMinutos, velocidadNudos, VELOCIDAD_MAXIMA_NUDOS, type DatosLance } from './lance'
import { distanciaMillas, rumbo } from './posicion'
import { advertencia, error, type Hallazgo, num } from './validacion'

type N = number | null | undefined

export interface DatosArrastre {
  velocidadX10?: N
  distanciaAlasX10?: N
}

/** BR-ARR-003: ruta GPS (la escribe el observador), velocidad × tiempo, o distancia entre posiciones. */
export type MetodoDistancia = 'gps' | 'velocidad' | 'posiciones'

const METROS_POR_MILLA = 1852

/** Distancia de arrastre en millas náuticas (2 decimales); null si faltan datos. */
export function distanciaArrastre(
  metodo: MetodoDistancia,
  lance: DatosLance,
  arrastre: DatosArrastre,
  millasGps?: number | null
): number | null {
  if (metodo === 'gps') return millasGps ?? null
  if (metodo === 'velocidad') {
    const minutos = duracionMinutos(lance)
    if (arrastre.velocidadX10 == null || minutos == null || minutos <= 0) return null
    return Math.round(((arrastre.velocidadX10 / 10) * minutos) / 60 * 100) / 100
  }
  const ini = posicionInicial(lance)
  const fin = posicionFinal(lance)
  return ini && fin ? distanciaMillas(ini, fin) : null
}

/** BR-ARR-004: área barrida (m²) = distancia de arrastre × distancia entre alas. */
export function areaBarridaM2(millas: number | null, distanciaAlasX10: N): number | null {
  if (millas == null || distanciaAlasX10 == null) return null
  return Math.round(millas * METROS_POR_MILLA * (distanciaAlasX10 / 10))
}

const PROFUNDIDAD_MAXIMA_ARRASTRE = 2000

/** BR-ARR-007: velocidad de arrastre habitual, en nudos. */
export const RANGO_VELOCIDAD_ARRASTRE = [3, 6] as const
/** BR-ARR-008: diferencia admitida entre la velocidad informada y la que sale de las posiciones. */
export const DIFERENCIA_VELOCIDADES = 0.2
/** BR-ARR-009: diferencia admitida entre el rumbo informado y el que sale de las posiciones, en grados. */
export const DIFERENCIA_RUMBO = 30
/** Con menos distancia entre posiciones, el rumbo calculado no es confiable. */
const DISTANCIA_MINIMA_RUMBO_MN = 0.5

/** Datos del aparejo que usan las validaciones del arrastre. */
export interface AparejoArrastre {
  velocidadX10?: N
  cableFiladoM?: N
  profundidadArteX10?: N
}

const kn = (v: number) => v.toFixed(1).replace('.', ',')
const m = (x10: number) => kn(x10 / 10).replace(/,0$/, '')

/** Diferencia entre dos rumbos, de 0 a 180 grados. */
export function diferenciaRumbo(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** BR-ARR-001, 002 y 007 a 011. Cada regla se revisa solo si están los datos que compara. */
export function validarArrastre(l: DatosLance, a: AparejoArrastre = {}): Hallazgo[] {
  const h: Hallazgo[] = []
  for (const [campo, valor, cual] of [
    ['profundidadIniX10', l.profundidadIniX10, 'inicial'],
    ['profundidadFinX10', l.profundidadFinX10, 'final']
  ] as const) {
    if (valor != null && (valor < 0 || valor > PROFUNDIDAD_MAXIMA_ARRASTRE * 10))
      h.push(error('BR-ARR-001', `La profundidad ${cual} cargada es ${num(valor / 10)} m; debe estar entre 0 y ${PROFUNDIDAD_MAXIMA_ARRASTRE} m`, campo))
  }
  const { profundidadIniX10: ini, profundidadFinX10: fin } = l
  if (ini != null && fin != null && ini > 0) {
    const dif = Math.abs(fin - ini)
    if (dif >= 500 && dif > ini * 0.6)
      h.push(advertencia('BR-ARR-002', `La profundidad cambia ${m(dif)} m entre el inicio y el fin`, 'profundidadFinX10'))
  }

  // Velocidades: la informada y la que sale de las posiciones y el tiempo
  const [vMin, vMax] = RANGO_VELOCIDAD_ARRASTRE
  const fuera = (v: number) => v < vMin || v > vMax
  const informada = a.velocidadX10 == null ? null : a.velocidadX10 / 10
  if (informada !== null && fuera(informada))
    h.push(advertencia('BR-ARR-007', `La velocidad de arrastre (${kn(informada)} kn) está fuera de ${vMin}–${vMax} kn`, 'velocidadX10'))
  const pIni = posicionInicial(l)
  const pFin = posicionFinal(l)
  const minutos = duracionMinutos(l)
  const porPosiciones = pIni && pFin && minutos && minutos > 0 ? velocidadNudos(pIni, pFin, minutos) : null
  // Más de 15 nudos ya lo señala BR-LAN-010
  if (porPosiciones !== null && fuera(porPosiciones) && porPosiciones <= VELOCIDAD_MAXIMA_NUDOS)
    h.push(advertencia('BR-ARR-007', `La velocidad entre posiciones (${kn(porPosiciones)} kn) está fuera de ${vMin}–${vMax} kn`, 'posicionFinal'))
  if (informada && porPosiciones !== null && Math.abs(porPosiciones - informada) / informada > DIFERENCIA_VELOCIDADES)
    h.push(advertencia('BR-ARR-008',
      `La velocidad informada (${kn(informada)} kn) y la de las posiciones (${kn(porPosiciones)} kn) difieren más del ${DIFERENCIA_VELOCIDADES * 100} %`,
      'velocidadX10'))

  // Rumbo informado contra el que sale de las posiciones
  if (l.rumboGrados != null && pIni && pFin && distanciaMillas(pIni, pFin) >= DISTANCIA_MINIMA_RUMBO_MN) {
    const calculado = rumbo(pIni, pFin)
    if (diferenciaRumbo(l.rumboGrados, calculado) > DIFERENCIA_RUMBO)
      h.push(advertencia('BR-ARR-009', `El rumbo informado (${l.rumboGrados}°) difiere del de las posiciones (${calculado}°)`, 'rumboGrados'))
  }

  // El arte no puede estar más hondo que el fondo, ni con menos cable que la profundidad
  const fondo = ini != null || fin != null ? Math.max(ini ?? 0, fin ?? 0) : null
  if (a.profundidadArteX10 != null && fondo !== null && a.profundidadArteX10 > fondo)
    h.push(advertencia('BR-ARR-010', `La profundidad del arte (${m(a.profundidadArteX10)} m) supera la del fondo (${m(fondo)} m)`, 'profundidadArteX10'))
  const masHonda = fondo ?? a.profundidadArteX10
  if (a.cableFiladoM != null && masHonda != null && a.cableFiladoM * 10 < masHonda)
    h.push(advertencia('BR-ARR-011', `El cable filado (${a.cableFiladoM} m) es menor que la profundidad (${m(masHonda)} m)`, 'cableFiladoM'))
  return h
}
