/** Catálogos a mano de las conversiones de muestras, como el estado global de OBS 2027. Los carga cada formulario al abrirse. */
import { shallowRef } from 'vue';

export const catalogos = shallowRef<{ especies: any[]; largoPeso: any[]; gruposContenido: any[] }>({ especies: [], largoPeso: [], gruposContenido: [] });

export function usarCatalogos(c: any) {
  catalogos.value = {
    especies: (c.especies ?? []).map((e: any) => ({ ...e, codigoInidep: e.codigoInidep == null ? e.codigoInidep : String(e.codigoInidep).trim() })),
    largoPeso: c.relacionesLargoPeso ?? [],
    gruposContenido: c.gruposContenido ?? [],
  };
}
