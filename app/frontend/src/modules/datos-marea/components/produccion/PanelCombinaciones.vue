<template>
  <section class="bg-surface rounded-2xl border border-border shadow-theme-xs p-4 shrink-0">
    <div class="flex items-center justify-between gap-2">
      <button type="button" class="flex items-center gap-1.5 text-left" :aria-expanded="abierto" @click="abierto = !abierto">
        <span class="text-xs text-text-muted transition-transform" :class="{ 'rotate-90': abierto }">▸</span>
        <h3 class="text-[11px] font-black uppercase tracking-widest text-text">Especies y productos ({{ combinaciones.length }})</h3>
      </button>
      <button v-if="esPropietario" type="button" class="px-2.5 py-1 rounded-lg border border-border bg-surface-muted hover:bg-surface text-[11px] font-bold text-text transition-colors" @click="emit('editar', null)">
        + Agregar
      </button>
    </div>

    <div v-if="abierto" class="mt-2.5 max-h-40 overflow-auto">
      <ul v-if="combinaciones.length" class="divide-y divide-border text-xs">
        <li v-for="c in combinaciones" :key="c.id" class="py-1.5 flex items-center justify-between gap-2">
          <button type="button" class="min-w-0 truncate text-left hover:underline" :title="esPropietario ? 'Editar' : 'Ver'" @click="emit('editar', c)">
            <span class="font-bold text-text">{{ c.especie }}</span>
            <span class="text-text-muted"> · {{ c.producto }}{{ c.enDesuso ? ' (anterior)' : '' }}</span>
          </button>
          <div class="flex items-center gap-2 shrink-0">
            <span class="font-mono text-text-muted">× {{ factor(c.factorConversionX100) }}</span>
            <button v-if="esPropietario" type="button" :disabled="c.registros + c.muestras > 0"
              class="px-1.5 py-0.5 rounded text-error hover:bg-error/10 disabled:opacity-30 disabled:pointer-events-none text-xs font-bold"
              :title="c.registros + c.muestras > 0 ? 'En uso por registros o muestras' : 'Quitar combinación'" :aria-label="`Quitar ${c.especie} · ${c.producto}`"
              @click="emit('eliminar', c)">✕</button>
          </div>
        </li>
      </ul>
      <p v-else class="text-xs text-text-muted">Sin combinaciones cargadas. Indique especie, producto y factor de conversión.</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { Combinacion } from '../../obs-ui/produccion';

defineProps<{ combinaciones: Combinacion[]; esPropietario: boolean }>();
const emit = defineEmits<{ editar: [c: Combinacion | null]; eliminar: [c: Combinacion] }>();

const abierto = ref(true);
const factor = (x100: number | null) => ((x100 ?? 100) / 100).toFixed(2).replace('.', ',');
</script>
