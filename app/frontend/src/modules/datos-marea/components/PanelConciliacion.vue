<template>
  <section class="bg-surface rounded-2xl border border-warning/40 shadow-theme-xs p-5 space-y-4" aria-labelledby="titulo-conciliacion">
    <header class="space-y-1">
      <h2 id="titulo-conciliacion" class="text-base font-black text-text">Conciliación de catálogos</h2>
      <p class="text-sm text-text-muted">
        Estos elementos vienen en la marea y no tienen equivalente en SIGMA. Indique a cuál corresponde cada uno: se aplicará a
        todos los datos de la marea y se recordará para las próximas. Hasta entonces la marea se puede ver, pero no corregir.
      </p>
    </header>

    <div v-if="cargando" class="py-6 flex justify-center" role="status" aria-label="Cargando">
      <div class="w-6 h-6 border-3 border-primary/20 border-t-primary rounded-full animate-spin"></div>
    </div>
    <div v-else-if="!conciliacion" class="flex flex-wrap items-center gap-3 text-sm text-error">
      No fue posible cargar los elementos pendientes.
      <button type="button" class="font-bold underline" @click="cargar">Reintentar</button>
    </div>

    <template v-else>
      <ul class="divide-y divide-border border-y border-border">
        <li v-for="p in conciliacion.pendientes" :key="claveDe(p)" class="py-3 grid gap-2 md:grid-cols-2 md:gap-6 md:items-center">
          <div>
            <span class="text-[10px] font-black uppercase tracking-widest text-text-muted">{{ NOMBRES[p.entidad] }}</span>
            <p class="text-sm font-bold text-text">{{ p.descripcion }}</p>
            <p class="text-xs text-text-muted">
              <template v-if="p.clave">Código {{ p.clave }} · </template>{{ p.usos === 1 ? '1 dato' : `${p.usos} datos` }} de la marea
            </p>
          </div>
          <SearchableSelect
            :model-value="elegidos[claveDe(p)] ?? null"
            :options="opciones[p.entidad] ?? []"
            :disabled="!puedeConciliar || guardando"
            placeholder="Buscar el equivalente en SIGMA..."
            @update:model-value="(v) => (elegidos[claveDe(p)] = v as string | null)"
          />
        </li>
      </ul>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs text-text-muted">
          <template v-if="puedeConciliar">{{ equivalencias.length }} de {{ conciliacion.pendientes.length }} elegidos</template>
          <template v-else>La marea está tomada por otro usuario o no admite cambios.</template>
        </p>
        <button
          type="button"
          :disabled="!puedeConciliar || guardando || !equivalencias.length"
          class="px-4 py-2 rounded-lg bg-primary text-primary-fg text-sm font-bold shadow-theme-xs hover:opacity-90 disabled:opacity-50"
          @click="guardar"
        >
          {{ guardando ? 'Aplicando...' : 'Aplicar equivalencias' }}
        </button>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { toast } from 'vue-sonner';
import SearchableSelect from '@/components/common/SearchableSelect.vue';
import datosMareaService from '../services/datos-marea.service';
import type { ConciliacionLote, EntidadCatalogo, EquivalenciaItem, PendienteConciliacion } from '../types/importacion.types';

const props = defineProps<{ loteId: string; puedeConciliar: boolean }>();
const emit = defineEmits<{ (e: 'conciliado'): void }>();

const NOMBRES: Record<EntidadCatalogo, string> = { especie: 'Especie', puerto: 'Puerto', arte: 'Arte de pesca', producto: 'Producto' };

const cargando = ref(true);
const guardando = ref(false);
const conciliacion = ref<ConciliacionLote | null>(null);
const elegidos = ref<Record<string, string | null>>({});

const claveDe = (p: PendienteConciliacion) => `${p.entidad}:${p.obsUuid}`;

const opciones = computed(() =>
  Object.fromEntries(
    Object.entries(conciliacion.value?.opciones ?? {}).map(([entidad, lista]) => [
      entidad,
      lista.map((o) => ({ value: o.id, label: o.etiqueta })),
    ]),
  ),
);
const equivalencias = computed<EquivalenciaItem[]>(() =>
  (conciliacion.value?.pendientes ?? []).flatMap((p) => {
    const sigmaId = elegidos.value[claveDe(p)];
    return sigmaId ? [{ entidad: p.entidad, obsUuid: p.obsUuid, sigmaId }] : [];
  }),
);

const mostrar = (datos: ConciliacionLote) => {
  conciliacion.value = datos;
  elegidos.value = Object.fromEntries(datos.pendientes.map((p) => [claveDe(p), elegidos.value[claveDe(p)] ?? p.sugeridoId]));
};

const cargar = async () => {
  cargando.value = true;
  try {
    mostrar(await datosMareaService.obtenerConciliacion(props.loteId));
  } catch {
    conciliacion.value = null;
  } finally {
    cargando.value = false;
  }
};

const guardar = async () => {
  guardando.value = true;
  try {
    const datos = await datosMareaService.conciliarCatalogos(props.loteId, equivalencias.value);
    mostrar(datos);
    toast.success(datos.pendientes.length ? 'Equivalencias aplicadas. Aún quedan elementos por conciliar.' : 'Catálogos conciliados. Ya puede corregir la marea.');
    emit('conciliado');
  } catch (error: any) {
    toast.error(error?.response?.data?.message || error?.message || 'No fue posible aplicar las equivalencias.');
  } finally {
    guardando.value = false;
  }
};

onMounted(cargar);
</script>
