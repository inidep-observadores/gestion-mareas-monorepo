<script setup lang="ts">
// Panel que se despliega junto a un campo: lista de opciones, calendario o calculadora. Es la
// base de todos ellos, para que se vean y se comporten igual.
//
// Va en <body> con posición fija, para que no lo recorte el formulario y quede sobre los diálogos.
// Se abre hacia abajo, o hacia arriba si abajo no entra; no se sale de la ventana por los costados,
// y acompaña al campo si algo se desplaza. El foco queda siempre en el campo (el panel no lo toma
// al hacer clic), y un clic afuera lo cierra.
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    /** Lo que se toma como referencia para ubicar el panel (el campo con su botón). */
    ancla: HTMLElement | null
    abierta: boolean
    /** Ancho mínimo en px; el panel nunca es más angosto que el ancla. */
    anchoMinimo?: number
    /** Ancho máximo en px (las opciones con descripción larga la parten en renglones); nunca menos que el mínimo. */
    anchoMaximo?: number
    altoMaximo?: number
  }>(),
  { anchoMinimo: 0, altoMaximo: 320 }
)
const emit = defineEmits<{ cerrar: [] }>()

const panel = ref<HTMLElement | null>(null)
const MARGEN = 8
const posicion = ref({ left: 0, top: 0, minWidth: 0, maxHeight: 0, arriba: false })

function ubicar() {
  const r = props.ancla?.getBoundingClientRect()
  if (!r) return
  const abajo = window.innerHeight - r.bottom - MARGEN
  const arriba = r.top - MARGEN
  // Ya dibujado, se conoce el alto que necesita (un calendario entero, una lista corta)
  const necesario = Math.min(props.altoMaximo, panel.value?.scrollHeight ?? props.altoMaximo)
  const haciaArriba = abajo < necesario && arriba > abajo
  const ancho = Math.max(r.width, props.anchoMinimo)
  // Sin salirse por la derecha
  const real = Math.max(panel.value?.offsetWidth ?? 0, ancho)
  posicion.value = {
    left: Math.max(MARGEN, Math.min(r.left, window.innerWidth - real - MARGEN)),
    top: haciaArriba ? r.top - 4 : r.bottom + 4,
    minWidth: ancho,
    maxHeight: Math.min(props.altoMaximo, haciaArriba ? arriba : abajo),
    arriba: haciaArriba
  }
}

// Si algo se desplaza o cambia de tamaño, el panel acompaña al campo (desplazar el propio panel no lo mueve)
function reubicar(e: Event) {
  if (!panel.value?.contains(e.target as Node)) ubicar()
}
// Un clic fuera del campo y del panel lo cierra
function afuera(e: PointerEvent) {
  const t = e.target as Node
  if (!panel.value?.contains(t) && !props.ancla?.contains(t)) emit('cerrar')
}

function escuchar(si: boolean) {
  if (si) {
    window.addEventListener('scroll', reubicar, true)
    window.addEventListener('resize', reubicar)
    document.addEventListener('pointerdown', afuera, true)
  } else {
    window.removeEventListener('scroll', reubicar, true)
    window.removeEventListener('resize', reubicar)
    document.removeEventListener('pointerdown', afuera, true)
  }
}

watch(
  () => props.abierta,
  async (si) => {
    escuchar(si)
    if (!si) return
    ubicar()
    // Con el panel ya dibujado se conoce su ancho real
    await nextTick()
    ubicar()
  },
  { immediate: true }
)
onBeforeUnmount(() => escuchar(false))

/** Muestra el elemento del panel que cumple el selector (la opción o el día marcados). */
function mostrar(selector: string) {
  void nextTick(() => panel.value?.querySelector(selector)?.scrollIntoView({ block: 'nearest' }))
}
defineExpose({ mostrar, ubicar })
</script>

<template>
  <Teleport to="body">
    <div v-if="abierta" class="obs-ui contents">
    <div
      ref="panel"
      class="desplegable"
      :style="{
        left: `${posicion.left}px`,
        top: `${posicion.top}px`,
        minWidth: `${posicion.minWidth}px`,
        maxWidth: anchoMaximo ? `${Math.max(anchoMaximo, posicion.minWidth)}px` : undefined,
        maxHeight: `${posicion.maxHeight}px`,
        transform: posicion.arriba ? 'translateY(-100%)' : undefined
      }"
      @mousedown.prevent
    >
      <slot />
    </div>
    </div>
  </Teleport>
</template>
