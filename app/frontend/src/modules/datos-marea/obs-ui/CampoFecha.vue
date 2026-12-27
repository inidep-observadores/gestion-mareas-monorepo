<script setup lang="ts">
// Fecha escrita como `dd/mm/aaaa` (las barras se ponen solas, BR-GEN-009) o elegida en un
// calendario propio: el del navegador no respeta el tema (en el modo nocturno salía gris).
// El valor es ISO (`aaaa-mm-dd`), o vacío.
//
// Teclado: Alt+↓ o F4 abren el calendario; ahí las flechas mueven el día, Re Pág / Av Pág el mes
// (con Mayús, el año), Enter elige (y pasa al campo siguiente) y Esc cierra.
import { Calendar } from 'lucide-vue-next'
import { ref, watch } from 'vue'
import * as fmt from './formato'
import { sumarDias, sumarMeses } from './calendario'
import { completarFecha, enmascarar, mascaraFecha } from './mascaras'
import Calendario from './Calendario.vue'
import Desplegable from './Desplegable.vue'

const props = defineProps<{
  nombre?: string
  etiqueta: string
  error?: string
  aviso?: string
  deshabilitado?: boolean
  /** El rótulo ya está a la vista: solo se usa como nombre accesible. */
  sinRotulo?: boolean
}>()
const modelo = defineModel<string>({ required: true })
const emit = defineEmits<{ editado: [] }>()

const ancla = ref<HTMLElement | null>(null)
const desplegable = ref<InstanceType<typeof Desplegable> | null>(null)
const texto = ref(fmt.fecha(modelo.value))
const invalida = ref(false)
watch(modelo, (iso) => {
  // Cambiada desde afuera (una precarga): se muestra; lo que se está escribiendo no se toca
  if (iso !== (completarFecha(texto.value, fmt.hoy()) ?? '')) texto.value = fmt.fecha(iso)
  if (iso) invalida.value = false
})

function fijar(iso: string) {
  invalida.value = false
  texto.value = fmt.fecha(iso)
  if (iso !== modelo.value) {
    modelo.value = iso
    emit('editado')
  }
}

// ── Calendario ──────────────────────────────────────────────────────────────
const abierta = ref(false)
const marcada = ref(fmt.hoy())
function abrir() {
  if (props.deshabilitado) return
  marcada.value = completarFecha(texto.value, fmt.hoy()) || modelo.value || fmt.hoy()
  abierta.value = true
}
const cerrar = () => (abierta.value = false)
function elegir(iso: string) {
  fijar(iso)
  cerrar()
}
function alternar() {
  if (abierta.value) cerrar()
  else abrir()
}

function mover(nueva: string) {
  marcada.value = nueva
  desplegable.value?.mostrar(`[data-dia="${nueva}"]`)
}

// ── Campo ───────────────────────────────────────────────────────────────────
function alEscribir(e: Event) {
  texto.value = enmascarar(e, mascaraFecha)
  invalida.value = false
  // Con el calendario abierto, el día marcado sigue a lo que se escribe
  const iso = completarFecha(texto.value, fmt.hoy())
  if (abierta.value && iso) marcada.value = iso
}

function alSalir() {
  cerrar()
  const iso = completarFecha(texto.value, fmt.hoy())
  if (iso === null) {
    invalida.value = true
    if (modelo.value) {
      modelo.value = ''
      emit('editado')
    }
  } else {
    fijar(iso)
  }
}

const DESPLAZAMIENTO: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
function teclas(e: KeyboardEvent) {
  if ((e.altKey && e.key === 'ArrowDown') || e.key === 'F4') {
    e.preventDefault()
    alternar()
    return
  }
  if (!abierta.value || e.altKey || e.ctrlKey) return
  if (e.key in DESPLAZAMIENTO) {
    e.preventDefault()
    mover(sumarDias(marcada.value, DESPLAZAMIENTO[e.key]!))
  } else if (e.key === 'PageUp' || e.key === 'PageDown') {
    e.preventDefault()
    mover(sumarMeses(marcada.value, (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1)))
  } else if (e.key === 'Enter') {
    // Elige el día marcado; Enter sigue de largo y pasa al campo siguiente, como en el resto
    elegir(marcada.value)
  } else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    cerrar()
  }
}

const seleccionar = (e: Event) => (e.target as HTMLInputElement).select()
</script>

<template>
  <label class="block min-w-0">
    <span class="field-label" :class="{ 'sr-only': sinRotulo }">{{ etiqueta }}</span>
    <span ref="ancla" class="relative block">
      <input
        :value="texto"
        autocomplete="off"
        spellcheck="false"
        inputmode="numeric"
        maxlength="10"
        placeholder="dd/mm/aaaa"
        class="input input-dense numeric pr-8"
        :class="{ 'input-error': error || invalida, 'input-aviso': !error && !invalida && aviso }"
        :data-campo="nombre"
        :disabled="deshabilitado"
        :aria-label="sinRotulo ? etiqueta : undefined"
        :aria-invalid="!!error || invalida"
        :aria-expanded="abierta"
        aria-haspopup="grid"
        @focus="seleccionar"
        @input="alEscribir"
        @keydown="teclas"
        @blur="alSalir"
      />
      <button
        type="button"
        tabindex="-1"
        class="campo-accion right-0"
        :aria-label="`Calendario de ${etiqueta} (Alt+↓)`"
        :disabled="deshabilitado"
        @mousedown.prevent="(ancla?.querySelector('input')?.focus(), alternar())"
      >
        <Calendar class="size-4" aria-hidden="true" />
      </button>
    </span>
    <span v-if="error || invalida || aviso" class="mt-1 block text-xs leading-snug" :class="error || invalida ? 'text-error' : 'text-warning'" role="status">
      {{ error ?? (invalida ? 'Fecha inválida: escriba día/mes/año' : aviso) }}
    </span>
    <!-- Va a <body>: dentro del rótulo solo para que el componente tenga una sola raíz -->
    <Desplegable ref="desplegable" :ancla="ancla" :abierta="abierta" :ancho-minimo="0" :alto-maximo="400" @cerrar="cerrar">
      <Calendario v-model:marcada="marcada" :elegida="modelo" :hoy="fmt.hoy()" @elegir="elegir" />
    </Desplegable>
  </label>
</template>
