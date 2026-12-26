export type ContactosViewType = 'contactos' | 'buques' | 'designaciones';

export interface SearchCounts {
  contactos: number;
  buques: number;
  designaciones: number;
}

export interface ContactoListItem {
  id: string;
  nombre: string;
  nombres: string;
  email: string;
  tipo: string;
  entidad: string;
  rol: string;
  confianza: string;
  tipoDominio: string;
  total: number;
  para: number;
  cc: number;
  ultimo: string;
  designaciones: number;
  buques: string;
  telefonos: string;
  coincidencias: string[];
}

export interface BuqueListItem {
  id: string;
  buque: string;
  matricula: string;
  fuente: string;
  empresa: string;
  agencia: string;
  tipo: string;
  localidad: string;
  menciones: number;
  desig: number;
  ultima: string;
  coincide: string;
  telefonos: string;
  coincidencias: string[];
}

export interface DesignacionListItem {
  id: string;
  fecha: string;
  buque: string;
  observador: string;
  para: string;
  cc: string;
  asunto: string;
  coincidencias: string[];
}

export type ContactosListItem =
  | ContactoListItem
  | BuqueListItem
  | DesignacionListItem;

export interface SearchContactosParams {
  view: ContactosViewType;
  q?: string;
  tipo?: string;
  confianza?: string;
  tipoDominio?: string;
  localidad?: string;
  fuente?: string;
  anio?: string;
  soloExt?: boolean;
  conTel?: boolean;
  conCorreos?: boolean;
  noCoincide?: boolean;
  sort?: string;
  page?: number;
  limit?: number;
}

export interface SearchContactosResponse {
  view: ContactosViewType;
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  counts: SearchCounts;
  items: ContactosListItem[];
}

export interface ContactosMetadataResponse {
  generado: string;
  fuente: string;
  counts: SearchCounts;
  filters: {
    tipos: string[];
    confianzas: string[];
    tiposDominio: string[];
    buqueTipos: string[];
    localidades: string[];
    fuentes: string[];
    anios: string[];
  };
  sorts: Record<ContactosViewType, string[]>;
}

export interface RelatedRef {
  id?: string;
  label: string;
  secondary?: string;
}

export interface ContactoDetalleResponse {
  id: string;
  email: string;
  nombre: string;
  nombres: string;
  tipo: string;
  entidad: string;
  rol: string;
  confianza: string;
  dominio: string;
  tipoDominio: string;
  saludo: string;
  total: number;
  para: number;
  cc: number;
  primero: string;
  ultimo: string;
  designaciones: number;
  buquesCorreos: string;
  obsInformados: string;
  telefonos: string;
  asuntos: string;
  coDestinatarios: string;
  alias: string;
  notas: string;
  validacion: string;
  empresasPadron: string;
  buquesPadron: string;
  origen: string;
  buques: string;
  buquesRefs: RelatedRef[];
  coDestinatariosRefs: RelatedRef[];
}

export interface BuqueDetalleResponse {
  id: string;
  buque: string;
  fuente: string;
  menciones: number;
  desig: number;
  primera: string;
  ultima: string;
  matricula: string;
  empresa: string;
  propietarios: string;
  tipo: string;
  localidad: string;
  diasMarea: number | string | null;
  orgsCorreos: string;
  coincide: string;
  agencia: string;
  emailsCorreos: string;
  emailsPadron: string;
  telefonos: string;
  observacion: string;
  observadores: string;
  contactos: string;
  contactosRefs: RelatedRef[];
}

export interface DesignacionDetalleResponse {
  id: string;
  fecha: string;
  buque: string;
  observador: string;
  para: string;
  cc: string;
  asunto: string;
  buqueRef?: RelatedRef;
  paraRefs: RelatedRef[];
  ccRefs: RelatedRef[];
}

export type ContactosDetalleResponse =
  | ContactoDetalleResponse
  | BuqueDetalleResponse
  | DesignacionDetalleResponse;
