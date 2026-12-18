import httpClient from '@/config/http/http.client';
import type {
  ContactosDetalleResponse,
  ContactosMetadataResponse,
  ContactosViewType,
  SearchContactosParams,
  SearchContactosResponse,
} from '../interfaces/contactos.interface';

const contactosService = {
  getMetadata: async (): Promise<ContactosMetadataResponse> => {
    const { data } = await httpClient.get<ContactosMetadataResponse>('/contactos/metadata');
    return data;
  },

  search: async (params: SearchContactosParams): Promise<SearchContactosResponse> => {
    const cleanParams: Record<string, string | number | boolean> = {
      view: params.view,
      page: params.page ?? 1,
      limit: params.limit ?? 60,
    };

    if (params.q?.trim()) cleanParams.q = params.q.trim();
    if (params.tipo) cleanParams.tipo = params.tipo;
    if (params.confianza) cleanParams.confianza = params.confianza;
    if (params.tipoDominio) cleanParams.tipoDominio = params.tipoDominio;
    if (params.localidad) cleanParams.localidad = params.localidad;
    if (params.fuente) cleanParams.fuente = params.fuente;
    if (params.anio) cleanParams.anio = params.anio;
    if (params.soloExt) cleanParams.soloExt = true;
    if (params.conTel) cleanParams.conTel = true;
    if (params.conCorreos) cleanParams.conCorreos = true;
    if (params.noCoincide) cleanParams.noCoincide = true;
    if (params.sort) cleanParams.sort = params.sort;

    const { data } = await httpClient.get<SearchContactosResponse>('/contactos/search', {
      params: cleanParams,
    });
    return data;
  },

  getDetalle: async (
    view: ContactosViewType,
    id: string,
  ): Promise<ContactosDetalleResponse> => {
    const { data } = await httpClient.get<ContactosDetalleResponse>(
      `/contactos/detalle/${encodeURIComponent(view)}/${encodeURIComponent(id)}`,
    );
    return data;
  },
};

export default contactosService;
