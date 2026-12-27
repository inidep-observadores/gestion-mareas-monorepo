// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Planilla de fin de marea del programa merluza y fauna acompañante (INIDEP): cómo se agrupan las especies
// en sus recuentos. Funciones puras; el armado de la planilla está en la app.
import { CODIGO_MERLUZA } from './parteDiario'

export type GrupoMerluza = 'merluza' | 'condrictios' | 'otras'

/** Condrictios (tiburones, rayas y quimeras): el catálogo INIDEP los codifica con el prefijo 71. */
export const esCondrictio = (codigoInidep: string): boolean => /^71\d{8}$/.test(codigoInidep)

/** Grupo de una especie en los recuentos de la planilla: merluza común, condrictios u otras. */
export function grupoMerluza(codigoInidep: string): GrupoMerluza {
  if (codigoInidep === CODIGO_MERLUZA) return 'merluza'
  return esCondrictio(codigoInidep) ? 'condrictios' : 'otras'
}
