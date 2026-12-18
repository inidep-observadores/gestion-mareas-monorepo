<template>
  <div class="space-y-3">
    <!-- Pestañas principales -->
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
      <div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="Vistas de consulta">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          role="tab"
          :aria-selected="view === tab.key"
          :class="[
            'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border transition-all',
            view === tab.key
              ? 'bg-primary text-white border-primary shadow-xs'
              : 'bg-surface text-text-muted border-border hover:text-text hover:bg-surface-muted/60',
          ]"
          @click="emit('update:view', tab.key)"
        >
          <span>{{ tab.label }}</span>
          <span
            :class="[
              'px-2 py-0.5 text-xs rounded-full font-bold',
              view === tab.key
                ? 'bg-white/20 text-white'
                : 'bg-surface-muted text-text-muted',
            ]"
          >
            {{ counts[tab.key] }}
          </span>
        </button>
      </div>

      <!-- Ordenamiento -->
      <div class="flex items-center gap-2">
        <label for="contactos-sort" class="text-xs font-semibold text-text-muted">
          Ordenar por:
        </label>
        <select
          id="contactos-sort"
          :value="sort"
          class="text-xs rounded-lg border border-border bg-surface text-text px-2.5 py-1.5 font-medium outline-none focus:border-primary"
          @change="emit('update:sort', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="option in sortOptions" :key="option" :value="option">
            {{ option }}
          </option>
        </select>
      </div>
    </div>

    <!-- Filtros contextuales según vista -->
    <div class="flex flex-wrap items-center gap-2.5">
      <template v-if="view === 'contactos'">
        <select
          :value="tipo"
          class="text-xs rounded-lg border border-border bg-surface text-text px-2.5 py-1.5 font-medium outline-none focus:border-primary"
          @change="emit('update:tipo', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Todos los tipos</option>
          <option v-for="opt in metadata?.filters.tipos ?? []" :key="opt" :value="opt">
            {{ opt }}
          </option>
        </select>

        <select
          :value="confianza"
          class="text-xs rounded-lg border border-border bg-surface text-text px-2.5 py-1.5 font-medium outline-none focus:border-primary"
          @change="emit('update:confianza', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Toda confianza</option>
          <option v-for="opt in metadata?.filters.confianzas ?? []" :key="opt" :value="opt">
            {{ opt }}
          </option>
        </select>

        <select
          :value="tipoDominio"
          class="text-xs rounded-lg border border-border bg-surface text-text px-2.5 py-1.5 font-medium outline-none focus:border-primary"
          @change="emit('update:tipoDominio', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Todos los dominios</option>
          <option v-for="opt in metadata?.filters.tiposDominio ?? []" :key="opt" :value="opt">
            {{ opt }}
          </option>
        </select>

        <label
          class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-xs font-medium text-text cursor-pointer select-none hover:bg-surface-muted/50"
        >
          <input
            type="checkbox"
            :checked="soloExt"
            class="rounded border-border text-primary focus:ring-primary"
            @change="emit('update:soloExt', ($event.target as HTMLInputElement).checked)"
          />
          <span>Sólo externos</span>
        </label>

        <label
          class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-xs font-medium text-text cursor-pointer select-none hover:bg-surface-muted/50"
        >
          <input
            type="checkbox"
            :checked="conTel"
            class="rounded border-border text-primary focus:ring-primary"
            @change="emit('update:conTel', ($event.target as HTMLInputElement).checked)"
          />
          <span>Con teléfono</span>
        </label>
      </template>

      <template v-else-if="view === 'buques'">
        <select
          :value="tipo"
          class="text-xs rounded-lg border border-border bg-surface text-text px-2.5 py-1.5 font-medium outline-none focus:border-primary"
          @change="emit('update:tipo', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Todos los tipos de buque</option>
          <option v-for="opt in metadata?.filters.buqueTipos ?? []" :key="opt" :value="opt">
            {{ opt }}
          </option>
        </select>

        <select
          :value="localidad"
          class="text-xs rounded-lg border border-border bg-surface text-text px-2.5 py-1.5 font-medium outline-none focus:border-primary"
          @change="emit('update:localidad', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Todos los puertos</option>
          <option v-for="opt in metadata?.filters.localidades ?? []" :key="opt" :value="opt">
            {{ opt }}
          </option>
        </select>

        <select
          :value="fuente"
          class="text-xs rounded-lg border border-border bg-surface text-text px-2.5 py-1.5 font-medium outline-none focus:border-primary"
          @change="emit('update:fuente', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Todas las fuentes</option>
          <option v-for="opt in metadata?.filters.fuentes ?? []" :key="opt" :value="opt">
            {{ opt }}
          </option>
        </select>

        <label
          class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-xs font-medium text-text cursor-pointer select-none hover:bg-surface-muted/50"
        >
          <input
            type="checkbox"
            :checked="conCorreos"
            class="rounded border-border text-primary focus:ring-primary"
            @change="emit('update:conCorreos', ($event.target as HTMLInputElement).checked)"
          />
          <span>Con menciones en correos</span>
        </label>

        <label
          class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-xs font-medium text-text cursor-pointer select-none hover:bg-surface-muted/50"
        >
          <input
            type="checkbox"
            :checked="noCoincide"
            class="rounded border-border text-primary focus:ring-primary"
            @change="emit('update:noCoincide', ($event.target as HTMLInputElement).checked)"
          />
          <span>Diferencias con padrón</span>
        </label>
      </template>

      <template v-else>
        <select
          :value="anio"
          class="text-xs rounded-lg border border-border bg-surface text-text px-2.5 py-1.5 font-medium outline-none focus:border-primary"
          @change="emit('update:anio', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Todos los años</option>
          <option v-for="opt in metadata?.filters.anios ?? []" :key="opt" :value="opt">
            {{ opt }}
          </option>
        </select>
      </template>

      <button
        v-if="hasActiveFilters"
        type="button"
        class="ml-auto text-xs font-semibold text-primary hover:underline px-2 py-1"
        @click="emit('reset')"
      >
        Restablecer filtros
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type {
  ContactosMetadataResponse,
  ContactosViewType,
  SearchCounts,
} from '../interfaces/contactos.interface';

interface Props {
  view: ContactosViewType;
  counts: SearchCounts;
  metadata: ContactosMetadataResponse | null;
  sort: string;
  sortOptions: string[];
  tipo: string;
  confianza: string;
  tipoDominio: string;
  localidad: string;
  fuente: string;
  anio: string;
  soloExt: boolean;
  conTel: boolean;
  conCorreos: boolean;
  noCoincide: boolean;
  hasActiveFilters: boolean;
}

defineProps<Props>();

const emit = defineEmits<{
  (e: 'update:view', value: ContactosViewType): void;
  (e: 'update:sort', value: string): void;
  (e: 'update:tipo', value: string): void;
  (e: 'update:confianza', value: string): void;
  (e: 'update:tipoDominio', value: string): void;
  (e: 'update:localidad', value: string): void;
  (e: 'update:fuente', value: string): void;
  (e: 'update:anio', value: string): void;
  (e: 'update:soloExt', value: boolean): void;
  (e: 'update:conTel', value: boolean): void;
  (e: 'update:conCorreos', value: boolean): void;
  (e: 'update:noCoincide', value: boolean): void;
  (e: 'reset'): void;
}>();

const tabs: Array<{ key: ContactosViewType; label: string }> = [
  { key: 'contactos', label: 'Contactos' },
  { key: 'buques', label: 'Buques' },
  { key: 'designaciones', label: 'Designaciones' },
];
</script>
