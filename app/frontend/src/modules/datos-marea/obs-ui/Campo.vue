<script setup lang="ts">
// Campo con rótulo, máscara de hora, y su error o aviso debajo.
//
// Los numéricos aceptan cuentas (BR-GEN-010): `800+250+120` muestra debajo «= 1170» mientras se
// escribe, y al salir del campo (o con «=») queda el resultado. Alt+↓, F4 o el botón de la
// izquierda abren un teclado de cálculo que escribe en el mismo campo.
import { esCuenta, formatearCuenta, resolverCuenta } from '../domain'
import { Calculator } from 'lucide-vue-next'
import { computed, nextTick, ref } from 'vue'
import { frenarDecimales, recortarDecimales, redondear } from './cuenta'
import { completarHora, enmascarar, mascaraHora } from './mascaras'
import Calculadora from './Calculadora.vue'
import Desplegable from './Desplegable.vue'
import { sonarError } from './sonido'

const props = defineProps<{
  nombre: string
  etiqueta: string
  tipo?: 'texto' | 'numero' | 'hora' | 'area'
  error?: string
  aviso?: string
  ayuda?: string
  sufijo?: string
  maximo?: number
  /** Decimales que admite un numérico (sin indicar, enteros): los de más no se llegan a escribir y las cuentas se redondean. */
  decimales?: number
  deshabilitado?: boolean
  heredado?: boolean
  /** El rótulo ya está a la vista (grillas): solo se usa como nombre accesible. */
  sinRotulo?: boolean
  /** -1 lo saca del recorrido de teclado (sigue activo: se entra con el mouse) */
  tabulacion?: number
}>()
const modelo = defineModel<string>({ required: true })
const emit = defineEmits<{ editado: [] }>()

const numerico = computed(() => props.tipo === 'numero')
const decimales = computed(() => props.decimales ?? 0)
const mascara = computed(() => (props.tipo === 'hora' ? mascaraHora : undefined))
const campo = ref<HTMLInputElement | null>(null)
const ancla = ref<HTMLElement | null>(null)

// ── Cuentas ─────────────────────────────────────────────────────────────────
/** Problema de la cuenta escrita: se muestra hasta que se vuelve a escribir. */
const problema = ref('')
const previa = computed(() => {
  if (!numerico.value || !esCuenta(modelo.value)) return ''
  const r = resolverCuenta(modelo.value)
  return r === null ? '' : `= ${formatearCuenta(r)}`
})

/** Deja el resultado de la cuenta en el campo. */
function resolver() {
  if (!numerico.value || !esCuenta(modelo.value)) return
  const r = resolverCuenta(modelo.value)
  if (r === null) {
    problema.value = 'No se puede resolver la cuenta'
    sonarError()
    return
  }
  const resultado = formatearCuenta(redondear(r, decimales.value))
  if (props.maximo && resultado.length > props.maximo) {
    problema.value = `El resultado (${resultado}) no entra en el campo`
    sonarError()
    return
  }
  modelo.value = resultado
  emit('editado')
}

// ── Calculadora ─────────────────────────────────────────────────────────────
const calculadora = ref(false)
const cerrarCalculadora = () => (calculadora.value = false)
function alternarCalculadora() {
  if (props.deshabilitado) return
  calculadora.value = !calculadora.value
  campo.value?.focus()
}

/** Escribe en el cursor, como el teclado (reemplaza lo seleccionado). */
async function escribir(texto: string, borrar = false) {
  const c = campo.value
  if (!c) return
  let desde = c.selectionStart ?? c.value.length
  const hasta = c.selectionEnd ?? desde
  if (borrar && desde === hasta) desde = Math.max(0, desde - 1)
  modelo.value = recortarDecimales(c.value.slice(0, desde) + texto + c.value.slice(hasta), decimales.value)
  problema.value = ''
  emit('editado')
  await nextTick()
  c.setSelectionRange(desde + texto.length, desde + texto.length)
}
function limpiar() {
  modelo.value = ''
  problema.value = ''
  emit('editado')
}
function igual() {
  resolver()
  if (!problema.value) cerrarCalculadora()
}

// ── Campo ───────────────────────────────────────────────────────────────────
const mensaje = computed(() => props.error ?? (problema.value || props.aviso))
const clases = computed(() => ({
  'input-error': props.error || problema.value,
  'input-aviso': !props.error && !problema.value && props.aviso,
  'text-text-muted border-dashed': props.heredado && !mensaje.value
}))

function alEscribir(evento: Event) {
  let texto = enmascarar(evento, mascara.value)
  // El largo máximo vale para el número, no para la cuenta que se está escribiendo
  if (numerico.value && props.maximo && !esCuenta(texto) && texto.length > props.maximo) {
    texto = texto.slice(0, props.maximo)
    ;(evento.target as HTMLInputElement).value = texto
  }
  // Lo que se pega con decimales de más se recorta (lo tecleado ya lo frena `antesDeEscribir`)
  if (numerico.value && recortarDecimales(texto, decimales.value) !== texto) {
    texto = recortarDecimales(texto, decimales.value)
    ;(evento.target as HTMLInputElement).value = texto
  }
  modelo.value = texto
  problema.value = ''
  emit('editado')
}

function antesDeEscribir(e: InputEvent) {
  if (numerico.value) frenarDecimales(e, decimales.value)
}

function alSalir() {
  cerrarCalculadora()
  if (props.tipo === 'hora') modelo.value = completarHora(modelo.value)
  resolver()
}

function teclas(e: KeyboardEvent) {
  if (!numerico.value) return
  if ((e.altKey && e.key === 'ArrowDown') || e.key === 'F4') {
    e.preventDefault()
    alternarCalculadora()
  } else if (e.key === '=' && modelo.value.trim()) {
    // «=» al final resuelve en el lugar
    e.preventDefault()
    igual()
  } else if (e.key === 'Escape' && calculadora.value) {
    e.preventDefault()
    e.stopPropagation()
    cerrarCalculadora()
  }
}

const seleccionar = (e: Event) => (e.target as HTMLInputElement).select?.()
</script>

<template>
  <label class="block min-w-0">
    <span class="field-label" :class="{ 'sr-only': sinRotulo }">{{ etiqueta }}</span>
    <textarea
      v-if="tipo === 'area'"
      v-model="modelo"
      rows="2"
      class="input input-dense h-auto! py-2"
      :class="clases"
      :data-campo="nombre"
      :maxlength="maximo ?? 256"
      :title="ayuda"
      @input="emit('editado')"
    />
    <span v-else class="flex items-baseline gap-1">
      <span ref="ancla" class="group relative block min-w-0 flex-1">
        <input
          ref="campo"
          :value="modelo"
          type="text"
          autocomplete="off"
          spellcheck="false"
          class="input input-dense"
          :class="[clases, tipo && tipo !== 'texto' ? 'input-num' : '', { 'pl-8': numerico }]"
          :inputmode="numerico || mascara ? 'decimal' : undefined"
          :data-campo="nombre"
          :tabindex="tabulacion"
          :maxlength="numerico ? undefined : maximo"
          :disabled="deshabilitado"
          :title="aviso ?? ayuda"
          :aria-invalid="!!error || !!problema"
          @focus="seleccionar"
          @beforeinput="antesDeEscribir"
          @input="alEscribir"
          @keydown="teclas"
          @blur="alSalir"
        />
        <button
          v-if="numerico"
          type="button"
          tabindex="-1"
          class="campo-accion left-0 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
          :class="{ 'opacity-100': calculadora }"
          :aria-label="`Calculadora para ${etiqueta} (Alt+↓)`"
          :disabled="deshabilitado"
          @mousedown.prevent="alternarCalculadora"
        >
          <Calculator class="size-3.5" aria-hidden="true" />
        </button>
      </span>
      <slot name="sufijo">
        <span v-if="sufijo" class="text-text-muted font-mono text-sm">{{ sufijo }}</span>
      </slot>
    </span>
    <span v-if="mensaje" class="mt-1 block text-xs leading-snug" :class="error || problema ? 'text-error' : 'text-warning campo-aviso'" role="status">
      {{ mensaje }}
    </span>
    <span v-else-if="previa" class="campo-previa">{{ previa }}</span>
    <!-- Va a <body>: dentro del rótulo solo para que el componente tenga una sola raíz -->
    <Desplegable v-if="numerico" :ancla="ancla" :abierta="calculadora" :ancho-minimo="208" @cerrar="cerrarCalculadora">
      <Calculadora :previa="previa" @tecla="escribir" @borrar="escribir('', true)" @limpiar="limpiar" @resolver="igual" />
    </Desplegable>
  </label>
</template>
