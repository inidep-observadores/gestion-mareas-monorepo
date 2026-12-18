<template>
  <div>
    <!-- Panel lateral fijo en escritorio -->
    <aside
      class="hidden lg:block sticky top-6 rounded-2xl border border-border bg-surface p-5 shadow-xs min-h-[24rem] max-h-[calc(100vh-8rem)] overflow-y-auto"
    >
      <div v-if="isLoading" class="py-12 text-center text-sm text-text-muted">
        Cargando ficha detallada...
      </div>

      <div
        v-else-if="!detalle"
        class="py-12 text-center space-y-2"
      >
        <p class="text-sm font-semibold text-text">
          Seleccione un registro
        </p>
        <p class="text-xs text-text-muted">
          Haga clic sobre cualquier contacto, buque o designación para consultar su ficha completa.
        </p>
      </div>

      <ContactoDetailContent
        v-else
        :view="view"
        :detalle="detalle"
        @close="emit('close')"
        @copy="(v, l) => emit('copy', v, l)"
        @open-detail="(v, id) => emit('open-detail', v, id)"
        @jump-search="(v, q) => emit('jump-search', v, q)"
      />
    </aside>

    <!-- Diálogo modal accesible en móvil/tablet -->
    <Dialog
      :open="isMobileOpen"
      class="relative z-50 lg:hidden"
      @close="emit('close')"
    >
      <div class="fixed inset-0 bg-black/50 backdrop-blur-xs" aria-hidden="true" />
      <div class="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <DialogPanel
          class="w-full sm:max-w-lg max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-border bg-surface p-5 shadow-xl"
        >
          <div v-if="isLoading" class="py-12 text-center text-sm text-text-muted">
            Cargando ficha detallada...
          </div>
          <ContactoDetailContent
            v-else-if="detalle"
            :view="view"
            :detalle="detalle"
            @close="emit('close')"
            @copy="(v, l) => emit('copy', v, l)"
            @open-detail="(v, id) => emit('open-detail', v, id)"
            @jump-search="(v, q) => emit('jump-search', v, q)"
          />
        </DialogPanel>
      </div>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Dialog, DialogPanel } from '@headlessui/vue';
import ContactoDetailContent from './ContactoDetailContent.vue';
import type {
  ContactosDetalleResponse,
  ContactosViewType,
} from '../interfaces/contactos.interface';

interface Props {
  view: ContactosViewType;
  detalle: ContactosDetalleResponse | null;
  isLoading: boolean;
  hasSelection: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'copy', value: string, label?: string): void;
  (e: 'open-detail', view: ContactosViewType, id: string): void;
  (e: 'jump-search', view: ContactosViewType, q: string): void;
}>();

const isMobileOpen = computed(() => props.hasSelection);
</script>
