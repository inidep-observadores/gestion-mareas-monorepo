<template>
  <AdminLayout>
    <div class="space-y-6">
      <!-- Encabezado -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-text tracking-tight">
            Gestión de Contactos
          </h1>
          <p class="text-sm text-text-muted mt-0.5">
            Consulte contactos históricos de empresas, agencias marítimas, buques y designaciones.
          </p>
        </div>

        <div
          v-if="metadata?.generado"
          class="text-xs text-text-muted bg-surface border border-border rounded-xl px-3 py-2 self-start sm:self-auto"
        >
          Base histórica consolidada: <strong class="text-text">{{ metadata.generado }}</strong>
        </div>
      </div>

      <!-- Buscador y Filtros -->
      <section class="rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-xs space-y-4">
        <ContactosSearchBar
          v-model="query"
          @clear="clearAll"
        />

        <ContactosFiltersBar
          :view="view"
          :counts="counts"
          :metadata="metadata"
          :sort="sort"
          :sort-options="sortOptions"
          :tipo="tipo"
          :confianza="confianza"
          :tipo-dominio="tipoDominio"
          :localidad="localidad"
          :fuente="fuente"
          :anio="anio"
          :solo-ext="soloExt"
          :con-tel="conTel"
          :con-correos="conCorreos"
          :no-coincide="noCoincide"
          :has-active-filters="hasActiveFilters"
          @update:view="switchView"
          @update:sort="sort = $event"
          @update:tipo="tipo = $event"
          @update:confianza="confianza = $event"
          @update:tipo-dominio="tipoDominio = $event"
          @update:localidad="localidad = $event"
          @update:fuente="fuente = $event"
          @update:anio="anio = $event"
          @update:solo-ext="soloExt = $event"
          @update:con-tel="conTel = $event"
          @update:con-correos="conCorreos = $event"
          @update:no-coincide="noCoincide = $event"
          @reset="clearAll"
        />
      </section>

      <!-- Maestro - Detalle -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-7 xl:col-span-7">
          <ContactosResultList
            :view="view"
            :items="items"
            :total="total"
            :has-more="hasMore"
            :is-loading="isLoading"
            :is-loading-more="isLoadingMore"
            :selected-id="selectedRef?.id ?? null"
            :highlight-terms="highlightTerms"
            @select="(id) => openDetail(view, id)"
            @load-more="loadMore"
            @copy="copyText"
          />
        </div>

        <div class="lg:col-span-5 xl:col-span-5">
          <ContactoDetailPanel
            :view="selectedRef?.view ?? view"
            :detalle="detalle"
            :is-loading="isLoadingDetalle"
            :has-selection="Boolean(selectedRef)"
            @close="closeDetail"
            @copy="copyText"
            @open-detail="openDetail"
            @jump-search="jumpToSearch"
          />
        </div>
      </div>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import AdminLayout from '@/components/layout/AdminLayout.vue';
import ContactosSearchBar from '../components/ContactosSearchBar.vue';
import ContactosFiltersBar from '../components/ContactosFiltersBar.vue';
import ContactosResultList from '../components/ContactosResultList.vue';
import ContactoDetailPanel from '../components/ContactoDetailPanel.vue';
import { useContactosSearch } from '../composables/useContactosSearch';

const {
  metadata,
  view,
  query,
  tipo,
  confianza,
  tipoDominio,
  localidad,
  fuente,
  anio,
  soloExt,
  conTel,
  conCorreos,
  noCoincide,
  sort,
  sortOptions,
  items,
  total,
  hasMore,
  counts,
  isLoading,
  isLoadingMore,
  selectedRef,
  detalle,
  isLoadingDetalle,
  highlightTerms,
  hasActiveFilters,
  switchView,
  clearAll,
  loadMore,
  openDetail,
  closeDetail,
  jumpToSearch,
  copyText,
} = useContactosSearch();
</script>
