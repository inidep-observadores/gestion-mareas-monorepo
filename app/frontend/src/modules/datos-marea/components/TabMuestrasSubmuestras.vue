<template>
  <div class="flex h-[calc(100vh-19rem)] min-h-[540px] gap-4">
    <section
      v-if="sinLances"
      class="bg-surface rounded-2xl border border-border mx-auto h-fit max-w-xl p-6 text-center space-y-2"
    >
      <h2 class="text-lg font-black text-text">Muestras</h2>
      <p class="text-sm text-text-muted">
        Las muestras se toman de un lance. Cargue primero los lances en la pestaña <strong>Lances</strong>.
      </p>
    </section>

    <template v-else>
      <ListaOBS
        v-model:elegido="muestraSeleccionadaId"
        titulo="Muestras"
        :columnas="columnas"
        :filas="muestrasFiltradas"
        :vacio="
          lanceFiltro
            ? 'Este lance no tiene muestras. Cargue la primera con «Agregar» (tecla Ins).'
            : 'Todavía no hay muestras en esta marea. Cargue la primera con «Agregar» (tecla Ins).'
        "
        :ocupada="modalMuestraAbierto || modalSubmuestraAbierto || confirmEliminarAbierto"
        :readonly="!esPropietario"
        @agregar="abrirFormMuestra(null)"
        @editar="abrirFormMuestra($event)"
        @eliminar="confirmarEliminar($event)"
      >
        <template #herramientas>
          <div class="w-56">
            <SelectInput
              :model-value="lanceFiltro ?? ''"
              @update:model-value="(v) => (lanceFiltro = v || null)"
              :options="opcionesLanceFiltro"
            />
          </div>
        </template>
      </ListaOBS>

      <aside
        class="bg-surface rounded-2xl border border-border shadow-theme-xs w-80 shrink-0 space-y-4 overflow-auto p-4 hidden md:block"
        aria-label="Muestra elegida"
      >
        <template v-if="seleccion">
          <div>
            <p class="text-[10px] font-black uppercase tracking-widest text-text-muted">
              Lance {{ seleccion.nroLance }} · {{ seleccion.origenNombre }}
              <template v-if="seleccion.conEstadio"> · Con estadío</template>
            </p>
            <h3 class="text-base font-black text-text leading-snug mt-0.5">{{ seleccion.especieLabel }}</h3>
          </div>

          <dl class="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <dt class="text-[10px] font-bold uppercase text-text-muted">Peso</dt>
              <dd class="font-mono font-bold text-text">{{ seleccion.pesoMuestraG != null ? fmtKg(seleccion.pesoMuestraG) + ' kg' : '—' }}</dd>
            </div>
            <div>
              <dt class="text-[10px] font-bold uppercase text-text-muted">Ejemplares</dt>
              <dd class="font-mono font-bold text-text">{{ seleccion.ejemplares }}</dd>
            </div>
            <div v-if="seleccion.pesoBrutoG != null" class="col-span-2">
              <dt class="text-[10px] font-bold uppercase text-text-muted">Peso bruto</dt>
              <dd class="font-mono font-bold text-text">{{ fmtKg(seleccion.pesoBrutoG) }} kg</dd>
            </div>
            <template v-if="seleccion.pesoMachosG != null || seleccion.pesoHembrasG != null || seleccion.pesoDescartadoG != null">
              <div>
                <dt class="text-[10px] font-bold uppercase text-text-muted">Peso machos</dt>
                <dd class="font-mono font-bold text-text">{{ seleccion.pesoMachosG != null ? fmtKg(seleccion.pesoMachosG) + ' kg' : '—' }}</dd>
              </div>
              <div>
                <dt class="text-[10px] font-bold uppercase text-text-muted">Peso hembras</dt>
                <dd class="font-mono font-bold text-text">{{ seleccion.pesoHembrasG != null ? fmtKg(seleccion.pesoHembrasG) + ' kg' : '—' }}</dd>
              </div>
              <div class="col-span-2">
                <dt class="text-[10px] font-bold uppercase text-text-muted">Descartados</dt>
                <dd class="font-mono font-bold text-text">
                  {{ seleccion.pesoDescartadoG != null ? fmtKg(seleccion.pesoDescartadoG) + ' kg' : '—' }} · {{ seleccion.ejemplaresDescartados ?? '—' }} ej.
                </dd>
              </div>
            </template>
            <div class="col-span-2">
              <dt class="text-[10px] font-bold uppercase text-text-muted">Tallas</dt>
              <dd class="font-mono font-bold text-text">{{ seleccion.rangoTxt || '—' }}</dd>
            </div>
          </dl>

          <HistogramaTallas
            :frecuencias="seleccion.frecuencias"
            :intervalo-x10="seleccion.intervaloX10 || 10"
            :unidad="seleccion.unidadTalla || 'cm'"
            :por-sexo="seleccion.discriminaSexo"
          />

          <button
            v-if="seleccion.origen !== 1"
            type="button"
            @click="modalSubmuestraAbierto = true"
            class="w-full px-3 py-2 rounded-xl border border-border bg-surface-muted hover:bg-surface text-xs font-bold text-text transition-colors"
          >
            Submuestra<template v-if="seleccion.cantSubmuestra"> · {{ seleccion.cantSubmuestra }} ejemplares</template>
          </button>
        </template>
        <p v-else class="text-xs text-text-muted">Elija una muestra para ver su histograma.</p>
      </aside>
    </template>

    <FormMuestraModal
      :show="modalMuestraAbierto"
      :lote="lote"
      :catalogos="catalogos"
      :muestra="muestraEditando"
      :lance-inicial-id="lanceFiltro"
      :es-propietario="esPropietario"
      @cerrar="modalMuestraAbierto = false"
      @actualizado="emit('actualizado')"
    />

    <FormSubmuestraModal
      :show="modalSubmuestraAbierto"
      :lote-id="lote.id"
      :muestra="seleccion"
      :ejemplares="ejemplaresSeleccion"
      :nro-lance="seleccion?.nroLance ?? ''"
      :nombre-especie="seleccion?.especieLabel ?? ''"
      :codigo-especie="seleccion?.codigoInidep"
      :es-propietario="esPropietario"
      @cerrar="modalSubmuestraAbierto = false"
      @actualizado="emit('actualizado')"
    />

    <ConfirmationDialog
      :show="confirmEliminarAbierto"
      title="Eliminar Muestra"
      :message="`¿Confirma que desea eliminar la muestra del Lance #${muestraAEliminar?.nroLance ?? ''} (${muestraAEliminar?.especieLabel ?? ''}) con todas sus tallas y submuestras?`"
      confirmText="Eliminar"
      confirmButtonClass="bg-error hover:bg-error/90 shadow-error/20"
      @close="confirmEliminarAbierto = false"
      @confirm="ejecutarEliminar"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import SelectInput from '@/components/common/SelectInput.vue';
import { resumenTallas } from '../domain/muestra';
import datosMareaService from '../services/datos-marea.service';
import { fmtFechaUI, fmtKg } from '../types/correccion.types';
import HistogramaTallas from './HistogramaTallas.vue';
import FormMuestraModal from './obs/FormMuestraModal.vue';
import FormSubmuestraModal from './obs/FormSubmuestraModal.vue';
import ListaOBS, { type ColumnaOBS } from './obs/ListaOBS.vue';

const props = defineProps<{
  lote: any;
  catalogos: any;
  esPropietario: boolean;
  muestraInicialId?: string | null;
  lanceFiltroInicial?: string | null;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void }>();

const lanceFiltro = ref<string | null>(props.lanceFiltroInicial ?? null);
const muestraSeleccionadaId = ref<string | null>(null);
const modalMuestraAbierto = ref(false);
const muestraEditando = ref<any | null>(null);
const modalSubmuestraAbierto = ref(false);
const confirmEliminarAbierto = ref(false);
const muestraAEliminar = ref<any | null>(null);

watch(
  () => props.lanceFiltroInicial,
  (id) => {
    if (id !== undefined) lanceFiltro.value = id;
  },
);

watch(
  () => props.muestraInicialId,
  (id) => {
    if (id && (props.lote.muestras ?? []).some((m: any) => m.id === id)) {
      muestraSeleccionadaId.value = id;
    }
  },
  { immediate: true },
);

const sinLances = computed(() => !(props.lote.lances?.length > 0));

const opcionesLanceFiltro = computed(() => [
  { value: '', label: 'Todos los lances' },
  ...[...(props.lote.lances ?? [])]
    .sort((a: any, b: any) => Number(a.nroLance) - Number(b.nroLance))
    .map((l: any) => ({
      value: l.id,
      label: `Lance ${l.nroLance} · ${fmtFechaUI(l.fecha)}`,
    })),
]);

const ORIGEN_NOMBRE: Record<number, string> = {
  0: 'Captura',
  1: 'Descarte',
  2: 'Producción',
};

const muestrasEnriquecidas = computed(() => {
  const lancesMap = new Map<string, any>();
  for (const l of props.lote.lances ?? []) lancesMap.set(l.id, l);
  const especiesMap = new Map<string, any>();
  for (const e of props.catalogos.especies ?? []) especiesMap.set(e.id, e);
  const tallasPorMuestra = new Map<string, any[]>();
  for (const t of props.lote.detallesTalla ?? []) {
    const arr = tallasPorMuestra.get(t.muestraId) ?? [];
    arr.push(t);
    tallasPorMuestra.set(t.muestraId, arr);
  }
  const subPorMuestra = new Map<string, number>();
  for (const s of props.lote.submuestras ?? []) {
    subPorMuestra.set(s.muestraId, (subPorMuestra.get(s.muestraId) ?? 0) + 1);
  }

  return [...(props.lote.muestras ?? [])]
    .map((m: any) => {
      const lance = lancesMap.get(m.lanceId);
      const esp = especiesMap.get(m.especieId);
      const frecuencias = tallasPorMuestra.get(m.id) ?? [];
      const res = resumenTallas(frecuencias);
      const minimaX10 = frecuencias.length ? Math.min(...frecuencias.map((f: any) => Number(f.tallaX10))) : null;
      const maximaX10 = frecuencias.length ? Math.max(...frecuencias.map((f: any) => Number(f.tallaX10))) : null;
      const rangoTxt =
        minimaX10 != null && maximaX10 != null
          ? `${(minimaX10 / 10).toFixed(1)}–${(maximaX10 / 10).toFixed(1)} ${m.unidadTalla || 'cm'}`
          : '';
      const especieLabel = esp
        ? esp.nombreCientifico
          ? `${esp.nombreVulgar} (${esp.nombreCientifico})`
          : esp.nombreVulgar
        : 'Sin especie';
      return {
        ...m,
        nroLance: lance?.nroLance ?? 999999,
        fecha: lance?.fecha ?? null,
        especieVulgar: esp?.nombreVulgar ?? 'Sin especie',
        especieLabel,
        codigoInidep: esp?.codigoInidep,
        origenNombre: ORIGEN_NOMBRE[m.origen] ?? String(m.origen),
        tipoTxt: m.conEstadio ? 'Con estadío' : m.discriminaSexo ? 'Talla y sexo' : 'Sólo talla',
        frecuencias,
        ejemplares: res.ejemplares,
        rangoTxt,
        cantSubmuestra: subPorMuestra.get(m.id) ?? 0,
      };
    })
    .sort((a: any, b: any) => {
      if (Number(a.nroLance) !== Number(b.nroLance)) return Number(a.nroLance) - Number(b.nroLance);
      const cmp = a.especieVulgar.localeCompare(b.especieVulgar, 'es', { sensitivity: 'base' });
      if (cmp !== 0) return cmp;
      return Number(a.numeroOrden ?? 0) - Number(b.numeroOrden ?? 0);
    });
});

const muestrasFiltradas = computed(() =>
  lanceFiltro.value
    ? muestrasEnriquecidas.value.filter((m: any) => m.lanceId === lanceFiltro.value)
    : muestrasEnriquecidas.value,
);

const seleccion = computed(() =>
  muestrasEnriquecidas.value.find((m: any) => m.id === muestraSeleccionadaId.value) ?? null,
);

const ejemplaresSeleccion = computed(() =>
  seleccion.value ? (props.lote.submuestras ?? []).filter((s: any) => s.muestraId === seleccion.value.id) : [],
);

const columnas: ColumnaOBS<any>[] = [
  { titulo: 'Lance', valor: (m) => (m.nroLance === 999999 ? '?' : m.nroLance), numerica: true },
  { titulo: 'Fecha', valor: (m) => fmtFechaUI(m.fecha) },
  { titulo: 'Especie', valor: (m) => m.especieLabel, clase: 'max-w-56 truncate' },
  { titulo: 'Origen', valor: (m) => m.origenNombre },
  { titulo: 'Tipo', valor: (m) => m.tipoTxt },
  { titulo: 'Peso kg', valor: (m) => (m.pesoMuestraG != null ? fmtKg(m.pesoMuestraG) : ''), numerica: true },
  { titulo: 'Ejemplares', valor: (m) => m.ejemplares, numerica: true },
  { titulo: 'Tallas', valor: (m) => m.rangoTxt },
  { titulo: 'Subm.', valor: (m) => m.cantSubmuestra || '', numerica: true },
];

function abrirFormMuestra(m: any | null) {
  muestraEditando.value = m;
  modalMuestraAbierto.value = true;
}

function confirmarEliminar(m: any) {
  muestraAEliminar.value = m;
  confirmEliminarAbierto.value = true;
}

async function ejecutarEliminar() {
  const m = muestraAEliminar.value;
  confirmEliminarAbierto.value = false;
  muestraAEliminar.value = null;
  if (!m) return;
  try {
    await datosMareaService.eliminarRegistro(props.lote.id, 'imp_muestras', m.id);
    toast.success('Muestra eliminada.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo eliminar.');
  }
}
</script>
