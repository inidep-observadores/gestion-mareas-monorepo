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
        :ocupada="!!calamar || !!block || modalMuestraAbierto || modalSubmuestraAbierto || !!aEliminar"
        :readonly="!esPropietario"
        @agregar="abrirFormMuestra(null)"
        @editar="abrirFormMuestra($event)"
        @eliminar="confirmarEliminar($event)"
      >
        <template #herramientas>
          <button
            v-if="arrastre && esPropietario"
            type="button"
            class="px-3 py-2 rounded-xl border border-border bg-surface-muted hover:bg-surface text-xs font-bold text-text transition-colors"
            title="Muestra biológica de calamar, ejemplar por ejemplar"
            @click="abrirCalamar(null)"
          >
            Muestra de calamar
          </button>
          <button
            v-if="poteras && esPropietario"
            type="button"
            class="px-3 py-2 rounded-xl border border-border bg-surface-muted hover:bg-surface text-xs font-bold text-text transition-colors"
            title="Tallas de los calamares de un block de producción"
            @click="abrirBlock(null)"
          >
            Muestreo de block
          </button>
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

    <FormBlock
      v-if="block"
      :key="block.muestra?.id ?? 'nuevo'"
      :lote="lote"
      :catalogos="catalogos"
      :muestra="block.muestra"
      :lance-id="block.lanceId"
      :es-propietario="esPropietario"
      @biologica="biologicaEnLugarDeBlock"
      @cerrar="cerrarFormulario"
      @actualizado="emit('actualizado')"
    />
    <FormMuestraCalamar
      v-if="calamar"
      :lote="lote"
      :catalogos="catalogos"
      :muestra="calamar.muestra"
      :lance-inicial-id="calamar.lanceId ?? lanceFiltro"
      :especie-id="calamar.especieId"
      :es-propietario="esPropietario"
      :campo-inicial="campoFoco"
      :registro-inicial="registroFoco"
      @otra-especie="aTallas"
      @cerrar="cerrarFormulario"
      @actualizado="emit('actualizado')"
    />

    <FormMuestra
      v-if="modalMuestraAbierto"
      :lote="lote"
      :catalogos="catalogos"
      :muestra="muestraEditando"
      :lance-inicial-id="propuesta?.lanceId ?? lanceFiltro"
      :especie-inicial-id="propuesta?.especieId"
      :es-propietario="esPropietario"
      :campo-inicial="campoFoco"
      @calamar="aCalamar"
      @cerrar="cerrarFormulario"
      @actualizado="emit('actualizado')"
    />

    <FormSubmuestra
      v-if="modalSubmuestraAbierto && seleccion"
      :lote="lote"
      :catalogos="catalogos"
      :muestra="seleccion"
      :ejemplares="ejemplaresSeleccion"
      :nro-lance="seleccion.nroLance"
      :es-propietario="esPropietario"
      :campo-inicial="campoFoco"
      :registro-inicial="registroFoco"
      @cerrar="cerrarFormulario"
      @actualizado="emit('actualizado')"
    />

    <DialogoEliminar :lote-id="lote.id" :registro="aEliminar" @cerrar="aEliminar = null" @eliminado="emit('actualizado')" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import SelectInput from '@/components/common/SelectInput.vue';
import { esCalamar } from '../domain';
import { resumenTallas } from '../domain/muestra';
import { ejemplaresDeMuestra } from '../obs-ui/lote-muestras';
import datosMareaService from '../services/datos-marea.service';
import { fmtFechaUI, fmtKg } from '../types/correccion.types';
import DialogoEliminar, { type RegistroAEliminar } from './DialogoEliminar.vue';
import HistogramaTallas from './HistogramaTallas.vue';
import { clasificacionesDe } from '../obs-ui/calamar';
import FormBlock from './obs/FormBlock.vue';
import FormMuestra from './obs/FormMuestra.vue';
import FormMuestraCalamar from './obs/FormMuestraCalamar.vue';
import FormSubmuestra from './obs/FormSubmuestra.vue';
import ListaOBS, { type ColumnaOBS } from './obs/ListaOBS.vue';

const props = defineProps<{
  lote: any;
  catalogos: any;
  esPropietario: boolean;
  muestraInicialId?: string | null;
  lanceFiltroInicial?: string | null;
  /** Registro señalado desde la validación: se abre su formulario con el cursor en el campo. */
  foco?: { tabla: string; registroId: string | null; campo: string | null } | null;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void; (e: 'foco-usado'): void }>();

const campoFoco = ref<string | null>(null);
const registroFoco = ref<string | null>(null);

const lanceFiltro = ref<string | null>(props.lanceFiltroInicial ?? null);
const muestraSeleccionadaId = ref<string | null>(null);
const modalMuestraAbierto = ref(false);
const muestraEditando = ref<any | null>(null);
const modalSubmuestraAbierto = ref(false);
const aEliminar = ref<RegistroAEliminar | null>(null);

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
  seleccion.value ? ejemplaresDeMuestra(props.lote, seleccion.value.id) : [],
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

// En un arrastrero conviven las muestras de tallas y las biológicas de calamar (ejemplar por ejemplar, en mm)
const arrastre = computed(() => props.lote.mareaDatos?.tipoArte === 'arrastre');
/** En poteras hay muestras biológicas de calamar y muestreos de blocks de producción. */
const poteras = computed(() => props.lote.mareaDatos?.tipoArte === 'poteras');
const block = ref<{ muestra: any | null; lanceId?: string | null } | null>(null);
function abrirBlock(m: any | null) {
  calamar.value = null;
  if (!clasificacionesDe(props.lote, props.catalogos).some((c) => c.producto !== 'REJO')) {
    toast.error('Para muestrear blocks, defina antes en Producción las clasificaciones de entero o vaina.');
    return;
  }
  block.value = { muestra: m, lanceId: lanceFiltro.value };
}
function biologicaEnLugarDeBlock() {
  block.value = null;
  calamar.value = { muestra: null, lanceId: lanceFiltro.value };
}
const calamar = ref<{ muestra: any | null; lanceId?: string | null; especieId?: string | null } | null>(null);
/** Lo que se lleva de un formulario al otro al cambiar de especie en un alta. */
const propuesta = ref<{ lanceId: string | null; especieId: string } | null>(null);

function deCalamar(m: any) {
  const especie = (props.catalogos.especies ?? []).find((e: any) => e.id === m.especieId);
  if (poteras.value) return m.origen !== 2;
  return arrastre.value && m.origen === 0 && m.cargaPorEjemplares && m.unidadTalla === 'mm' && esCalamar(String(especie?.codigoInidep ?? '').trim());
}
function abrirCalamar(m: any | null) {
  calamar.value = { muestra: m };
}
function aCalamar(lanceId: string | null, especieId: string) {
  modalMuestraAbierto.value = false;
  calamar.value = { muestra: null, lanceId, especieId };
}
function aTallas(lanceId: string, especieId: string) {
  calamar.value = null;
  propuesta.value = { lanceId: lanceId || null, especieId };
  muestraEditando.value = null;
  modalMuestraAbierto.value = true;
}

function abrirFormMuestra(m: any | null) {
  if (poteras.value && m?.origen === 2) return abrirBlock(m);
  if (m && deCalamar(m)) return abrirCalamar(m);
  if (poteras.value) {
    calamar.value = { muestra: null, lanceId: lanceFiltro.value };
    return;
  }
  propuesta.value = null;
  muestraEditando.value = m;
  modalMuestraAbierto.value = true;
}

function cerrarFormulario() {
  modalMuestraAbierto.value = false;
  modalSubmuestraAbierto.value = false;
  calamar.value = null;
  block.value = null;
  propuesta.value = null;
  campoFoco.value = null;
  registroFoco.value = null;
}

function confirmarEliminar(m: any) {
  aEliminar.value = { tabla: 'imp_muestras', id: m.id, etiqueta: `la muestra de ${m.especieVulgar} del lance ${m.nroLance}` };
}

onMounted(() => {
  const foco = props.foco;
  if (!foco) return;
  emit('foco-usado');
  const ejemplar = foco.tabla === 'imp_submuestras' ? (props.lote.submuestras ?? []).find((s: any) => s.id === foco.registroId) : null;
  const id = ejemplar?.muestraId ?? (foco.tabla === 'imp_muestras' ? foco.registroId : null);
  const muestra = (props.lote.muestras ?? []).find((m: any) => m.id === id);
  if (!muestra) return;
  muestraSeleccionadaId.value = muestra.id;
  campoFoco.value = foco.campo;
  if (ejemplar) {
    registroFoco.value = ejemplar.id;
    // El contenido gástrico solo está en la submuestra
    if (deCalamar(muestra) && !String(foco.campo).startsWith('contenido')) abrirCalamar(muestra);
    else modalSubmuestraAbierto.value = true;
  } else abrirFormMuestra(muestra);
});
</script>
