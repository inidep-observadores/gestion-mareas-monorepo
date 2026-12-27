// Tiempo, mar (Beaufort) y presión del formulario de lance.
import { ESCALA_BEAUFORT, rangoBeaufort } from '../domain';
import { textoEntero, textoEscalado } from './lance';

/** «Brisa suave. Ondas grandes…» → «Brisa suave»: en el campo va lo primero; en la lista, todo. */
const corta = (descripcion: string) => descripcion.split(/[.,]/)[0]!.trim();

export const opcionesDeEstado = (lista: { codigo: number; descripcion: string }[]) => [
  { valor: '', texto: '—' },
  ...lista.map((e) => ({
    valor: String(e.codigo),
    texto: `${e.codigo} · ${corta(e.descripcion)}`,
    detalle: corta(e.descripcion) === e.descripcion.replace(/\.$/, '') ? undefined : e.descripcion,
  })),
];

export const OPCIONES_MAR = [
  { valor: '', texto: '—' },
  ...ESCALA_BEAUFORT.map((n) => ({
    valor: String(n.fuerza),
    texto: `${n.fuerza} · ${n.nombre}`,
    detalle: n.mar,
    nota: `viento ${rangoBeaufort(n.fuerza)}`,
  })),
];

/** Ambiente que se propone en un alta: el del lance anterior, si es del mismo día. */
export function ambienteDelAnterior(anterior: any, fecha: string) {
  const a = anterior && fecha && anterior.fecha === fecha ? anterior : null;
  return {
    estadoTiempoCodigo: textoEntero(a?.estadoTiempoCodigo),
    estadoMarCodigo: textoEntero(a?.estadoMarCodigo),
    temperaturaAireX10: textoEscalado(a?.temperaturaAireX10, 1),
    temperaturaSuperficieX10: textoEscalado(a?.temperaturaSuperficieX10, 1),
    temperaturaFondoX10: textoEscalado(a?.temperaturaFondoX10, 1),
    presion: textoEscalado(a?.presionX10, 1),
  };
}
export type Ambiente = ReturnType<typeof ambienteDelAnterior>;

/** Al cambiar la fecha de un alta, la propuesta la sigue en los campos que no se hayan escrito. */
export function seguirAmbiente(f: Ambiente, antes: Ambiente, ahora: Ambiente) {
  for (const k of Object.keys(ahora) as (keyof Ambiente)[]) if (!f[k] || f[k] === antes[k]) f[k] = ahora[k];
}
