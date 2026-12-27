// Lo que comparten las pantallas de calamar: las clasificaciones de blocks de la marea y lo de cada lance.
import { CODIGO_ILLEX, PRODUCTOS_BLOCK } from '../domain';
import { combinacionesDe, leerCategorias } from './produccion';

export interface ClasificacionBlock {
  id: string;
  mareaProductoId: string;
  producto: string;
  categoria: string;
  pesoBlockG: number;
}

export const illexDe = (catalogos: any): string | undefined => (catalogos.especies ?? []).find((e: any) => e.codigoInidep === CODIGO_ILLEX)?.id;

/** Las clasificaciones de blocks de la marea, por producto y en el orden en que se cargaron. */
export function clasificacionesDe(lote: any, catalogos: any): ClasificacionBlock[] {
  const orden = (c: string) => (PRODUCTOS_BLOCK as readonly string[]).indexOf(c);
  return combinacionesDe(lote, catalogos)
    .filter((c) => c.codigoEspecie === CODIGO_ILLEX && orden(c.producto) >= 0)
    .sort((a, b) => orden(a.producto) - orden(b.producto))
    .flatMap((mp: any) => {
      const nombres = leerCategorias((lote.productos ?? []).find((p: any) => p.id === mp.id)?.categorias);
      return (lote.categoriasBlock ?? [])
        .filter((c: any) => c.mareaProductoId === mp.id)
        .sort((a: any, b: any) => nombres.indexOf(a.categoria) - nombres.indexOf(b.categoria))
        .map((c: any) => ({ id: c.id, mareaProductoId: mp.id, producto: mp.producto, categoria: c.categoria, pesoBlockG: c.pesoBlockG }));
    });
}

/** Los blocks cargados en un lance; `pesoBlockG` solo si ese día pesó distinto que su clasificación. */
export function blocksDeLance(lote: any, clasificaciones: ClasificacionBlock[], lanceId: string) {
  return (lote.producciones ?? []).flatMap((r: any) => {
    if (r.lanceId !== lanceId || !r.cajas || !r.categoria) return [];
    const previsto = clasificaciones.find((c) => c.mareaProductoId === r.mareaProductoId && c.categoria === r.categoria)?.pesoBlockG;
    const peso = Math.round((r.pesoG ?? 0) / r.cajas);
    return [{ mareaProductoId: r.mareaProductoId as string, categoria: r.categoria as string, cajas: r.cajas as number, pesoBlockG: peso === previsto ? null : peso }];
  });
}
