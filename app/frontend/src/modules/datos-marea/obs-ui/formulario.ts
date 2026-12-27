// Comportamiento común de los formularios (BR-GEN-004, BR-GEN-008): foco inicial,
// guardar con el foco puesto donde hay un problema, alta continua y descarte con confirmación.
import { nextTick, reactive, ref } from 'vue'
import { avisar, confirmar, intentar } from './dialogos'
import { sonarError } from './sonido'
import { campoDeLaVentana } from './ir'

/** Un problema que impide guardar, en el campo donde está. */
export interface Invalido {
  campo: string
  mensaje: string
}

interface Opciones<F extends object> {
  /** Valores de un alta (con sus precargas) o del registro que se edita. */
  inicial: () => F
  esAlta: () => boolean
  /** Campo que recibe el cursor al abrir. */
  foco: (f: F) => string
  /** Devuelve los problemas que impiden guardar; si no hay, la operación de guardado. */
  preparar: (f: F) => { problemas: Invalido[]; guardar: () => Promise<unknown> }
  /** Pregunta previa; devuelve el campo al que volver si no se confirma. */
  confirmarAntes?: (f: F) => Promise<string | null>
  /** Mensaje del alta continua; sin él, el formulario se cierra al aceptar. */
  continuo?: string
  /** Antes de vaciar el formulario para el alta siguiente: lo que haya que soltar del registro recién guardado. */
  antesDeContinuar?: () => void
  cerrar: () => void
}

export function useFormulario<F extends object>(o: Opciones<F>) {
  const f = reactive(o.inicial()) as F
  const errores = ref<Record<string, string>>({})
  const aviso = ref('')
  const ocupado = ref(false)
  let original = JSON.stringify(f)

  async function enfocar(campo: string) {
    await nextTick()
    const el = campoDeLaVentana(campo)
    el?.focus()
    if (el instanceof HTMLInputElement && el.type === 'text') el.select()
  }

  const iniciar = () => enfocar(o.foco(f))

  /** Valida y persiste, sin cerrar ni ofrecer seguir cargando. Devuelve si quedó guardado. */
  async function validarYPersistir(): Promise<boolean> {
    // Lo que se completa al salir del campo también vale al guardar con el atajo
    const enfocado = document.activeElement as HTMLElement | null
    enfocado?.blur()
    await nextTick()
    errores.value = {}

    const { problemas, guardar: persistir } = o.preparar(f)
    const [primero] = problemas
    if (primero) {
      sonarError()
      for (const p of problemas) errores.value[p.campo] ??= p.mensaje
      await enfocar(primero.campo)
      await avisar(primero.mensaje)
      return false
    }
    const volver = await o.confirmarAntes?.(f)
    if (volver) {
      await enfocar(volver)
      return false
    }

    if ((await intentar(async () => (await persistir()) ?? true)) === undefined) return false
    original = JSON.stringify(f)
    return true
  }

  /** Guarda para poder seguir en el mismo formulario (por ejemplo, antes de algo que necesita el registro). */
  async function guardarSinCerrar(): Promise<boolean> {
    if (ocupado.value) return false
    ocupado.value = true
    try {
      return await validarYPersistir()
    } finally {
      ocupado.value = false
    }
  }

  async function guardar() {
    if (ocupado.value) return
    ocupado.value = true
    try {
      const alta = o.esAlta()
      if (!(await validarYPersistir())) return

      if (alta && o.continuo && (await confirmar(`${o.continuo} ¿Continuar cargando?`, { titulo: 'Guardado' }))) {
        o.antesDeContinuar?.()
        Object.assign(f, o.inicial())
        original = JSON.stringify(f)
        aviso.value = o.continuo
        await iniciar()
      } else {
        o.cerrar()
      }
    } finally {
      ocupado.value = false
    }
  }

  async function cancelar() {
    if (JSON.stringify(f) !== original) {
      const descartar = await confirmar('Hay datos sin guardar. ¿Descartarlos?', {
        porDefecto: 'cancelar', aceptar: 'Descartar', cancelar: 'Seguir cargando'
      })
      if (!descartar) return
    }
    o.cerrar()
  }

  function editado(campo: string) {
    delete errores.value[campo]
    aviso.value = ''
  }

  /** Lo que está en el formulario ahora es el punto de partida: lo que se cargue después cuenta como cambio. */
  const limpio = () => {
    original = JSON.stringify(f)
  }

  return { f, errores, aviso, ocupado, iniciar, guardar, guardarSinCerrar, cancelar, editado, enfocar, limpio }
}
