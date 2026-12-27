// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Instrumental del buque en la marea (BR-INS): equipos de ecodetección, comunicaciones y navegación,
// con su marca y modelo, como los pide la planilla «Instrumental del buque» del programa merluza.
import { advertencia, error, type Hallazgo } from './validacion'

export const GRUPOS_EQUIPO = ['ecodeteccion', 'comunicaciones', 'navegacion'] as const
export type GrupoEquipo = (typeof GRUPOS_EQUIPO)[number]
export const NOMBRE_GRUPO_EQUIPO: Record<GrupoEquipo, string> = {
  ecodeteccion: 'Ecodetección',
  comunicaciones: 'Comunicaciones',
  navegacion: 'Navegación'
}

/** Tipos de equipo, en el orden de la planilla. */
export const TIPOS_EQUIPO = [
  { codigo: 'ecosonda', nombre: 'Ecosonda', grupo: 'ecodeteccion' },
  { codigo: 'sonda_de_red', nombre: 'Sonda de red', grupo: 'ecodeteccion' },
  { codigo: 'sonar', nombre: 'Sonar', grupo: 'ecodeteccion' },
  { codigo: 'facsimil', nombre: 'Facsímil meteorológico', grupo: 'ecodeteccion' },
  { codigo: 'correntometro', nombre: 'Correntómetro', grupo: 'ecodeteccion' },
  { codigo: 'corredera_doppler', nombre: 'Corredera Doppler', grupo: 'ecodeteccion' },
  { codigo: 'inmarsat', nombre: 'Inmarsat', grupo: 'comunicaciones' },
  { codigo: 'vhf', nombre: 'Equipo VHF', grupo: 'comunicaciones' },
  { codigo: 'blu', nombre: 'Equipo BLU', grupo: 'comunicaciones' },
  { codigo: 'navtex', nombre: 'Receptor Navtex', grupo: 'comunicaciones' },
  { codigo: 'intercomunicador', nombre: 'Intercomunicador interno', grupo: 'comunicaciones' },
  { codigo: 'telefonia_satelital', nombre: 'Sistema satelital de comunicación', grupo: 'comunicaciones' },
  { codigo: 'radar', nombre: 'Radar', grupo: 'navegacion' },
  { codigo: 'gps', nombre: 'GPS', grupo: 'navegacion' },
  { codigo: 'piloto_automatico', nombre: 'Piloto automático', grupo: 'navegacion' },
  { codigo: 'girocompas', nombre: 'Girocompás', grupo: 'navegacion' },
  { codigo: 'plotter', nombre: 'Plotter', grupo: 'navegacion' },
  { codigo: 'ais', nombre: 'AIS', grupo: 'navegacion' },
  { codigo: 'barometro', nombre: 'Barómetro', grupo: 'navegacion' },
  { codigo: 'anemometro', nombre: 'Anemómetro', grupo: 'navegacion' },
  { codigo: 'termometro', nombre: 'Termómetro', grupo: 'navegacion' }
] as const satisfies readonly { codigo: string; nombre: string; grupo: GrupoEquipo }[]
export type TipoEquipo = (typeof TIPOS_EQUIPO)[number]['codigo']
export const CODIGOS_EQUIPO = TIPOS_EQUIPO.map((t) => t.codigo) as [TipoEquipo, ...TipoEquipo[]]

export const tipoDeEquipo = (codigo: string) => TIPOS_EQUIPO.find((t) => t.codigo === codigo)

export interface DatosEquipo {
  tipo: string
  marca?: string | null
  modelo?: string | null
  cantidad?: number | null
}

const clave = (e: DatosEquipo) => [e.tipo, e.marca ?? '', e.modelo ?? ''].map((t) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()).join('|')

/** BR-INS-001 a 003. `otros` son los demás equipos de la marea. */
export function validarEquipo(e: DatosEquipo, otros: DatosEquipo[] = []): Hallazgo[] {
  const h: Hallazgo[] = []
  if (!tipoDeEquipo(e.tipo)) h.push(error('BR-INS-001', 'Elija el tipo de equipo', 'tipo'))
  if (!e.marca?.trim() && !e.modelo?.trim()) h.push(error('BR-INS-002', 'Indique la marca o el modelo del equipo', 'marca'))
  if (e.cantidad != null && e.cantidad < 1) h.push(error('BR-INS-002', `La cantidad cargada es ${e.cantidad}; la mínima es 1`, 'cantidad'))
  if (otros.some((o) => clave(o) === clave(e))) h.push(advertencia('BR-INS-003', 'Ya hay un equipo igual cargado: use la cantidad en vez de repetirlo', 'tipo'))
  return h
}
