<template>
  <button
    type="button"
    class="cursor-help transition-shadow hover:ring-2 hover:ring-current/30 focus-visible:ring-2 focus-visible:ring-primary outline-none"
    :title="regla ? `${regla.texto}\n\nClic para ver el detalle.` : 'Regla sin descripción'"
    :aria-label="`Ver la regla ${codigo}`"
    @click="abierto = true"
  >
    {{ codigo }}
  </button>

  <Dialog :open="abierto" class="relative z-[100]" @close="abierto = false">
    <div class="fixed inset-0 bg-slate-950/60 backdrop-blur-sm" aria-hidden="true" />
    <div class="fixed inset-0 flex items-center justify-center overflow-y-auto p-4">
      <DialogPanel class="w-full max-w-lg rounded-2xl border border-border bg-surface p-6 shadow-2xl space-y-4 text-left whitespace-normal">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="font-mono text-[11px] font-bold text-text-muted">{{ codigo }}</p>
            <DialogTitle class="text-lg font-black text-text">{{ regla?.area ?? 'Regla de validación' }}</DialogTitle>
          </div>
          <span
            class="shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase"
            :class="nivel === 'error' ? 'bg-error/10 text-error border-error/20' : 'bg-warning/10 text-warning border-warning/20'"
          >
            {{ nivel === 'error' ? 'Error' : 'Advertencia' }}
          </span>
        </div>

        <section class="space-y-1">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-text-muted">La regla</h4>
          <p class="text-sm leading-relaxed text-text">{{ regla?.texto ?? 'Esta regla todavía no tiene una descripción.' }}</p>
          <p v-if="regla?.fuente" class="text-xs text-text-muted">Fuente: {{ regla.fuente }}</p>
        </section>

        <section class="space-y-1 rounded-xl border border-border bg-surface-muted p-3">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-text-muted">En este caso</h4>
          <p v-if="ubicacion" class="text-xs font-bold text-text">{{ ubicacion }}</p>
          <p class="text-sm text-text">{{ mensaje }}</p>
        </section>

        <p class="text-xs text-text-muted">
          {{
            propia
              ? 'Es un control propio de SIGMA: se informa para su revisión y no impide consolidar.'
              : nivel === 'error'
              ? 'Un error debe corregirse para poder consolidar la marea.'
              : 'Una advertencia señala un dato a revisar: corríjalo o, si es correcto, acéptela con un comentario.'
          }}
        </p>

        <div class="flex justify-end">
          <Button size="sm" variant="primary" :onClick="() => (abierto = false)">Cerrar</Button>
        </div>
      </DialogPanel>
    </div>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue';
import Button from '@/components/ui/Button.vue';
import { REGLAS } from './catalogo-reglas';

const props = defineProps<{
  codigo: string;
  nivel: 'error' | 'advertencia';
  mensaje: string;
  ubicacion?: string;
  /** Control propio de SIGMA, que no cuenta para consolidar. */
  propia?: boolean;
}>();

const abierto = ref(false);
const regla = computed(() => REGLAS[props.codigo]);
</script>
