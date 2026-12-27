<script setup lang="ts" generic="V extends string | number | null">
// Elegir entre pocas opciones fijas (tipo de marea, arte, estado del tiempo…). Reemplaza al
// <select>, cuya lista dibuja el navegador sin los colores del tema.
//
// Teclado, pensado para cargar sin mouse:
// - Cerrado: una letra o un número elige la opción que empieza así (o que tiene esa clave: el número de lance) (varias seguidas acotan;
//   repetir la misma pasa a la siguiente), Supr o Retroceso vuelven a la opción vacía, y Enter
//   y las demás flechas recorren el formulario como en cualquier campo.
// - Espacio, ↓, Alt+↓, F4 o un clic abren la lista; ahí las flechas recorren, Enter elige (y pasa
//   al campo siguiente) y Esc la cierra sin cerrar el formulario.
// - En una grilla (`celda`), ↑ y ↓ con la lista cerrada quedan para la grilla: la lista se abre con
//   Espacio, Alt+↓ o F4.
import { ChevronDown } from 'lucide-vue-next'
import { computed, ref, useId } from 'vue'
import Desplegable from './Desplegable.vue'
import { sonarError } from './sonido'

export interface OpcionFija<T> {
  valor: T
  texto: string
  /** Descripción larga: se ve en la lista abierta y al pasar el mouse, no en el campo. */
  detalle?: string
  /** Dato corto a la derecha en la lista (el viento de cada grado Beaufort). */
  nota?: string
  /** Con qué se busca al teclear, si no es el comienzo del texto (el número de lance: «12» elige el lance 12, no el 1). */
  clave?: string
  /** Lo que se ve en el campo, si es distinto del texto de la lista (el código solo, en una grilla). */
  corto?: string
}

const props = defineProps<{
  nombre?: string
  etiqueta: string
  opciones: OpcionFija<V>[]
  error?: string
  ayuda?: string
  deshabilitado?: boolean
  /** El rótulo ya está a la vista (grillas): solo se usa como nombre accesible. */
  sinRotulo?: boolean
  /** Celda de una grilla que maneja su propio teclado (`data-celda`): ↑ y ↓ no abren la lista. */
  celda?: string
  tabulacion?: number
  /** Lo que se ve mientras no hay nada elegido */
  vacio?: string
  claseCampo?: unknown
}>()
const modelo = defineModel<V>({ required: true })
const emit = defineEmits<{ editado: []; enfocado: [e: FocusEvent]; rechazada: [tecla: string] }>()

const idLista = useId()
const ancla = ref<HTMLElement | null>(null)
const desplegable = ref<InstanceType<typeof Desplegable> | null>(null)
const abierta = ref(false)
const activa = ref(-1)

const indiceActual = computed(() => props.opciones.findIndex((o) => o.valor === modelo.value))
const texto = computed(() => {
  const o = props.opciones[indiceActual.value]
  return o?.corto ?? o?.texto ?? ''
})
const detalle = computed(() => props.opciones[indiceActual.value]?.detalle)

function elegir(i: number) {
  const o = props.opciones[i]
  if (!o) return
  if (o.valor !== modelo.value) {
    modelo.value = o.valor
    emit('editado')
  }
}

const mostrarActiva = () => desplegable.value?.mostrar(`[data-indice="${activa.value}"]`)
function abrir() {
  if (props.deshabilitado) return
  abierta.value = true
  activa.value = Math.max(indiceActual.value, 0)
  mostrarActiva()
}
function cerrar() {
  abierta.value = false
}
const alternar = () => (abierta.value ? cerrar() : abrir())

// Búsqueda por lo que se teclea: las letras seguidas (en menos de un segundo) se suman
const normal = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
let buscado = ''
let ultimaTecla = 0
function buscar(letra: string): number {
  const ahora = Date.now()
  buscado = ahora - ultimaTecla < 900 ? buscado + letra : letra
  ultimaTecla = ahora
  const desde = abierta.value ? activa.value : indiceActual.value
  const n = props.opciones.length
  // Lo tecleado es justo la clave de una opción (el número de lance completo): esa, aunque otra empiece igual
  const exacta = props.opciones.findIndex((o) => o.clave !== undefined && o.clave === buscado)
  if (exacta >= 0) return exacta
  // La misma letra repetida pasa a la siguiente que empieza así
  const repetida = [...buscado].every((c) => c === buscado[0])
  const objetivo = repetida ? buscado[0]! : buscado
  for (let paso = repetida ? 1 : 0; paso <= n; paso++) {
    const i = (desde + paso + n) % n
    if (normal(props.opciones[i]!.clave ?? props.opciones[i]!.texto).startsWith(normal(objetivo))) return i
  }
  return -1
}

function teclas(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey) return
  const abrirCon = e.key === 'F4' || ((e.key === ' ' || (e.key === 'ArrowDown' && !e.shiftKey && !props.celda)) && !abierta.value)
  if ((e.altKey && e.key === 'ArrowDown') || abrirCon) {
    e.preventDefault()
    alternar()
    return
  }
  if (e.key.length === 1 && !e.altKey && e.key !== ' ') {
    e.preventDefault()
    const i = buscar(e.key)
    if (i < 0) {
      sonarError()
      return void emit('rechazada', e.key)
    }
    if (abierta.value) {
      activa.value = i
      mostrarActiva()
    } else {
      elegir(i)
    }
    return
  }
  if (!abierta.value) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      elegir(props.opciones.findIndex((o) => o.valor === ''))
    }
    return
  }
  const n = props.opciones.length
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    activa.value = (activa.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
    mostrarActiva()
  } else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    activa.value = e.key === 'Home' ? 0 : n - 1
    mostrarActiva()
  } else if (e.key === 'Enter' || e.key === 'Tab') {
    // Elige la marcada; Enter sigue de largo y pasa al campo siguiente, como en el resto
    elegir(activa.value)
    cerrar()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    cerrar()
  }
}

const conDetalle = computed(() => props.opciones.some((o) => o.detalle))
const idActiva = computed(() => (activa.value >= 0 ? `${idLista}-${activa.value}` : undefined))
</script>

<template>
  <label class="block min-w-0">
    <span class="field-label" :class="{ 'sr-only': sinRotulo }">{{ etiqueta }}</span>
    <span ref="ancla" class="relative block">
      <input
        :value="texto"
        :placeholder="vacio"
        readonly
        role="combobox"
        class="input input-dense campo-opciones pr-8"
        :class="[{ 'input-error': error }, claseCampo]"
        :data-campo="nombre"
        :data-celda="celda"
        :tabindex="tabulacion"
        :data-valor="modelo"
        :title="ayuda ?? detalle ?? texto"
        :disabled="deshabilitado"
        :aria-invalid="!!error"
        :aria-expanded="abierta"
        :aria-controls="idLista"
        :aria-activedescendant="abierta ? idActiva : undefined"
        @mousedown.prevent="($event.currentTarget as HTMLInputElement).focus(), alternar()"
        @keydown="teclas"
        @blur="cerrar"
        @focus="emit('enfocado', $event)"
      />
      <span class="campo-accion pointer-events-none right-0" aria-hidden="true">
        <ChevronDown class="size-4 transition" :class="{ 'rotate-180': abierta }" />
      </span>
    </span>
    <span v-if="error" class="text-error mt-1 block text-xs leading-snug" role="status">{{ error }}</span>

    <Desplegable ref="desplegable" :ancla="ancla" :abierta="abierta" :ancho-minimo="conDetalle ? 360 : undefined"
      :ancho-maximo="conDetalle ? 460 : undefined" @cerrar="cerrar">
      <div :id="idLista" role="listbox" :aria-label="etiqueta" class="py-1">
        <div
          v-for="(o, i) in opciones"
          :id="`${idLista}-${i}`"
          :key="String(o.valor)"
          role="option"
          :data-indice="i"
          :aria-selected="i === activa"
          class="opcion"
          :class="{ 'opcion-actual': i === indiceActual }"
          @mousemove="activa = i"
          @click="(elegir(i), cerrar())"
        >
          <span v-if="o.nota" class="flex items-baseline justify-between gap-4">
            <span>{{ o.texto }}</span><span class="opcion-dato">{{ o.nota }}</span>
          </span>
          <template v-else>{{ o.texto }}</template>
          <span v-if="o.detalle" class="opcion-detalle">{{ o.detalle }}</span>
        </div>
      </div>
    </Desplegable>
  </label>
</template>
