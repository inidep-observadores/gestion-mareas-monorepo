<script setup lang="ts">
// Número entero con flechas (spin): desde `minimo` (y hasta `maximo`, si lo hay), o vacío.
// Se teclea el valor o se sube y baja con ↑/↓; bajar desde el mínimo lo deja vacío.
import { ChevronDown, ChevronUp } from 'lucide-vue-next'
import { ref } from 'vue'

const props = defineProps<{ nombre: string; etiqueta: string; minimo: number; maximo?: number; error?: string }>()
const modelo = defineModel<string>({ required: true })
const emit = defineEmits<{ editado: [] }>()
const campo = ref<HTMLInputElement | null>(null)

const valido = (n: number) => Number.isInteger(n) && n >= props.minimo && n <= (props.maximo ?? Number.MAX_SAFE_INTEGER)

function poner(texto: string) {
  if (campo.value) campo.value.value = texto
  if (texto === modelo.value) return
  modelo.value = texto
  emit('editado')
}

function paso(d: 1 | -1) {
  const n = Number(modelo.value)
  if (!modelo.value || !valido(n)) poner(d > 0 ? String(props.minimo) : '')
  else poner(d < 0 && n === props.minimo ? '' : String(valido(n + d) ? n + d : n))
  campo.value?.focus()
  campo.value?.select()
}

/** Solo entran dígitos dentro del rango. En una escala de una cifra, la última tecleada reemplaza a la anterior. */
function alEscribir(e: Event) {
  let texto = (e.target as HTMLInputElement).value.trim()
  if (props.maximo !== undefined && props.maximo < 10) texto = texto.slice(-1)
  poner(!texto ? '' : /^\d+$/.test(texto) && valido(Number(texto)) ? String(Number(texto)) : modelo.value)
}

function teclas(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
  e.preventDefault()
  paso(e.key === 'ArrowUp' ? 1 : -1)
}
</script>

<template>
  <label class="block min-w-0">
    <span class="field-label">{{ etiqueta }}</span>
    <span class="relative block">
      <input
        ref="campo" :value="modelo" type="text" inputmode="numeric" autocomplete="off" role="spinbutton" class="input input-dense input-num pr-9"
        :class="{ 'input-error': error }" :data-campo="nombre" :aria-valuemin="minimo" :aria-valuemax="maximo" :aria-valuenow="modelo ? Number(modelo) : undefined"
        :aria-invalid="!!error" :title="maximo === undefined ? `Desde ${minimo}, o vacío (↑/↓)` : `De ${minimo} a ${maximo}, o vacío (↑/↓)`" @focus="campo?.select()" @input="alEscribir" @keydown="teclas"
      />
      <span class="absolute inset-y-px right-px flex flex-col">
        <button type="button" tabindex="-1" class="escala-paso" :aria-label="`Subir ${etiqueta}`" @mousedown.prevent="paso(1)">
          <ChevronUp class="size-3" aria-hidden="true" />
        </button>
        <button type="button" tabindex="-1" class="escala-paso" :aria-label="`Bajar ${etiqueta}`" @mousedown.prevent="paso(-1)">
          <ChevronDown class="size-3" aria-hidden="true" />
        </button>
      </span>
    </span>
    <span v-if="error" class="text-stop mt-1 block text-xs leading-snug" role="status">{{ error }}</span>
  </label>
</template>

<style scoped>
.escala-paso {
  display: grid;
  width: 1.75rem;
  flex: 1;
  place-items: center;
  color: var(--color-text-muted);
}
.escala-paso:hover {
  color: var(--color-text);
}
</style>
