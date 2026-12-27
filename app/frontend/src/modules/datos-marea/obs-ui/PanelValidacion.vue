<script setup lang="ts">
// Validación operativa en vivo de un formulario: errores (no dejan guardar) y advertencias (dejan guardar, el registro
// queda señalado). Un clic lleva al campo.
import { computed } from 'vue'

const props = defineProps<{
  hallazgos: { nivel: 'error' | 'advertencia'; mensaje: string; campo: string }[]
  /** «el lance», «la muestra»… */
  registro: string
}>()
const emit = defineEmits<{ ir: [campo: string] }>()
const errores = computed(() => props.hallazgos.filter((h) => h.nivel === 'error').length)
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col" data-validacion>
    <p class="eyebrow mb-2 flex items-center justify-between gap-2">
      <span>Validación operativa</span>
      <span v-if="hallazgos.length" class="font-mono normal-case">{{ hallazgos.length }}</span>
    </p>
    <p v-if="!hallazgos.length" class="text-success text-xs">Sin inconsistencias.</p>
    <ul v-else class="-mr-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-2" role="list">
      <li v-for="(h, i) in hallazgos" :key="i">
        <button type="button" tabindex="-1" class="flex w-full gap-1.5 text-left text-xs leading-snug hover:underline"
          :class="h.nivel === 'error' ? 'text-error' : 'text-warning'" :data-nivel="h.nivel" @click="emit('ir', h.campo)">
          <span aria-hidden="true">{{ h.nivel === 'error' ? '✕' : '!' }}</span>
          <span>{{ h.mensaje }}</span>
        </button>
      </li>
    </ul>
    <p v-if="hallazgos.length" class="text-text-muted mt-2 text-xs">
      {{ errores ? 'Los errores (✕) no dejan guardar.' : `Se puede guardar: las advertencias (!) dejan ${registro} señalad${registro.startsWith('la') ? 'a' : 'o'}.` }}
    </p>
  </div>
</template>
