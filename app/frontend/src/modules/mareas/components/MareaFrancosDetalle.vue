<template>
  <div v-if="loading" class="p-6 text-center text-xs font-medium text-text-muted">
    Calculando francos de la marea...
  </div>

  <div v-else-if="data && data.observadores.length > 0" class="space-y-4">
    <div
      v-for="obs in data.observadores"
      :key="obs.observadorId"
      class="space-y-3"
    >
      <!-- Encabezado de observador solo si hay más de uno -->
      <div
        v-if="data.observadores.length > 1"
        class="flex items-center justify-between px-1 pt-1"
      >
        <div class="flex items-center gap-2">
          <span class="text-sm font-bold text-text">
            {{ obs.apellido }}, {{ obs.nombre }}
          </span>
          <span
            class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border"
            :class="obs.esSecundario
              ? 'bg-info/10 text-info border-info/20'
              : 'bg-primary/10 text-primary border-primary/20'"
          >
            {{ obs.esSecundario ? 'Secundario' : 'Principal' }}
          </span>
        </div>
      </div>

      <!-- Recuento Consolidado -->
      <div class="flex items-center justify-between p-4 bg-primary/5 border border-primary/20 rounded-2xl">
        <div class="flex items-center gap-3">
          <div class="p-2 bg-primary/10 rounded-xl text-primary">
            <CalenderIcon class="w-5 h-5" />
          </div>
          <div>
            <h4 class="text-xs font-bold uppercase tracking-wider text-primary/80">Recuento Consolidado</h4>
            <p class="text-lg font-black text-primary">
              {{ obs.totalFrancos }} {{ obs.totalFrancos === 1 ? 'Franco Generado' : 'Francos Generados' }}
            </p>
          </div>
        </div>
        <button
          v-if="obs.detalleFrancos.length > 0"
          type="button"
          @click="toggleDates(obs.observadorId)"
          class="text-xs font-bold text-primary hover:underline px-3 py-1 bg-primary/10 rounded-lg transition-colors cursor-pointer"
        >
          {{ isExpanded(obs.observadorId) ? 'Ocultar fechas' : 'Ver fechas' }}
        </button>
      </div>

      <!-- Colapsable de fechas en 2 columnas: Fecha y Descripción -->
      <div
        v-if="isExpanded(obs.observadorId) && obs.detalleFrancos.length > 0"
        class="bg-surface border border-border rounded-xl overflow-hidden"
      >
        <div class="max-h-64 overflow-y-auto custom-scrollbar divide-y divide-border">
          <div
            v-for="dia in obs.detalleFrancos"
            :key="dia.fecha"
            class="grid grid-cols-1 sm:grid-cols-2 items-center gap-2 px-4 py-2.5 text-xs hover:bg-surface-muted/30 transition-colors"
          >
            <div class="font-bold text-text capitalize">
              {{ formatFechaConDia(dia.fecha) }}
            </div>
            <div class="flex flex-wrap items-center gap-1.5 sm:justify-end">
              <span
                v-if="dia.feriadoNombre"
                class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-error/10 text-error border border-error/20"
              >
                Feriado: {{ dia.feriadoNombre }}
              </span>
              <span
                v-if="dia.esFinSemana"
                class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-warning/15 text-warning border border-warning/30"
              >
                Fin de semana
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div
    v-else-if="data"
    class="p-4 bg-surface-muted/50 rounded-2xl border border-dashed border-border text-center"
  >
    <p class="text-xs text-text-muted font-medium">
      No hay observadores asignados o fechas evaluables para calcular francos en esta marea.
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { MareaFrancosResponse } from '../types/marea.types';
import { CalenderIcon } from '@/icons';

defineProps<{
  data: MareaFrancosResponse | null;
  loading?: boolean;
}>();

const expandedIds = ref<Set<string>>(new Set());

const isExpanded = (obsId: string) => expandedIds.value.has(obsId);

const toggleDates = (obsId: string) => {
  const next = new Set(expandedIds.value);
  if (next.has(obsId)) {
    next.delete(obsId);
  } else {
    next.add(obsId);
  }
  expandedIds.value = next;
};

const formatFechaConDia = (isoDate: string): string => {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return dateObj.toLocaleDateString('es-AR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Argentina/Buenos_Aires',
  });
};
</script>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}

.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.1);
  border-radius: 10px;
}
</style>
