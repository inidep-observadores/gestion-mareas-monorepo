<template>
  <!-- 2. Resumen merluza negra por categoría -->
  <section class="bg-surface rounded-2xl border border-border shadow-theme-xs p-4 shrink-0">
    <button
      type="button"
      class="flex items-center gap-1.5 text-left"
      @click="resumenAbierto = !resumenAbierto"
    >
      <span class="text-xs text-text-muted transition-transform" :class="{ 'rotate-90': resumenAbierto }">▸</span>
      <h3 class="text-[11px] font-black uppercase tracking-widest text-text">
        Merluza negra por categoría
      </h3>
    </button>
    <div v-if="resumenAbierto" class="mt-2.5 max-h-48 overflow-auto">
      <table v-if="resumenMerluzaNegra.length" class="w-full text-xs">
        <thead class="text-text-muted text-[10px] uppercase border-b border-border">
          <tr>
            <th class="py-1 text-left font-bold">Producto</th>
            <th class="py-1 text-right font-bold">Bolsas</th>
            <th class="py-1 text-right font-bold">Piezas</th>
            <th class="py-1 text-right font-bold">Kilos</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border/50">
          <tr v-for="r in resumenMerluzaNegra" :key="`${r.producto}|${r.categoria}`">
            <td class="py-1 font-medium text-text">{{ r.producto }} {{ r.categoria ?? '' }}</td>
            <td class="py-1 text-right font-mono">{{ r.bolsas || '' }}</td>
            <td class="py-1 text-right font-mono">{{ r.piezas || '' }}</td>
            <td class="py-1 text-right font-mono font-bold">{{ fmtKg(r.pesoG) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-else class="text-xs text-text-muted">Sin producción de merluza negra.</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { resumenPorCategoria } from '../../domain/produccion';
import type { Combinacion } from '../../obs-ui/produccion';
import { fmtKg } from '../../types/correccion.types';

const props = defineProps<{ combinaciones: Combinacion[]; registros: any[] }>();

const resumenAbierto = ref(false);
const resumenMerluzaNegra = computed(() => {
  const codigo = new Map(props.combinaciones.filter((c) => c.porBolsas).map((c) => [c.id, c.producto]));
  return resumenPorCategoria(
    props.registros
      .filter((r) => codigo.has(r.mareaProductoId))
      .map((r) => ({ producto: codigo.get(r.mareaProductoId)!, categoria: r.categoria ?? null, bolsas: r.bolsas ?? null, piezas: r.piezas ?? null, pesoG: r.pesoG ?? null })),
  );
});
</script>
