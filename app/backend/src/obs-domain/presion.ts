// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
/** BR-LAN-012: la presión se guarda en hPa (= mbar) con un decimal; el observador puede leerla en mmHg. */
export type UnidadPresion = 'hPa' | 'mmHg'

export const MMHG_POR_HPA = 0.75006168

/** hPa ×10 → mmHg ×100 (dos decimales). */
export const hPaAmmHg = (hPaX10: number): number => Math.round((hPaX10 / 10) * MMHG_POR_HPA * 100)

/** mmHg ×100 → hPa ×10 (un decimal). */
export const mmHgAhPa = (mmHgX100: number): number => Math.round((mmHgX100 / 100 / MMHG_POR_HPA) * 10)

/** Valor que se muestra en la unidad elegida: hPa ×10 o mmHg ×100, según la unidad. */
export const presionEnUnidad = (hPaX10: number, unidad: UnidadPresion): number =>
  unidad === 'hPa' ? hPaX10 : hPaAmmHg(hPaX10)

/** Valor escrito en la unidad elegida → hPa ×10 para guardar. */
export const presionDesdeUnidad = (valor: number, unidad: UnidadPresion): number =>
  unidad === 'hPa' ? valor : mmHgAhPa(valor)
