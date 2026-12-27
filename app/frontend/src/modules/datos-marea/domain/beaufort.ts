// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
/**
 * Escala de Beaufort (fuerza 0–12, tabla de la OMM). Funciones puras.
 * Las velocidades son nudos enteros (el límite inferior de cada fuerza); las alturas de ola son las «probables» y las
 * «máximas» de la tabla clásica, en metros, para mar abierto.
 */
export interface NivelBeaufort {
  fuerza: number
  /** Velocidad mínima del viento (nudos) para esta fuerza. */
  minNudos: number
  /** Velocidad máxima (nudos); `null` en la fuerza 12 (64 nudos o más). */
  maxNudos: number | null
  /** Altura de ola probable (m). */
  olaM: number
  /** Altura máxima de ola (m); `null` en la fuerza 12 (la tabla dice «14 o más»). */
  olaMaxM: number | null
  nombre: string
  /** Aspecto del mar. */
  mar: string
}

export const ESCALA_BEAUFORT: readonly NivelBeaufort[] = [
  { fuerza: 0, minNudos: 0, maxNudos: 0, olaM: 0, olaMaxM: 0, nombre: 'Calma', mar: 'Mar como un espejo.' },
  { fuerza: 1, minNudos: 1, maxNudos: 3, olaM: 0.1, olaMaxM: 0.1, nombre: 'Ventolina', mar: 'Pequeñas rizaduras con aspecto de escamas, sin espuma en las crestas.' },
  { fuerza: 2, minNudos: 4, maxNudos: 6, olaM: 0.2, olaMaxM: 0.3, nombre: 'Brisa muy débil', mar: 'Olitas cortas pero más marcadas; las crestas son lisas y no rompen.' },
  { fuerza: 3, minNudos: 7, maxNudos: 10, olaM: 0.6, olaMaxM: 1, nombre: 'Brisa débil', mar: 'Olas pequeñas: las crestas empiezan a romper y aparece espuma vítrea, con algunos corderitos dispersos.' },
  { fuerza: 4, minNudos: 11, maxNudos: 16, olaM: 1, olaMaxM: 1.5, nombre: 'Brisa moderada', mar: 'Olas pequeñas que se alargan; corderitos bastante frecuentes.' },
  { fuerza: 5, minNudos: 17, maxNudos: 21, olaM: 2, olaMaxM: 2.5, nombre: 'Brisa fresca', mar: 'Olas moderadas y más largas; muchos corderitos y posibles rociones.' },
  { fuerza: 6, minNudos: 22, maxNudos: 27, olaM: 3, olaMaxM: 4, nombre: 'Brisa fuerte', mar: 'Comienzan a formarse olas grandes; las crestas de espuma blanca se extienden por todas partes, con rociones.' },
  { fuerza: 7, minNudos: 28, maxNudos: 33, olaM: 4, olaMaxM: 5.5, nombre: 'Viento fuerte', mar: 'El mar se amontona y la espuma de las olas rotas empieza a alinearse en franjas con el viento.' },
  { fuerza: 8, minNudos: 34, maxNudos: 40, olaM: 5.5, olaMaxM: 7.5, nombre: 'Temporal', mar: 'Olas altas y más largas; las crestas se deshacen en agua pulverizada y la espuma se dispone en franjas bien marcadas.' },
  { fuerza: 9, minNudos: 41, maxNudos: 47, olaM: 7, olaMaxM: 10, nombre: 'Temporal fuerte', mar: 'Olas altas; franjas densas de espuma en la dirección del viento. Las crestas rompen y ruedan; los rociones reducen la visibilidad.' },
  { fuerza: 10, minNudos: 48, maxNudos: 55, olaM: 9, olaMaxM: 12.5, nombre: 'Temporal duro', mar: 'Olas muy altas con crestas largas y colgantes. La espuma, en grandes manchas, forma franjas densas y el mar se ve blanco. La rompiente es pesada y violenta; visibilidad reducida.' },
  { fuerza: 11, minNudos: 56, maxNudos: 63, olaM: 11.5, olaMaxM: 16, nombre: 'Temporal muy duro', mar: 'Olas excepcionalmente altas: los barcos chicos y medianos pueden perderse de vista tras ellas. El mar queda cubierto de largas manchas de espuma y las crestas se deshacen en espuma por todas partes.' },
  { fuerza: 12, minNudos: 64, maxNudos: null, olaM: 14, olaMaxM: null, nombre: 'Huracán', mar: 'El aire está lleno de espuma y rociones; el mar, completamente blanco por la espuma arrastrada. Visibilidad seriamente reducida.' }
]

/** Fuerza Beaufort (0–12) de una velocidad en nudos. Valores negativos o inválidos cuentan como calma. */
export function fuerzaBeaufort(nudos: number): number {
  if (!Number.isFinite(nudos)) return 0
  let fuerza = 0
  for (const n of ESCALA_BEAUFORT) if (nudos >= n.minNudos) fuerza = n.fuerza
  return fuerza
}

/** Rango del nivel en km/h (de las velocidades en nudos de la tabla); `max` es `null` en la fuerza 12. */
export function beaufortKmh(nivel: NivelBeaufort): { min: number; max: number | null } {
  return { min: Math.round(nivel.minNudos * 1.852), max: nivel.maxNudos == null ? null : Math.round(nivel.maxNudos * 1.852) }
}

/** Tono de color de una fuerza: verde hasta la 3, ámbar hasta la 5, naranja hasta la 7 y rojo desde la 8. */
export type TonoBeaufort = 'go' | 'caution' | 'orange' | 'stop'
export function tonoBeaufort(fuerza: number): TonoBeaufort {
  if (fuerza <= 3) return 'go'
  if (fuerza <= 5) return 'caution'
  if (fuerza <= 7) return 'orange'
  return 'stop'
}
