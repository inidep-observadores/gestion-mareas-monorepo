/**
 * El campo dentro de la ventana de formulario que está arriba. Las ventanas se dibujan en <body>, fuera del
 * componente que las abre, así que no se pueden buscar desde su raíz.
 */
export function campoDeLaVentana(campo: string): HTMLInputElement | null {
  const ventana = [...document.querySelectorAll('form[role=dialog]')].at(-1);
  return ventana?.querySelector<HTMLInputElement>(`[data-campo="${campo}"]`) ?? null;
}

/** Lleva el cursor a un campo del formulario abierto (desde un hallazgo de la validación). */
export function irAlCampo(campo: string) {
  setTimeout(() => {
    const destino = campoDeLaVentana(campo);
    destino?.scrollIntoView({ block: 'center' });
    destino?.focus();
  });
}
