// Las especies como opciones de `CampoCatalogo`: se ven como «Nombre vulgar (Nombre científico)», y
// se encuentran también por el código INIDEP, aunque no se muestre.
import type { Opcion } from './CampoCatalogo.vue';

export interface Especie {
  id: string;
  nombreVulgar: string;
  nombreCientifico?: string | null;
  codigoInidep?: string | number | null;
}

export function opcionesEspecies(especies: Especie[]): Opcion[] {
  return especies.map((s) => ({
    id: s.id,
    texto: s.nombreVulgar,
    detalle: s.nombreCientifico ?? undefined,
    claves: s.codigoInidep == null ? undefined : String(s.codigoInidep),
  }));
}
