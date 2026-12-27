<template>
  <Teleport to="body">
    <div class="obs-ui fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-3">
      <form
        role="dialog"
        aria-modal="true"
        class="card flex max-h-full w-full flex-col overflow-hidden"
        :class="ancho ?? 'max-w-2xl'"
        novalidate
        @submit.prevent="soloLectura || emit('guardar')"
        @keydown="teclas"
      >
        <header class="flex items-center justify-between gap-3 border-b border-border bg-surface-muted/60 px-5 py-3">
          <div>
            <p class="eyebrow">{{ soloLectura ? 'Solo lectura' : esAlta ? 'Agregando' : 'Modificando' }}</p>
            <h2 class="text-lg font-black tracking-tight text-text">{{ titulo }}</h2>
          </div>
          <p v-if="aviso" class="rounded-full bg-success/15 px-2.5 py-1 text-xs font-bold text-success" role="status">✓ {{ aviso }}</p>
        </header>

        <div class="min-h-0 flex-1 overflow-auto p-4 sm:p-5">
          <fieldset class="min-w-0" :disabled="soloLectura">
            <slot />
          </fieldset>
        </div>

        <footer class="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface-muted/40 p-3">
          <p class="mr-auto text-[11px] text-text-muted">Enter avanza · flechas navegan · Ctrl ↵ guarda · Esc cancela</p>
          <button ref="cerrar" type="button" data-cancelar class="btn-secondary btn-dense" @click="emit('cancelar')">
            {{ soloLectura ? 'Cerrar' : 'Cancelar' }}
          </button>
          <button v-if="!soloLectura" type="submit" class="btn-primary btn-dense" :disabled="ocupado">
            {{ ocupado ? 'Guardando…' : esAlta ? 'Guardar' : 'Aceptar' }}
          </button>
        </footer>
      </form>
    </div>
    <Dialogos />
  </Teleport>
</template>

<script setup lang="ts">
// Marco de los formularios: título, teclado (Enter, Esc, Ctrl+Enter) y botones.
import { onMounted, useTemplateRef } from 'vue';
import Dialogos from './Dialogos.vue';
import { atraparFoco, navegar } from './teclado';

const props = defineProps<{
  titulo: string;
  esAlta: boolean;
  aviso?: string;
  ocupado?: boolean;
  ancho?: string;
  soloLectura?: boolean;
}>();
const emit = defineEmits<{ guardar: []; cancelar: [] }>();

// En consulta no hay campo que pueda tomar el foco, y sin foco adentro Esc no llega a la ventana
const cerrar = useTemplateRef<HTMLButtonElement>('cerrar');
onMounted(() => {
  if (props.soloLectura) cerrar.value?.focus();
});

function teclas(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault();
    emit('cancelar');
  } else if (e.key === 'Enter' && e.ctrlKey) {
    e.preventDefault();
    if (!props.soloLectura) emit('guardar');
  } else {
    navegar(e);
    atraparFoco(e);
  }
}
</script>
