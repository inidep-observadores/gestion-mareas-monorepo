<template>
  <div class="space-y-4">
    <dl class="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <div v-for="dato in datos" :key="dato.etiqueta" class="p-3 rounded-xl bg-surface-muted border border-border">
        <dt class="text-[10px] font-black uppercase tracking-widest text-text-muted">{{ dato.etiqueta }}</dt>
        <dd class="text-lg font-black text-text mt-0.5">{{ dato.valor.toLocaleString('es-AR') }}</dd>
      </div>
    </dl>
    <div class="flex flex-wrap gap-2 text-xs font-bold">
      <span
        class="px-3 py-1.5 rounded-lg border"
        :class="resumen.errores ? 'bg-error/10 text-error border-error/20' : 'bg-success/10 text-success border-success/20'"
      >
        {{ resumen.errores }} {{ resumen.errores === 1 ? 'error' : 'errores' }}
      </span>
      <span class="px-3 py-1.5 rounded-lg border bg-warning/10 text-warning border-warning/20">
        {{ resumen.advertencias }} {{ resumen.advertencias === 1 ? 'advertencia' : 'advertencias' }}
      </span>
    </div>
    <p v-if="pendientes" class="p-3.5 rounded-xl bg-warning/10 border border-warning/30 text-xs text-text">
      {{ pendientes === 1 ? 'Hay 1 elemento de catálogo' : `Hay ${pendientes} elementos de catálogo` }} sin equivalente en SIGMA.
      Podrá ver la marea, pero deberá conciliarlos antes de corregirla.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { ResumenIngesta } from '../types/importacion.types';

const props = defineProps<{ resumen: ResumenIngesta; pendientes: number }>();

const datos = computed(() => {
  const r = props.resumen;
  return [
    { etiqueta: 'Etapas', valor: r.etapas, siempre: true },
    { etiqueta: 'Lances', valor: r.lances, siempre: true },
    { etiqueta: 'Capturas', valor: r.capturas, siempre: true },
    { etiqueta: 'Muestras', valor: r.muestras, siempre: true },
    { etiqueta: 'Ejemplares', valor: r.ejemplares, siempre: true },
    { etiqueta: 'Producción', valor: r.producciones, siempre: true },
    { etiqueta: 'Días sin pesca', valor: r.jornadasSinPesca },
    { etiqueta: 'Productos propios', valor: r.productosPropios },
  ].filter((d) => d.siempre || d.valor);
});
</script>
