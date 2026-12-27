/** Del detalle del lote a las formas de OBS 2027 que usan los formularios de muestra y submuestra. */
import { categoriasDeCombinacion } from '../domain';
import { fmtFecha } from '../types/correccion.types';
import { catalogos } from './catalogos';
import type { Combinacion, EjemplarEntrada, LanceEnLista } from './tipos';

/** En palangre la captura cuenta para el día del virado: la fecha, como las demás. */
const conVirado = (p: any) => (p ? { ...p, fechaVirado: fmtFecha(p.fechaVirado) || null } : p);

export function lancesDe(lote: any): LanceEnLista[] {
  return (lote.lances ?? [])
    .map((l: any) => ({
      ...l,
      fecha: fmtFecha(l.fecha),
      fechaFin: fmtFecha(l.fechaFin) || null,
      palangre: conVirado((lote.lancesPalangre ?? []).find((p: any) => p.lanceId === l.id)),
      capturas: (lote.capturas ?? []).filter((c: any) => c.lanceId === l.id),
    }))
    .sort((a: any, b: any) => a.nroLance - b.nroLance);
}

export function ejemplaresDeMuestra(lote: any, muestraId: string): EjemplarEntrada[] {
  const contenidos: any[] = lote.contenidosGastricos ?? [];
  return (lote.submuestras ?? [])
    .filter((s: any) => s.muestraId === muestraId)
    .sort((a: any, b: any) => a.nroEjemplar - b.nroEjemplar)
    .map((s: any) => ({ ...s, contenido: contenidos.filter((c) => c.ejemplarId === s.id) }));
}

export function combinacionesDe(lote: any, productos: any[]): Combinacion[] {
  return (lote.productos ?? []).map((p: any) => {
    const producto = productos.find((x: any) => x.id === p.productoId);
    let propias: string[] = [];
    try {
      const leidas = JSON.parse(p.categorias ?? '[]');
      if (Array.isArray(leidas)) propias = leidas;
    } catch {
      // Sin categorías legibles: las de fábrica, si las hay
    }
    const especie = catalogos.value.especies.find((e) => e.id === p.especieId);
    return {
      id: p.id,
      especieId: p.especieId,
      producto: producto?.descripcion ?? producto?.codigo ?? 'Producto',
      categorias: [...(categoriasDeCombinacion(especie?.codigoInidep, producto?.codigo ?? '', propias).lista ?? [])],
      enDesuso: !!p.enDesuso,
    };
  });
}

/** Los datos de un ejemplar como los guarda SIGMA: en orden y con su contenido. */
export const paraGuardar = (ejemplares: EjemplarEntrada[]) =>
  ejemplares.map((e, i) => ({
    id: e.id,
    nroEjemplar: i + 1,
    largoTotalMm: e.largoTotalMm,
    largoEstandarMm: e.largoEstandarMm,
    pesoTotalGX10: e.pesoTotalGX10,
    pesoGonadaGX10: e.pesoGonadaGX10,
    pesoHigadoGX10: e.pesoHigadoGX10,
    pesoEvisceradoGX10: e.pesoEvisceradoGX10,
    sexo: e.sexo,
    estadio: e.estadio,
    replecionGastrica: e.replecionGastrica,
    nidamentalMm: e.nidamentalMm,
    hectocotiloTotalMm: e.hectocotiloTotalMm,
    hectocotiloSinVentosasMm: e.hectocotiloSinVentosasMm,
    comentarios: e.comentarios,
    contenidoGastrico: e.contenido.map((c) => ({ id: c.id, grupoCodigo: c.grupoCodigo, porcentajeX10: c.porcentajeX10, piezas: c.piezas })),
  }));
