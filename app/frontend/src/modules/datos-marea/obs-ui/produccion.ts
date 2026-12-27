// Lo que comparten los formularios de producción, con los datos del lote con la forma que usan los de OBS 2027.
import { categoriasDeCombinacion, CODIGO_LANGOSTINO, esProduccionEnBolsas, fechaDeCaptura, finDePotera } from '../domain';
import { fmtFechaUI } from '../types/correccion.types';

export interface Combinacion {
  id: string;
  especieId: string;
  productoId: string;
  especie: string;
  codigoEspecie: string | null;
  producto: string;
  factorConversionX100: number | null;
  factorBuqueX100: number | null;
  enDesuso: boolean;
  comentarios: string | null;
  porCajas: boolean;
  porBolsas: boolean;
  categorias: string[] | null;
  categoriasFijas: boolean;
  categoriasPropias: string[];
  registros: number;
  muestras: number;
}

export const dia = (f: unknown): string => (f ? String(f).slice(0, 10) : '');

export const leerCategorias = (texto: string | null | undefined): string[] => {
  try {
    return texto ? (JSON.parse(texto) as string[]) : [];
  } catch {
    return [];
  }
};

export function combinacionesDe(lote: any, catalogos: any): Combinacion[] {
  return (lote.productos ?? [])
    .map((mp: any) => {
      const especie = (catalogos.especies ?? []).find((e: any) => e.id === mp.especieId);
      const producto = (catalogos.productos ?? []).find((p: any) => p.id === mp.productoId)?.codigo ?? '';
      const codigoEspecie = especie?.codigoInidep ?? null;
      const propias = leerCategorias(mp.categorias);
      const { lista, fijas } = categoriasDeCombinacion(codigoEspecie, producto, propias);
      return {
        ...mp,
        especie: especie?.nombreVulgar ?? 'Sin especie',
        codigoEspecie,
        producto,
        porCajas: codigoEspecie === CODIGO_LANGOSTINO,
        porBolsas: esProduccionEnBolsas(codigoEspecie, producto),
        categorias: lista,
        categoriasFijas: fijas,
        categoriasPropias: propias,
        registros: (lote.producciones ?? []).filter((p: any) => p.mareaProductoId === mp.id).length,
        muestras: (lote.muestras ?? []).filter((m: any) => m.mareaProductoId === mp.id).length,
      };
    })
    .sort((a: Combinacion, b: Combinacion) => a.especie.localeCompare(b.especie, 'es') || a.producto.localeCompare(b.producto) || Number(a.enDesuso) - Number(b.enDesuso));
}

/** Los registros del lote con las fechas como «aaaa-mm-dd». */
export const registrosDe = (lote: any): any[] => (lote.producciones ?? []).map((p: any) => ({ ...p, fecha: dia(p.fecha) }));

export function lancesDe(lote: any): any[] {
  return (lote.lances ?? []).map((l: any) => {
    const p = (lote.lancesPalangre ?? []).find((x: any) => x.lanceId === l.id || x.id === l.id);
    const lance = { ...l, fecha: dia(l.fecha), fechaFin: dia(l.fechaFin) || null, palangre: p ? { ...p, fechaVirado: dia(p.fechaVirado) || null } : null };
    // Calamar: el fin no se guarda, sale del inicio y del tiempo de pesca
    const potera = (lote.lancesPotera ?? []).find((x: any) => x.lanceId === l.id);
    return potera ? { ...lance, ...finDePotera(lance, potera.minutosPesca), potera } : lance;
  });
}

export const mismoProducto = (a: Combinacion, b: Combinacion) => a.especieId === b.especieId && a.productoId === b.productoId;

/**
 * Las combinaciones de la grilla de un día: de cada producto, las que tienen registros ese día y, si no hay ninguno,
 * la del factor en uso (BR-PRO-017).
 */
export function combinacionesDelDia(combinaciones: Combinacion[], delDia: any[]): Combinacion[] {
  const conRegistros = new Set(delDia.map((r) => r.mareaProductoId));
  return combinaciones.filter((c) => conRegistros.has(c.id) || (!c.enDesuso && !combinaciones.some((x) => mismoProducto(x, c) && conRegistros.has(x.id))));
}

const hora = (h: number | null | undefined) => (h === null || h === undefined ? '' : `${String(Math.floor(h / 100)).padStart(2, '0')}:${String(h % 100).padStart(2, '0')}`);

/** Producción sin lance: la del día (BR-PRO-010). Con el número de lance tecleado se elige ese lance. */
export function opcionesLance(lances: any[]) {
  return [
    { valor: null as string | null, texto: 'Sin lance (del día)', clave: '0' },
    ...lances.map((l) => {
      // En palangre lo que importa para la producción es el día del virado (BR-PRO-006)
      const corto = `Lance ${l.nroLance} · ${l.palangre ? 'virado ' : ''}${fmtFechaUI(fechaDeCaptura(l))}`;
      return {
        valor: l.id as string | null,
        texto: l.palangre ? corto : `${corto} · ${hora(l.horaIni)}${l.horaFin != null ? `–${hora(l.horaFin)}` : ''}`,
        corto,
        clave: String(l.nroLance),
      };
    }),
  ];
}

/** El día que sigue a una fecha «aaaa-mm-dd»: con ese arranca la carga por día. */
export function diaSiguienteA(fecha: string): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export const hoy = () => new Date().toLocaleDateString('en-CA');
