<template>
  <div class="space-y-5">
    <!-- Ficha resumen de la marea (estilo Mareas.vue OBS 2026) -->
    <section class="bg-surface rounded-2xl border border-border shadow-theme-xs p-5">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="text-[10px] font-black uppercase tracking-widest text-text-muted">Marea en corrección</p>
          <h2 class="text-xl font-black tracking-tight text-text mt-0.5">
            {{ lote.mareaDatos?.numeroInidep ?? '—' }}/{{ lote.mareaDatos?.anioInidep ?? '—' }}
            <span v-if="lote.marea?.buque?.nombreBuque" class="text-text-muted font-bold">
              · {{ lote.marea.buque.nombreBuque }}
            </span>
          </h2>
        </div>
        <button
          v-if="esPropietario"
          type="button"
          @click="modalMareaAbierto = true"
          class="px-3.5 py-2 rounded-lg border border-border bg-surface-muted hover:bg-surface text-xs font-bold text-text transition-colors"
        >
          Editar marea
        </button>
      </div>

      <dl class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 mt-4 text-xs">
        <div>
          <dt class="text-[10px] font-bold uppercase text-text-muted">Tipo de marea</dt>
          <dd class="font-bold text-text mt-0.5 capitalize">{{ lote.mareaDatos?.tipoArte || '—' }}</dd>
        </div>
        <div>
          <dt class="text-[10px] font-bold uppercase text-text-muted">Tipo de buque</dt>
          <dd class="font-bold text-text mt-0.5 capitalize">{{ lote.mareaDatos?.tipoBuque || '—' }}</dd>
        </div>
        <div>
          <dt class="text-[10px] font-bold uppercase text-text-muted">Observador</dt>
          <dd class="font-semibold text-text mt-0.5 truncate">{{ lote.mareaDatos?.observador || '—' }}</dd>
        </div>
        <div>
          <dt class="text-[10px] font-bold uppercase text-text-muted">Inicio</dt>
          <dd class="font-mono font-semibold text-text mt-0.5">{{ fmtFechaUI(lote.mareaDatos?.fechaInicio) || '—' }}</dd>
        </div>
        <div>
          <dt class="text-[10px] font-bold uppercase text-text-muted">Fin</dt>
          <dd class="font-mono font-semibold text-text mt-0.5">{{ fmtFechaUI(lote.mareaDatos?.fechaFin) || '—' }}</dd>
        </div>
        <div>
          <dt class="text-[10px] font-bold uppercase text-text-muted">Artes</dt>
          <dd class="font-semibold text-text mt-0.5 truncate" :title="artesResumen">{{ artesResumen || '—' }}</dd>
        </div>
      </dl>
    </section>

    <!-- Listas de Etapas y Redes/Palangres -->
    <div class="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div class="xl:col-span-7 flex min-h-[340px]">
        <ListaOBS
          v-model:elegido="etapaSeleccionadaId"
          titulo="Etapas"
          :columnas="columnasEtapas"
          :filas="etapasEnriquecidas"
          vacio="Sin etapas registradas en la marea."
          :ocupada="modalEtapaAbierto || !!confirmEliminar"
          :readonly="!esPropietario"
          @agregar="abrirNuevaEtapa"
          @editar="abrirEditarEtapa($event)"
          @eliminar="pedirEliminar('imp_etapas_observadas', $event.id, `la etapa #${$event.numero}`)"
        />
      </div>

      <div class="xl:col-span-5 flex min-h-[340px]">
        <ListaOBS
          v-if="!esPalangre"
          v-model:elegido="redSeleccionadaId"
          titulo="Redes de arrastre"
          :columnas="columnasRedes"
          :filas="lote.redes ?? []"
          vacio="Sin redes registradas en la marea."
          :ocupada="modalRedAbierto || !!confirmEliminar"
          :readonly="!esPropietario"
          @agregar="abrirNuevaRed"
          @editar="abrirEditarRed($event)"
          @eliminar="pedirEliminar('imp_redes', $event.id, `la red «${$event.nombre}»`)"
        />
        <ListaOBS
          v-else
          v-model:elegido="palangreSeleccionadoId"
          titulo="Palangres"
          :columnas="columnasPalangres"
          :filas="lote.palangres ?? []"
          vacio="Sin palangres registrados en la marea."
          :ocupada="modalPalangreAbierto || !!confirmEliminar"
          :readonly="!esPropietario"
          @agregar="abrirNuevoPalangre"
          @editar="abrirEditarPalangre($event)"
          @eliminar="pedirEliminar('imp_palangres', $event.id, `el palangre «${$event.nombre}»`)"
        />
      </div>
    </div>

    <!-- Modal Editar Marea (FormMarea OBS 2026) -->
    <VentanaOBS
      :show="modalMareaAbierto"
      titulo="Datos de la Marea"
      :es-alta="false"
      :ocupado="guardando"
      :readonly="!esPropietario"
      ancho="max-w-3xl"
      @guardar="guardarMarea"
      @cancelar="modalMareaAbierto = false"
    >
      <div class="space-y-4">
        <fieldset class="space-y-3">
          <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
            Identificación
          </legend>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Número INIDEP</label>
              <input v-model.number="formMarea.numeroInidep" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Año</label>
              <input v-model.number="formMarea.anioInidep" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Observador</label>
              <input v-model="formMarea.observador" type="text" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Tipo de buque</label>
              <SelectInput
                :model-value="formMarea.tipoBuque"
                @update:model-value="(v) => (formMarea.tipoBuque = v)"
                :options="opcionesTipoBuque"
              />
            </div>
          </div>
        </fieldset>

        <fieldset class="space-y-3">
          <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
            Arte de pesca
          </legend>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Tipo de marea</label>
              <SelectInput
                :model-value="formMarea.tipoArte"
                @update:model-value="(v) => alCambiarTipoArte(v)"
                :options="opcionesTipoArte"
              />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-text-muted mb-1.5">Artes que usa</label>
              <div class="flex flex-wrap gap-x-5 gap-y-2 pt-1">
                <label
                  v-for="a in artesDisponibles"
                  :key="a.id"
                  class="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-text"
                >
                  <input
                    type="checkbox"
                    :value="a.id"
                    v-model="formMarea.artesIds"
                    class="w-4 h-4 rounded border-border text-primary focus:ring-primary"
                  />
                  <span>{{ a.nombre }}</span>
                </label>
              </div>
            </div>
          </div>
        </fieldset>

        <fieldset class="space-y-3">
          <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
            Fechas
          </legend>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Inicio</label>
              <DatePicker v-model="formMarea.fechaInicio" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Fin</label>
              <DatePicker v-model="formMarea.fechaFin" />
            </div>
          </div>
        </fieldset>

        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Comentarios</label>
          <textarea
            v-model="formMarea.comentarios"
            rows="2"
            class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary"
          />
        </div>
      </div>
    </VentanaOBS>

    <!-- Modal Etapa (FormEtapa OBS 2026) -->
    <VentanaOBS
      :show="modalEtapaAbierto"
      :titulo="etapaEditId ? `Etapa #${formEtapa.numero}` : 'Nueva etapa'"
      :es-alta="!etapaEditId"
      :ocupado="guardando"
      :readonly="!esPropietario"
      ancho="max-w-xl"
      @guardar="guardarEtapa"
      @cancelar="modalEtapaAbierto = false"
    >
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Número de etapa</label>
          <input v-model.number="formEtapa.numero" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Especie objetivo</label>
          <SearchableSelect v-model="formEtapa.especieObjetivoId" :options="opcionesEspecies" placeholder="Seleccione especie..." />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Fecha zarpada</label>
          <DatePicker v-model="formEtapa.fechaZarpada" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Hora zarpada</label>
          <TimePicker v-model="formEtapa.horaZarpadaStr" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-[11px] font-bold text-text-muted mb-1">Puerto zarpada</label>
          <SearchableSelect v-model="formEtapa.puertoZarpadaId" :options="opcionesPuertos" placeholder="Seleccione puerto..." />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Fecha arribo</label>
          <DatePicker v-model="formEtapa.fechaArribo" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Hora arribo</label>
          <TimePicker v-model="formEtapa.horaArriboStr" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-[11px] font-bold text-text-muted mb-1">Puerto arribo</label>
          <SearchableSelect v-model="formEtapa.puertoArriboId" :options="opcionesPuertos" placeholder="Seleccione puerto..." />
        </div>
      </div>
    </VentanaOBS>

    <!-- Modal Red (FormRed OBS 2026) -->
    <VentanaOBS
      :show="modalRedAbierto"
      :titulo="redEditId ? `Red: ${formRed.nombre}` : 'Nueva red'"
      :es-alta="!redEditId"
      :ocupado="guardando"
      :readonly="!esPropietario"
      ancho="max-w-lg"
      @guardar="guardarRed"
      @cancelar="modalRedAbierto = false"
    >
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="sm:col-span-2">
          <label class="block text-[11px] font-bold text-text-muted mb-1">Nombre</label>
          <input v-model="formRed.nombre" type="text" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Arte asociado</label>
          <SelectInput
            :model-value="formRed.arteId"
            @update:model-value="(v) => (formRed.arteId = v)"
            :options="artesDisponibles.map((a: any) => ({ value: a.id, label: a.nombre }))"
          />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Malla copo (mm)</label>
          <input v-model.number="formRed.mallaCopoMm" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Abertura vertical (m)</label>
          <input v-model.number="formRed.aberturaVerticalM" type="number" step="0.1" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Entre alas (m)</label>
          <input v-model.number="formRed.distanciaAlasM" type="number" step="0.1" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
        </div>
      </div>
    </VentanaOBS>

    <!-- Modal Palangre (FormPalangre OBS 2026) -->
    <VentanaOBS
      :show="modalPalangreAbierto"
      :titulo="palangreEditId ? `Palangre: ${formPalangre.nombre}` : 'Nuevo palangre'"
      :es-alta="!palangreEditId"
      :ocupado="guardando"
      :readonly="!esPropietario"
      ancho="max-w-lg"
      @guardar="guardarPalangre"
      @cancelar="modalPalangreAbierto = false"
    >
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="sm:col-span-2">
          <label class="block text-[11px] font-bold text-text-muted mb-1">Nombre</label>
          <input v-model="formPalangre.nombre" type="text" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Largo por tramo (m)</label>
          <input v-model.number="formPalangre.largoTramoM" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Anzuelos por tramo</label>
          <input v-model.number="formPalangre.anzuelosPorTramo" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
        </div>
      </div>
    </VentanaOBS>

    <ConfirmationDialog
      :show="!!confirmEliminar"
      title="Confirmar eliminación"
      :message="`¿Confirma que desea eliminar ${confirmEliminar?.etiqueta ?? ''}?`"
      confirmText="Eliminar"
      confirmButtonClass="bg-error hover:bg-error/90 shadow-error/20"
      @close="confirmEliminar = null"
      @confirm="ejecutarEliminar"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import DatePicker from '@/components/common/DatePicker.vue';
import SearchableSelect from '@/components/common/SearchableSelect.vue';
import SelectInput from '@/components/common/SelectInput.vue';
import TimePicker from '@/components/common/TimePicker.vue';
import datosMareaService from '../services/datos-marea.service';
import { fmtFecha, fmtFechaUI, fmtHora, parseHora } from '../types/correccion.types';
import ListaOBS, { type ColumnaOBS } from './obs/ListaOBS.vue';
import VentanaOBS from './obs/VentanaOBS.vue';

const props = defineProps<{
  lote: any;
  catalogos: any;
  esPropietario: boolean;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void }>();

const guardando = ref(false);
const etapaSeleccionadaId = ref<string | null>(null);
const redSeleccionadaId = ref<string | null>(null);
const palangreSeleccionadoId = ref<string | null>(null);

const modalMareaAbierto = ref(false);
const modalEtapaAbierto = ref(false);
const etapaEditId = ref<string | null>(null);
const modalRedAbierto = ref(false);
const redEditId = ref<string | null>(null);
const modalPalangreAbierto = ref(false);
const palangreEditId = ref<string | null>(null);
const confirmEliminar = ref<{ tabla: string; id: string; etiqueta: string } | null>(null);

const opcionesTipoBuque = [
  { value: 'fresquero', label: 'Fresquero' },
  { value: 'congelador', label: 'Congelador' },
];
const opcionesTipoArte = [
  { value: 'arrastre', label: 'Arrastre' },
  { value: 'palangre', label: 'Palangre' },
  { value: 'poteras', label: 'Poteras' },
];

const formMarea = reactive({
  numeroInidep: 0,
  anioInidep: 2026,
  observador: '',
  tipoArte: 'arrastre',
  tipoBuque: 'fresquero',
  artesIds: [] as string[],
  fechaInicio: null as string | null,
  fechaFin: null as string | null,
  comentarios: '',
});

const formEtapa = reactive({
  numero: 1,
  especieObjetivoId: null as string | null,
  fechaZarpada: null as string | null,
  horaZarpadaStr: '08:00',
  puertoZarpadaId: null as string | null,
  fechaArribo: null as string | null,
  horaArriboStr: '18:00',
  puertoArriboId: null as string | null,
});

const formRed = reactive({
  nombre: '',
  arteId: '',
  mallaCopoMm: null as number | null,
  aberturaVerticalM: null as number | null,
  distanciaAlasM: null as number | null,
});

const formPalangre = reactive({
  nombre: '',
  largoTramoM: null as number | null,
  anzuelosPorTramo: null as number | null,
});

const esPalangre = computed(() => props.lote.mareaDatos?.tipoArte === 'palangre');

const artesResumen = computed(() => {
  const ids = new Set((props.lote.artes ?? []).map((a: any) => a.arteId));
  return (props.catalogos.artes ?? [])
    .filter((a: any) => ids.has(a.id))
    .map((a: any) => a.nombre)
    .join(', ');
});

const opcionesPuertos = computed(() =>
  (props.catalogos.puertos ?? []).map((p: any) => ({ value: p.id, label: p.nombre })),
);
const opcionesEspecies = computed(() =>
  (props.catalogos.especies ?? []).map((e: any) => ({
    value: e.id,
    label: e.nombreCientifico ? `${e.nombreVulgar} (${e.nombreCientifico})` : e.nombreVulgar,
  })),
);

function artesDelTipo(tipo: string) {
  const todas = props.catalogos.artes ?? [];
  return todas.filter((a: any) => {
    if (a.tipoObs) return a.tipoObs === tipo;
    const nom = (a.nombre || '').toLowerCase();
    if (tipo === 'palangre') return nom.includes('palangre');
    if (tipo === 'poteras') return nom.includes('potera');
    return nom.includes('arrastre') || nom.includes('tangon') || nom.includes('pelág') || nom.includes('pelag');
  });
}

const artesDisponibles = computed(() => artesDelTipo(formMarea.tipoArte));

function alCambiarTipoArte(nuevoTipo: string) {
  formMarea.tipoArte = nuevoTipo;
  const permitidas = artesDelTipo(nuevoTipo).map((a: any) => a.id);
  const conservadas = formMarea.artesIds.filter((id) => permitidas.includes(id));
  if (conservadas.length > 0) {
    formMarea.artesIds = conservadas;
  } else if (permitidas.length >= 1) {
    formMarea.artesIds = [permitidas[0]];
  } else {
    formMarea.artesIds = [];
  }
}

watch(
  () => props.lote,
  (lote) => {
    const md = lote.mareaDatos;
    if (md) {
      formMarea.numeroInidep = md.numeroInidep;
      formMarea.anioInidep = md.anioInidep;
      formMarea.observador = md.observador ?? '';
      formMarea.tipoArte = md.tipoArte ?? 'arrastre';
      formMarea.tipoBuque = md.tipoBuque ?? 'fresquero';
      formMarea.fechaInicio = fmtFecha(md.fechaInicio);
      formMarea.fechaFin = fmtFecha(md.fechaFin);
      formMarea.comentarios = md.comentarios ?? '';
    }
    const permitidas = artesDelTipo(formMarea.tipoArte).map((a: any) => a.id);
    const actuales = (lote.artes ?? []).map((a: any) => a.arteId).filter((id: string) => permitidas.includes(id));
    formMarea.artesIds = actuales.length > 0 ? actuales : permitidas.slice(0, 1);
  },
  { immediate: true },
);

const etapasEnriquecidas = computed(() => {
  const puertosMap = new Map<string, string>();
  for (const p of props.catalogos.puertos ?? []) puertosMap.set(p.id, p.nombre);
  const especiesMap = new Map<string, string>();
  for (const e of props.catalogos.especies ?? []) especiesMap.set(e.id, e.nombreVulgar);

  return [...(props.lote.etapas ?? [])]
    .sort((a: any, b: any) => Number(a.numero) - Number(b.numero))
    .map((e: any) => ({
      ...e,
      zarpadaTxt: fmtFechaUI(e.fechaZarpada),
      arriboTxt: fmtFechaUI(e.fechaArribo),
      puertosTxt: `${puertosMap.get(e.puertoZarpadaId) ?? '—'} → ${puertosMap.get(e.puertoArriboId) ?? '—'}`,
      especieObjTxt: especiesMap.get(e.especieObjetivoId) ?? '—',
    }));
});

const columnasEtapas: ColumnaOBS<any>[] = [
  { titulo: 'Nº', valor: (e) => e.numero, numerica: true },
  { titulo: 'Zarpada', valor: (e) => e.zarpadaTxt },
  { titulo: 'Arribo', valor: (e) => e.arriboTxt },
  { titulo: 'Puertos', valor: (e) => e.puertosTxt, clase: 'max-w-44 truncate' },
  { titulo: 'Especie obj.', valor: (e) => e.especieObjTxt, clase: 'max-w-36 truncate' },
];

const columnasRedes: ColumnaOBS<any>[] = [
  { titulo: 'Nombre', valor: (r) => r.nombre, clase: 'max-w-36 truncate' },
  { titulo: 'Malla (mm)', valor: (r) => r.mallaCopoMm ?? '', numerica: true },
  { titulo: 'Abert. (m)', valor: (r) => (r.aberturaVerticalX10 != null ? (r.aberturaVerticalX10 / 10).toFixed(1) : ''), numerica: true },
];

const columnasPalangres: ColumnaOBS<any>[] = [
  { titulo: 'Nombre', valor: (p) => p.nombre, clase: 'max-w-36 truncate' },
  { titulo: 'Tramo (m)', valor: (p) => p.largoTramoM ?? '', numerica: true },
  { titulo: 'Anzuelos', valor: (p) => p.anzuelosPorTramo ?? '', numerica: true },
];

async function guardarMarea() {
  if (!formMarea.artesIds.length) {
    toast.error('Seleccione al menos un arte de pesca.');
    return;
  }
  guardando.value = true;
  try {
    await datosMareaService.actualizarRegistro(props.lote.id, 'imp_mareas_datos', props.lote.id, {
      numeroInidep: formMarea.numeroInidep,
      anioInidep: formMarea.anioInidep,
      observador: formMarea.observador || null,
      tipoArte: formMarea.tipoArte,
      tipoBuque: formMarea.tipoBuque,
      artesIds: formMarea.artesIds,
      fechaInicio: fmtFecha(formMarea.fechaInicio) || null,
      fechaFin: fmtFecha(formMarea.fechaFin) || null,
      comentarios: formMarea.comentarios || null,
    });
    modalMareaAbierto.value = false;
    toast.success('Datos de marea actualizados.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo actualizar.');
  } finally {
    guardando.value = false;
  }
}

function abrirNuevaEtapa() {
  etapaEditId.value = null;
  formEtapa.numero = (props.lote.etapas?.length ?? 0) + 1;
  formEtapa.especieObjetivoId = props.catalogos.especies?.[0]?.id ?? null;
  formEtapa.fechaZarpada = fmtFecha(props.lote.mareaDatos?.fechaInicio);
  formEtapa.horaZarpadaStr = '08:00';
  formEtapa.puertoZarpadaId = props.catalogos.puertos?.[0]?.id ?? null;
  formEtapa.fechaArribo = null;
  formEtapa.horaArriboStr = '18:00';
  formEtapa.puertoArriboId = props.catalogos.puertos?.[0]?.id ?? null;
  modalEtapaAbierto.value = true;
}

function abrirEditarEtapa(et: any) {
  etapaEditId.value = et.id;
  formEtapa.numero = et.numero;
  formEtapa.especieObjetivoId = et.especieObjetivoId ?? null;
  formEtapa.fechaZarpada = fmtFecha(et.fechaZarpada);
  formEtapa.horaZarpadaStr = fmtHora(et.horaZarpada) || '08:00';
  formEtapa.puertoZarpadaId = et.puertoZarpadaId;
  formEtapa.fechaArribo = fmtFecha(et.fechaArribo);
  formEtapa.horaArriboStr = fmtHora(et.horaArribo) || '18:00';
  formEtapa.puertoArriboId = et.puertoArriboId;
  modalEtapaAbierto.value = true;
}

async function guardarEtapa() {
  guardando.value = true;
  const payload = {
    numero: formEtapa.numero,
    especieObjetivoId: formEtapa.especieObjetivoId,
    fechaZarpada: fmtFecha(formEtapa.fechaZarpada),
    horaZarpada: parseHora(formEtapa.horaZarpadaStr),
    puertoZarpadaId: formEtapa.puertoZarpadaId,
    fechaArribo: fmtFecha(formEtapa.fechaArribo) || null,
    horaArribo: parseHora(formEtapa.horaArriboStr),
    puertoArriboId: formEtapa.puertoArriboId,
  };
  try {
    if (etapaEditId.value) {
      await datosMareaService.actualizarRegistro(props.lote.id, 'imp_etapas_observadas', etapaEditId.value, payload);
      toast.success('Etapa actualizada.');
    } else {
      await datosMareaService.crearRegistro(props.lote.id, 'imp_etapas_observadas', payload);
      toast.success('Etapa agregada.');
    }
    modalEtapaAbierto.value = false;
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar la etapa.');
  } finally {
    guardando.value = false;
  }
}

function abrirNuevaRed() {
  redEditId.value = null;
  formRed.nombre = '';
  formRed.arteId = artesDisponibles.value[0]?.id ?? '';
  formRed.mallaCopoMm = null;
  formRed.aberturaVerticalM = null;
  formRed.distanciaAlasM = null;
  modalRedAbierto.value = true;
}

function abrirEditarRed(r: any) {
  redEditId.value = r.id;
  formRed.nombre = r.nombre ?? '';
  formRed.arteId = r.arteId ?? '';
  formRed.mallaCopoMm = r.mallaCopoMm ?? null;
  formRed.aberturaVerticalM = r.aberturaVerticalX10 != null ? r.aberturaVerticalX10 / 10 : null;
  formRed.distanciaAlasM = r.distanciaAlasX10 != null ? r.distanciaAlasX10 / 10 : null;
  modalRedAbierto.value = true;
}

async function guardarRed() {
  if (!formRed.nombre.trim()) {
    toast.error('Ingrese el nombre de la red.');
    return;
  }
  guardando.value = true;
  const payload = {
    nombre: formRed.nombre.trim(),
    arteId: formRed.arteId,
    mallaCopoMm: formRed.mallaCopoMm,
    aberturaVerticalX10: formRed.aberturaVerticalM != null ? Math.round(formRed.aberturaVerticalM * 10) : null,
    distanciaAlasX10: formRed.distanciaAlasM != null ? Math.round(formRed.distanciaAlasM * 10) : null,
  };
  try {
    if (redEditId.value) {
      await datosMareaService.actualizarRegistro(props.lote.id, 'imp_redes', redEditId.value, payload);
      toast.success('Red actualizada.');
    } else {
      await datosMareaService.crearRegistro(props.lote.id, 'imp_redes', payload);
      toast.success('Red agregada.');
    }
    modalRedAbierto.value = false;
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar la red.');
  } finally {
    guardando.value = false;
  }
}

function abrirNuevoPalangre() {
  palangreEditId.value = null;
  formPalangre.nombre = '';
  formPalangre.largoTramoM = null;
  formPalangre.anzuelosPorTramo = null;
  modalPalangreAbierto.value = true;
}

function abrirEditarPalangre(p: any) {
  palangreEditId.value = p.id;
  formPalangre.nombre = p.nombre ?? '';
  formPalangre.largoTramoM = p.largoTramoM ?? null;
  formPalangre.anzuelosPorTramo = p.anzuelosPorTramo ?? null;
  modalPalangreAbierto.value = true;
}

async function guardarPalangre() {
  if (!formPalangre.nombre.trim()) {
    toast.error('Ingrese el nombre del palangre.');
    return;
  }
  guardando.value = true;
  const payload = {
    nombre: formPalangre.nombre.trim(),
    largoTramoM: formPalangre.largoTramoM,
    anzuelosPorTramo: formPalangre.anzuelosPorTramo,
  };
  try {
    if (palangreEditId.value) {
      await datosMareaService.actualizarRegistro(props.lote.id, 'imp_palangres', palangreEditId.value, payload);
      toast.success('Palangre actualizado.');
    } else {
      await datosMareaService.crearRegistro(props.lote.id, 'imp_palangres', payload);
      toast.success('Palangre agregado.');
    }
    modalPalangreAbierto.value = false;
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar el palangre.');
  } finally {
    guardando.value = false;
  }
}

function pedirEliminar(tabla: string, id: string, etiqueta: string) {
  confirmEliminar.value = { tabla, id, etiqueta };
}

async function ejecutarEliminar() {
  const item = confirmEliminar.value;
  confirmEliminar.value = null;
  if (!item) return;
  try {
    await datosMareaService.eliminarRegistro(props.lote.id, item.tabla, item.id);
    toast.success('Eliminado correctamente.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo eliminar.');
  }
}
</script>
