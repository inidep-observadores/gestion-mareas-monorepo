// Preguntas y avisos de los formularios, con respuesta por teclado.
import { shallowRef } from 'vue';
import { sonarError } from './sonido';

export interface Dialogo {
  titulo: string;
  mensaje: string;
  /** Sin texto de cancelar es un aviso. */
  aceptar: string;
  cancelar: string | null;
  porDefecto: 'aceptar' | 'cancelar';
  resolver: (acepto: boolean) => void;
}

export const dialogo = shallowRef<Dialogo | null>(null);

function abrir(opciones: Omit<Dialogo, 'resolver'>): Promise<boolean> {
  const anterior = document.activeElement as HTMLElement | null;
  return new Promise((resolve) => {
    dialogo.value = {
      ...opciones,
      resolver: (acepto) => {
        dialogo.value = null;
        setTimeout(() => anterior?.focus());
        resolve(acepto);
      },
    };
  });
}

export const avisar = (mensaje: string, titulo = 'Atención') =>
  abrir({ titulo, mensaje, aceptar: 'Aceptar', cancelar: null, porDefecto: 'aceptar' }).then(() => undefined);

export const confirmar = (
  mensaje: string,
  { titulo = 'Confirmar', porDefecto = 'aceptar' as Dialogo['porDefecto'], aceptar = 'Sí', cancelar = 'No' } = {},
) => abrir({ titulo, mensaje, aceptar, cancelar, porDefecto });

/** Ejecuta una operación y muestra su error. Devuelve undefined si falló. */
export async function intentar<T>(operacion: () => Promise<T>): Promise<T | undefined> {
  try {
    return await operacion();
  } catch (error) {
    sonarError();
    await avisar(error instanceof Error ? error.message : String((error as any)?.message ?? error), 'No se pudo completar');
    return undefined;
  }
}
