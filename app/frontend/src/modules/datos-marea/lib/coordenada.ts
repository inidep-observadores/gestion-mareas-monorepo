const VACIA = '_';

export const lugares = (decimales: boolean) => (decimales ? [0, 1, 4, 5, 7, 8] : [0, 1, 4, 5]);

export function cifrasDesde(texto: string, decimales: boolean): string[] {
  const cifras = (texto || '').replace('.', '').split('');
  return lugares(decimales).map((_, i) => cifras[i] ?? VACIA);
}

export function textoDesde(cifras: readonly string[]): string {
  if (cifras.every((c) => c === VACIA)) return '';
  const grados = cifras.slice(0, 4).join('');
  return cifras.length > 4 ? `${grados}.${cifras.slice(4).join('')}` : grados;
}

export function mostrar(cifras: readonly string[]): string {
  const [g1, g2, m1, m2, d1, d2] = cifras;
  return cifras.length > 4 ? `${g1}${g2}º ${m1}${m2}.${d1}${d2}'` : `${g1}${g2}º ${m1}${m2}'`;
}

export function rechazo(cifras: readonly string[], lugar: number, cifra: string): string | null {
  if (lugar === 1 && cifras[0] === '9' && cifra !== '0') return 'Los grados llegan hasta 90';
  if (lugar === 2 && cifra > '5') return 'Los minutos van de 00 a 59';
  return null;
}

export function escribir(cifras: readonly string[], lugar: number, cifra: string): string[] {
  const nuevas = [...cifras];
  nuevas[lugar] = cifra;
  if (lugar === 0 && cifra === '9' && nuevas[1] !== '0') nuevas[1] = VACIA;
  return nuevas;
}

export function completar(texto: string, decimales: boolean): string {
  if (!texto) return '';
  const cifras = cifrasDesde(texto, decimales);
  if (cifras.slice(0, 4).includes(VACIA)) return texto;
  return textoDesde(cifras.map((c) => (c === VACIA ? '0' : c)));
}

export const incompleta = (texto: string) => texto.includes(VACIA);

/** Convierte entero en diezmilésimas (ej. 423050 -> '4230.50') */
export function diezMilesimasATexto(dm: number | null | undefined): string {
  if (dm === null || dm === undefined || Number.isNaN(dm)) return '';
  const abs = Math.abs(Math.round(dm));
  const ent = Math.floor(abs / 100);
  const dec = abs % 100;
  return `${String(ent).padStart(4, '0')}.${String(dec).padStart(2, '0')}`;
}

/** Convierte texto 'GGmm.mm' a entero en diezmilésimas (ej. '4230.50' -> 423050) */
export function textoADiezMilesimas(texto: string): number | null {
  if (!texto || incompleta(texto)) return null;
  const n = Number(texto.replace('.', ''));
  return Number.isFinite(n) ? n : null;
}
