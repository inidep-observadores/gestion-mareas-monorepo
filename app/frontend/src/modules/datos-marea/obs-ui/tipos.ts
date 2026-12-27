// Las formas que usan las conversiones traídas de OBS 2027
export interface FrecuenciaEntrada {
  tallaX10: number
  machos: number
  hembras: number
  indeterminados: number
  langostinoMachosMaduros: number
  langostinoHembrasMaduras: number
  langostinoHembrasImpregnadas: number
}
export interface FrecuenciaEstadioEntrada { tallaX10: number; sexo: 1 | 2; estadio: number; cantidad: number }
export interface ItemContenidoEntrada { id?: string; grupoCodigo: string; porcentajeX10: number | null; piezas: number | null }
export interface EjemplarEntrada {
  id?: string
  largoTotalMm: number | null
  largoEstandarMm: number | null
  pesoTotalGX10: number | null
  pesoGonadaGX10: number | null
  pesoHigadoGX10: number | null
  pesoEvisceradoGX10: number | null
  sexo: number | null
  estadio: number | null
  replecionGastrica: number | null
  comentarios: string | null
  contenido: ItemContenidoEntrada[]
  // Solo en el calamar; lo que un formulario no manda queda como estaba
  nidamentalMm?: number | null
  hectocotiloTotalMm?: number | null
  hectocotiloSinVentosasMm?: number | null
}
export interface Combinacion { id: string; especieId: string; producto: string; categorias: string[]; enDesuso: boolean }
export interface LanceEnLista {
  id: string
  nroLance: number
  fecha: string
  horaIni: number | null
  horaFin: number | null
  palangre?: any
  capturas: any[]
  capturaTotalG: number | null
}
export interface MuestraEntrada {
  lanceId: string
  especieId: string
  origen: 0 | 1 | 2
  pesoMuestraG: number | null
  pesoBrutoG: number | null
  mareaProductoId: string | null
  categoria: string | null
  pesoMachosG: number | null
  pesoHembrasG: number | null
  pesoDescartadoG: number | null
  ejemplaresDescartados: number | null
  unidadTalla: 'cm' | 'mm'
  modoMedicion: 0 | 1
  intervaloX10: number
  discriminaSexo: boolean
  hayIndeterminados: boolean
  conEstadio: boolean
  cargaPorEjemplares: boolean
  comentarios: string | null
  frecuencias: FrecuenciaEntrada[]
  estadios: FrecuenciaEstadioEntrada[]
  ejemplaresSubmuestra?: EjemplarEntrada[]
}
