// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
/** Coordenada en grados y centésimas de minuto. Hemisferios fijos S y O (BR-POS-001). */
export interface Coordenada {
  grados: number
  minutosX100: number
}

export interface Posicion {
  latitud: Coordenada
  longitud: Coordenada
}

const RADIO_MILLAS = 3443.918466522678
const RAD = Math.PI / 180
const VELOCIDAD_IMPOSIBLE = 15

export const gradosDecimales = ({ grados, minutosX100 }: Coordenada): number => grados + minutosX100 / 6000

/** Haversine en millas náuticas, truncada a 2 decimales como el legacy. */
export function distanciaMillas(desde: Posicion, hasta: Posicion): number {
  const lat1 = gradosDecimales(desde.latitud) * RAD
  const lat2 = gradosDecimales(hasta.latitud) * RAD
  const dLat = lat2 - lat1
  const dLon = (gradosDecimales(hasta.longitud) - gradosDecimales(desde.longitud)) * RAD
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  const distancia = RADIO_MILLAS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.trunc(distancia * 100) / 100
}

/** Rumbo inicial en grados enteros 1..360, con latitud sur y longitud oeste. */
export function rumbo(desde: Posicion, hasta: Posicion): number {
  const lat1 = -gradosDecimales(desde.latitud) * RAD
  const lat2 = -gradosDecimales(hasta.latitud) * RAD
  const dLon = -(gradosDecimales(hasta.longitud) - gradosDecimales(desde.longitud)) * RAD
  const limitar = (x: number) => Math.min(1, Math.max(-1, x))
  const d = Math.acos(limitar(Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(dLon)))
  if (d === 0) return 360
  const x = limitar((Math.sin(lat2) - Math.sin(lat1) * Math.cos(d)) / Math.sin(d) / Math.cos(lat1))
  let angulo = Math.acos(x)
  if (Math.sin(dLon) < 0) angulo = 2 * Math.PI - angulo
  const grados = Math.round(angulo / RAD)
  return grados === 0 ? 360 : grados
}

export interface CorreccionGrado {
  eje: 'latitud' | 'longitud'
  /** Coordenada ya conocida: inicio del lance, o fin del lance anterior. */
  referencia: Coordenada
  /** Coordenada recién cargada, con el grado que figura hoy en el campo. */
  nueva: Coordenada
  /** Minutos disponibles para navegar entre ambas. */
  minutos: number
  /** Latitud de la zona, necesaria para medir una diferencia de longitud (Q1). */
  latitudZona: Coordenada
}

/**
 * BR-POS-002 (VieiraOBS, BR-LAN-023/024 corregidas): si la velocidad aparente supera 15 nudos, el grado pasa a
 * ser el de referencia −1, +1 o igual, según de qué lado del grado estén los minutos.
 */
export function corregirGrado({ eje, referencia, nueva, minutos, latitudZona }: CorreccionGrado): number {
  if (minutos <= 0) return nueva.grados
  const posicion = (c: Coordenada): Posicion =>
    eje === 'latitud'
      ? { latitud: c, longitud: { grados: 0, minutosX100: 0 } }
      : { latitud: latitudZona, longitud: c }
  const velocidad = (distanciaMillas(posicion(referencia), posicion(nueva)) * 60) / minutos
  if (velocidad <= VELOCIDAD_IMPOSIBLE) return nueva.grados

  const a = referencia.minutosX100
  const b = nueva.minutosX100
  if (a < 1000 && b > 5000) return referencia.grados - 1
  if (a > 5000 && b < 1000) return referencia.grados + 1
  return referencia.grados
}
