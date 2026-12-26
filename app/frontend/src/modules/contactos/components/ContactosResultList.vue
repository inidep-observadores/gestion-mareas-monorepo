<template>
  <div class="space-y-3">
    <div class="flex items-center justify-between text-xs text-text-muted px-1">
      <span>
        <template v-if="isLoading">Buscando registros...</template>
        <template v-else>
          Mostrando <strong class="text-text">{{ items.length }}</strong> de
          <strong class="text-text">{{ total }}</strong> registros
        </template>
      </span>
    </div>

    <!-- Estado cargando inicial -->
    <div
      v-if="isLoading"
      class="space-y-2.5"
    >
      <div
        v-for="n in 5"
        :key="n"
        class="h-24 rounded-xl border border-border bg-surface animate-pulse"
      />
    </div>

    <!-- Sin resultados -->
    <div
      v-else-if="items.length === 0"
      class="rounded-2xl border border-border bg-surface p-8 text-center space-y-2"
    >
      <p class="text-sm font-semibold text-text">
        No se encontraron resultados para su consulta.
      </p>
      <p class="text-xs text-text-muted">
        Intente con menos palabras o retire los filtros aplicados.
      </p>
    </div>

    <!-- Lista de resultados -->
    <div v-else class="space-y-2.5">
      <article
        v-for="item in items"
        :key="item.id"
        role="button"
        tabindex="0"
        :class="[
          'group rounded-xl border p-4 transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary',
          selectedId === item.id
            ? 'border-primary bg-primary/5 dark:bg-primary/10 shadow-xs'
            : 'border-border bg-surface hover:border-primary/40 hover:shadow-xs',
        ]"
        @click="emit('select', item.id)"
        @keydown.enter="emit('select', item.id)"
      >
        <!-- Vista Contactos -->
        <template v-if="view === 'contactos' && isContacto(item)">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-bold text-text truncate">
                  <HighlightedText :text="item.nombre || item.email" :terms="highlightTerms" />
                </h3>
                <span
                  v-if="item.tipo"
                  class="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-surface-muted text-text-muted border border-border"
                >
                  {{ item.tipo }}
                </span>
                <span
                  v-if="item.confianza"
                  :class="confianzaBadgeClass(item.confianza)"
                  class="px-2 py-0.5 text-[11px] font-semibold rounded-full"
                >
                  {{ item.confianza }}
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                <span class="font-mono text-primary">
                  <HighlightedText :text="item.email" :terms="highlightTerms" />
                </span>
                <span v-if="item.entidad">
                  · <HighlightedText :text="item.entidad" :terms="highlightTerms" />
                </span>
                <span v-if="item.rol">
                  · <HighlightedText :text="item.rol" :terms="highlightTerms" />
                </span>
              </div>

              <div
                v-if="item.buques"
                class="text-xs text-text-muted line-clamp-1"
              >
                <span class="font-semibold text-text/80">Buques:</span>
                <HighlightedText :text="item.buques" :terms="highlightTerms" />
              </div>

              <div
                v-if="item.telefonos"
                class="text-xs text-text-muted"
              >
                <span class="font-semibold text-text/80">Tel.:</span>
                <HighlightedText :text="item.telefonos" :terms="highlightTerms" />
              </div>
            </div>

            <div class="flex flex-col items-end gap-1.5 shrink-0">
              <div class="flex items-center gap-1.5">
                <span class="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-surface-muted text-text">
                  {{ item.total }} correos
                </span>
                <button
                  v-if="item.email"
                  type="button"
                  class="px-2 py-0.5 text-[11px] font-semibold rounded-md border border-border bg-surface hover:bg-surface-muted text-text-muted hover:text-text transition-colors"
                  title="Copiar correo electrónico"
                  @click.stop="emit('copy', item.email, 'Correo')"
                >
                  Copiar
                </button>
              </div>
              <span v-if="item.ultimo" class="text-[11px] text-text-muted">
                Último: {{ item.ultimo }}
              </span>
            </div>
          </div>
        </template>

        <!-- Vista Buques -->
        <template v-else-if="view === 'buques' && isBuque(item)">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-bold text-text">
                  <HighlightedText :text="item.buque" :terms="highlightTerms" />
                </h3>
                <span
                  v-if="item.matricula"
                  class="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-full bg-surface-muted text-text-muted border border-border"
                >
                  Mat. <HighlightedText :text="item.matricula" :terms="highlightTerms" />
                </span>
                <span
                  v-if="item.tipo"
                  class="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-primary/10 text-primary"
                >
                  {{ item.tipo }}
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                <span v-if="item.empresa">
                  <strong class="text-text/80">Armador:</strong>
                  <HighlightedText :text="item.empresa" :terms="highlightTerms" />
                </span>
                <span v-if="item.agencia">
                  · <strong class="text-text/80">Agencia:</strong>
                  <HighlightedText :text="item.agencia" :terms="highlightTerms" />
                </span>
                <span v-if="item.localidad">
                  · <HighlightedText :text="item.localidad" :terms="highlightTerms" />
                </span>
              </div>

              <div v-if="item.coincide" class="text-[11px] text-text-muted">
                {{ item.coincide }}
              </div>
            </div>

            <div class="flex flex-col items-end gap-1 shrink-0 text-right">
              <span class="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-surface-muted text-text">
                {{ item.menciones }} menciones
              </span>
              <span v-if="item.ultima" class="text-[11px] text-text-muted">
                Última: {{ item.ultima }}
              </span>
            </div>
          </div>
        </template>

        <!-- Vista Designaciones -->
        <template v-else-if="view === 'designaciones' && isDesignacion(item)">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-md bg-surface-muted text-text">
                  {{ item.fecha || 'Sin fecha' }}
                </span>
                <h3 class="text-sm font-bold text-text">
                  <HighlightedText :text="item.buque || 'Buque sin especificar'" :terms="highlightTerms" />
                </h3>
                <span v-if="item.observador" class="text-xs text-primary font-semibold">
                  · <HighlightedText :text="item.observador" :terms="highlightTerms" />
                </span>
              </div>

              <p v-if="item.asunto" class="text-xs text-text line-clamp-1">
                <HighlightedText :text="item.asunto" :terms="highlightTerms" />
              </p>

              <p v-if="item.para" class="text-[11px] text-text-muted line-clamp-1">
                <strong>Para:</strong> <HighlightedText :text="item.para" :terms="highlightTerms" />
              </p>
            </div>
          </div>
        </template>

        <!-- Coincidencias -->
        <div
          v-if="item.coincidencias.length > 0"
          class="mt-2 pt-2 border-t border-border/60 flex flex-wrap items-center gap-1.5"
        >
          <span class="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
            Coincide en:
          </span>
          <span
            v-for="field in item.coincidencias"
            :key="field"
            class="px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300"
          >
            {{ field }}
          </span>
        </div>
      </article>

      <!-- Botón cargar más -->
      <div v-if="hasMore" class="pt-2 flex justify-center">
        <button
          type="button"
          :disabled="isLoadingMore"
          class="px-5 py-2.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-muted text-text transition-colors disabled:opacity-50"
          @click="emit('load-more')"
        >
          {{ isLoadingMore ? 'Cargando más registros...' : 'Cargar más resultados' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import HighlightedText from './HighlightedText.vue';
import type {
  BuqueListItem,
  ContactoListItem,
  ContactosListItem,
  ContactosViewType,
  DesignacionListItem,
} from '../interfaces/contactos.interface';

interface Props {
  view: ContactosViewType;
  items: ContactosListItem[];
  total: number;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  selectedId?: string | null;
  highlightTerms: string[];
}

defineProps<Props>();

const emit = defineEmits<{
  (e: 'select', id: string): void;
  (e: 'load-more'): void;
  (e: 'copy', value: string, label?: string): void;
}>();

const isContacto = (item: ContactosListItem): item is ContactoListItem =>
  'email' in item;

const isBuque = (item: ContactosListItem): item is BuqueListItem =>
  'menciones' in item;

const isDesignacion = (item: ContactosListItem): item is DesignacionListItem =>
  'asunto' in item && 'observador' in item;

const confianzaBadgeClass = (confianza: string): string => {
  const lower = confianza.toLowerCase();
  if (lower.includes('alta')) {
    return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300';
  }
  if (lower.includes('media')) {
    return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300';
  }
  return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
};
</script>
