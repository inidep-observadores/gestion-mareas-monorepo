<script setup lang="ts">
// Teclado de cálculo de un campo numérico. No tiene pantalla propia: escribe la cuenta en el
// mismo campo (que sigue con el foco y acepta el teclado), y «=» la resuelve (BR-GEN-010).
import { Delete } from 'lucide-vue-next'

const emit = defineEmits<{ tecla: [texto: string]; borrar: []; limpiar: []; resolver: [] }>()
defineProps<{ previa: string }>()

const TECLAS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', ',', '(', '+'] as const
const OPERADORES: Record<string, string> = { '÷': '/', '×': '*', '−': '-' }
const esOperador = (t: string) => t in OPERADORES || t === '+' || t === '('
</script>

<template>
  <div class="calculadora">
    <div class="calculadora-previa" aria-live="polite">{{ previa || ' ' }}</div>
    <div class="calculadora-teclas">
      <button
        v-for="t in TECLAS"
        :key="t"
        type="button"
        tabindex="-1"
        class="calculadora-tecla"
        :class="{ 'calculadora-tecla-op': esOperador(t) }"
        @click="emit('tecla', OPERADORES[t] ?? t)"
      >
        {{ t }}
      </button>
      <button type="button" tabindex="-1" class="calculadora-tecla calculadora-tecla-op" @click="emit('tecla', ')')">)</button>
      <button type="button" tabindex="-1" class="calculadora-tecla calculadora-tecla-op" aria-label="Borrar" @click="emit('borrar')">
        <Delete class="size-4" aria-hidden="true" />
      </button>
      <button type="button" tabindex="-1" class="calculadora-tecla calculadora-tecla-op" @click="emit('limpiar')">C</button>
      <button type="button" tabindex="-1" class="calculadora-tecla calculadora-tecla-igual" @click="emit('resolver')">=</button>
    </div>
  </div>
</template>
