<template>
  <div class="space-y-5">
    <!-- Ficha resumen de la marea (estilo Mareas.vue OBS 2026) -->
    <section class="bg-surface rounded-2xl border border-border shadow-theme-xs p-5">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="text-[10px] font-black uppercase tracking-widest text-text-muted">Marea en corrección</p>
          <h2 class="text-xl font-black tracking-tight text-text mt-0.5">
            {{ lote.marea?.nroMarea ?? '—' }}/{{ lote.marea?.anioMarea ?? '—' }}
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
          :ocupada="modalEtapaAbierto || !!aEliminar"
          :readonly="!esPropietario"
          @agregar="abrirNuevaEtapa"
          @editar="abrirEditarEtapa($event)"
          @eliminar="pedirEliminar('imp_etapas_observadas', $event.id, `la etapa ${$event.numero}`)"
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
          :ocupada="modalRedAbierto || !!aEliminar"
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
          :ocupada="modalPalangreAbierto || !!aEliminar"
          :readonly="!esPropietario"
          @agregar="abrirNuevoPalangre"
          @editar="abrirEditarPalangre($event)"
          @eliminar="pedirEliminar('imp_palangres', $event.id, `el palangre «${$event.nombre}»`)"
        />
      </div>
    </div>

    <FormMarea
      v-if="modalMareaAbierto"
      :lote="lote"
      :catalogos="catalogos"
      :es-propietario="esPropietario"
      :campo-inicial="campoFoco"
      @cerrar="cerrarFormulario"
      @actualizado="emit('actualizado')"
    />
    <FormEtapa
      v-if="modalEtapaAbierto"
      :lote="lote"
      :catalogos="catalogos"
      :etapa="etapaEnEdicion"
      :es-propietario="esPropietario"
      :campo-inicial="campoFoco"
      @cerrar="cerrarFormulario"
      @actualizado="emit('actualizado')"
    />
    <FormRed
      v-if="modalRedAbierto"
      :lote="lote"
      :catalogos="catalogos"
      :red="redEnEdicion"
      :es-propietario="esPropietario"
      :campo-inicial="campoFoco"
      @cerrar="cerrarFormulario"
      @actualizado="emit('actualizado')"
    />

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

    <DialogoEliminar :lote-id="lote.id" :registro="aEliminar" @cerrar="aEliminar = null" @eliminado="emit('actualizado')" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { toast } from 'vue-sonner';
import datosMareaService from '../services/datos-marea.service';
import { fmtFechaUI } from '../types/correccion.types';
import DialogoEliminar, { type RegistroAEliminar } from './DialogoEliminar.vue';
import FormEtapa from './obs/FormEtapa.vue';
import FormMarea from './obs/FormMarea.vue';
import FormRed from './obs/FormRed.vue';
import ListaOBS, { type ColumnaOBS } from './obs/ListaOBS.vue';
import VentanaOBS from './obs/VentanaOBS.vue';

const props = defineProps<{
  lote: any;
  catalogos: any;
  esPropietario: boolean;
  /** Registro señalado desde la validación: se abre su formulario con el cursor en el campo. */
  foco?: { tabla: string; registroId: string | null; campo: string | null } | null;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void; (e: 'foco-usado'): void }>();

const guardando = ref(false);
const etapaSeleccionadaId = ref<string | null>(null);
const redSeleccionadaId = ref<string | null>(null);
const palangreSeleccionadoId = ref<string | null>(null);

const modalMareaAbierto = ref(false);
const modalEtapaAbierto = ref(false);
const etapaEnEdicion = ref<any | null>(null);
const modalRedAbierto = ref(false);
const redEnEdicion = ref<any | null>(null);
const campoFoco = ref<string | null>(null);
const modalPalangreAbierto = ref(false);
const palangreEditId = ref<string | null>(null);
const aEliminar = ref<RegistroAEliminar | null>(null);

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

function abrirNuevaEtapa() {
  etapaEnEdicion.value = null;
  modalEtapaAbierto.value = true;
}

function abrirEditarEtapa(etapa: any) {
  etapaEnEdicion.value = etapa;
  modalEtapaAbierto.value = true;
}

function abrirNuevaRed() {
  redEnEdicion.value = null;
  modalRedAbierto.value = true;
}

function abrirEditarRed(red: any) {
  redEnEdicion.value = red;
  modalRedAbierto.value = true;
}

function cerrarFormulario() {
  modalMareaAbierto.value = false;
  modalEtapaAbierto.value = false;
  modalRedAbierto.value = false;
  campoFoco.value = null;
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
    await datosMareaService.guardar(props.lote.id, 'imp_palangres', { id: palangreEditId.value, datos: payload });
    toast.success(palangreEditId.value ? 'Palangre actualizado.' : 'Palangre agregado.');
    modalPalangreAbierto.value = false;
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar el palangre.');
  } finally {
    guardando.value = false;
  }
}

function pedirEliminar(tabla: string, id: string, etiqueta: string) {
  aEliminar.value = { tabla, id, etiqueta };
}

onMounted(() => {
  const foco = props.foco;
  if (!foco) return;
  emit('foco-usado');
  campoFoco.value = foco.campo;
  if (foco.tabla === 'imp_etapas_observadas') {
    const etapa = props.lote.etapas?.find((e: any) => e.id === foco.registroId);
    if (etapa) abrirEditarEtapa(etapa);
  } else if (foco.tabla === 'imp_redes') {
    const red = props.lote.redes?.find((r: any) => r.id === foco.registroId);
    if (red) abrirEditarRed(red);
  } else if (foco.tabla === 'imp_mareas_datos') {
    modalMareaAbierto.value = true;
  }
});
</script>
