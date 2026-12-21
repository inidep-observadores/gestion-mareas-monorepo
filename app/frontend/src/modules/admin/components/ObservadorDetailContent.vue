<template>
  <div class="flex flex-col h-full bg-surface text-text">
    <!-- Header Fijo -->
    <div class="px-6 py-4 border-b border-border bg-surface flex items-start justify-between gap-3 shrink-0">
      <div class="flex items-center gap-4 min-w-0 flex-1">
        <div class="w-28 h-28 shrink-0 rounded-full overflow-hidden bg-surface-muted flex items-center justify-center border-2 border-primary/30 shadow-sm">
          <img
            v-if="observador?.fotoUrl && !imageFailed"
            :src="getFullImageUrl(observador.fotoUrl)"
            class="w-full h-full object-cover"
            alt="Foto"
            @error="imageFailed = true"
          >
          <span v-else class="text-3xl font-black text-primary leading-none uppercase">
            {{ observador?.nombre?.charAt(0) }}{{ observador?.apellido?.charAt(0) }}
          </span>
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="text-base font-extrabold text-text leading-tight">
              {{ observador?.apellido }}, {{ observador?.nombre }}
            </h2>
            <ObservadorDocumentacionBadge :observador="observador" />
          </div>
          <div class="text-[11px] text-text-muted font-medium mt-1 uppercase tracking-wider">
            Legajo: {{ observador?.codigoInterno }}
          </div>
        </div>
      </div>
      <button @click="$emit('close')" class="p-2 -mr-2 -mt-1 shrink-0 text-text-muted hover:text-text hover:bg-surface-muted rounded-full transition-colors focus:outline-none">
        <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- TABS -->
    <div class="flex border-b border-border shrink-0 bg-surface">
      <button 
        v-for="tab in ['historial', 'calendario', 'archivos']" 
        :key="tab"
        @click="activeTab = tab"
        class="flex-1 py-3 text-xs font-bold uppercase tracking-wider transition-colors relative"
        :class="activeTab === tab ? 'text-primary' : 'text-text-muted hover:text-text'"
      >
        {{ tab === 'historial' ? 'Historial' : tab === 'calendario' ? 'Calendario' : 'Archivos' }}
        <div v-if="activeTab === tab" class="absolute bottom-0 left-0 right-0 h-0.5 bg-primary"></div>
      </button>
    </div>

    <!-- Content (Scrollable internally) -->
    <div class="flex-1 overflow-hidden relative bg-surface-muted/30 flex flex-col">
      <div v-show="activeTab === 'historial'" class="flex-1 min-h-0 flex flex-col">
        <ObservadorTimeline :observador-id="observador?.id" />
      </div>
      <div v-if="activeTab === 'calendario'" class="flex-1 min-h-0 flex flex-col p-6">
        <ObservadorCalendar :observador-id="observador?.id" />
      </div>
      <div v-if="activeTab === 'archivos'" class="flex-1 min-h-0 flex flex-col">
        <ObservadorArchivos :observador-id="observador?.id" />
      </div>
    </div>
    
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { getFullImageUrl } from '@/helpers/image.helper';
import type { Observador } from '../interfaces/observador.interface';
import ObservadorDocumentacionBadge from './ObservadorDocumentacionBadge.vue';
import ObservadorTimeline from './ObservadorTimeline.vue';
import ObservadorCalendar from './ObservadorCalendar.vue';
import ObservadorArchivos from './ObservadorArchivos.vue';

const props = defineProps<{
  observador: Observador;
}>();

defineEmits<{
  (e: 'close'): void;
}>();

const activeTab = ref('historial');
const imageFailed = ref(false);

watch(() => props.observador?.id, () => {
  imageFailed.value = false;
});

</script>
