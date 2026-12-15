<template>
  <Teleport to="body">
    <div
      v-if="show"
      class="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      @keydown="teclas"
    >
      <form
        v-form-nav
        class="bg-surface border border-border rounded-2xl shadow-2xl flex max-h-[92vh] w-full flex-col overflow-hidden"
        :class="ancho ?? 'max-w-3xl'"
        novalidate
        @submit.prevent="emit('guardar')"
        @click.stop
      >
        <header class="px-5 py-3.5 border-b border-border bg-surface-muted/60 flex items-center justify-between gap-3">
          <div>
            <p class="text-[10px] font-black uppercase tracking-widest text-text-muted">
              {{ readonly ? 'Solo lectura' : esAlta ? 'Agregando' : 'Modificando' }}
            </p>
            <h2 class="text-lg font-black tracking-tight text-text">{{ titulo }}</h2>
          </div>
          <div class="flex items-center gap-2">
            <span
              v-if="aviso"
              class="px-2.5 py-1 rounded-full bg-success/15 text-success text-xs font-bold"
              role="status"
            >
              ✓ {{ aviso }}
            </span>
            <button
              type="button"
              tabindex="-1"
              @click="emit('cancelar')"
              class="p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-surface-muted transition-colors"
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>
        </header>

        <div class="min-h-0 flex-1 overflow-auto p-5">
          <slot />
        </div>

        <footer class="border-border flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3 bg-surface-muted/40">
          <p class="text-text-muted mr-auto text-[11px]">
            Enter avanza · flechas navegan · Ctrl ↵ guarda · Esc cancela
          </p>
          <button
            type="button"
            data-cancelar
            @click="emit('cancelar')"
            class="px-4 py-2 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold transition-colors"
          >
            {{ readonly ? 'Cerrar' : 'Cancelar' }}
          </button>
          <button
            v-if="!readonly"
            type="submit"
            data-allow-enter
            :disabled="ocupado || habilitado === false"
            class="px-4 py-2 rounded-lg bg-primary text-primary-fg hover:opacity-90 disabled:opacity-50 text-xs font-bold shadow-theme-xs transition-all"
          >
            {{ ocupado ? 'Guardando...' : aceptar ?? (esAlta ? 'Guardar' : 'Aceptar') }}
          </button>
        </footer>
      </form>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    show: boolean;
    titulo: string;
    esAlta: boolean;
    aviso?: string;
    ocupado?: boolean;
    ancho?: string;
    aceptar?: string;
    habilitado?: boolean;
    readonly?: boolean;
  }>(),
  {
    habilitado: undefined,
    readonly: false,
  },
);

const emit = defineEmits<{
  (e: 'guardar'): void;
  (e: 'cancelar'): void;
}>();

function teclas(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault();
    emit('cancelar');
  } else if (e.key === 'Enter' && e.ctrlKey && !props.readonly) {
    e.preventDefault();
    emit('guardar');
  }
}
</script>
