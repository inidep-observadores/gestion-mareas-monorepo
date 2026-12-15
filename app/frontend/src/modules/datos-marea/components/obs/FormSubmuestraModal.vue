<template>
  <VentanaOBS
    :show="show"
    :titulo="`Submuestra · Lance ${nroLance} · ${nombreEspecie}`"
    :es-alta="false"
    :ocupado="guardando"
    :readonly="!esPropietario"
    ancho="max-w-6xl"
    @guardar="guardar"
    @cancelar="emit('cerrar')"
  >
    <div class="grid grid-cols-1 lg:grid-cols-[1fr_16rem] gap-5">
      <div class="min-w-0 space-y-3">
        <div class="flex items-center justify-between">
          <p class="text-xs text-text-muted">
            Ejemplares: <strong class="text-text">{{ filas.length }}</strong> · Unidad de largo: <strong class="text-text">{{ unidad }}</strong>
          </p>
          <button
            v-if="esPropietario"
            type="button"
            @click="agregarEjemplar"
            class="px-3 py-1.5 rounded-lg border border-border bg-surface-muted hover:bg-surface text-xs font-bold text-text transition-colors"
          >
            + Agregar ejemplar
          </button>
        </div>

        <div class="overflow-x-auto border border-border rounded-xl">
          <table class="min-w-full divide-y divide-border text-xs">
            <thead class="bg-surface-muted/70 text-text-muted uppercase text-[11px]">
              <tr>
                <th class="px-2.5 py-2 text-left w-10 font-bold">Nº</th>
                <th class="px-2.5 py-2 text-right w-24 font-bold">Largo ({{ unidad }})</th>
                <th class="px-2.5 py-2 text-right w-24 font-bold">Peso (g)</th>
                <th class="px-2.5 py-2 text-left w-28 font-bold">Sexo</th>
                <th class="px-2.5 py-2 text-left w-28 font-bold">Est.</th>
                <th class="px-2.5 py-2 text-left w-28 font-bold">Repl.</th>
                <th class="px-2.5 py-2 text-left font-bold">Comentarios</th>
                <th class="px-2.5 py-2 text-right w-10" v-if="esPropietario"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border bg-surface">
              <tr v-for="(f, i) in filas" :key="f.localKey" class="hover:bg-surface-muted/30">
                <td class="px-2.5 py-1.5 font-mono font-bold text-text-muted">{{ i + 1 }}</td>
                <td class="px-2 py-1">
                  <input
                    v-model.number="f.largoEnUnidad"
                    :disabled="!esPropietario"
                    type="number"
                    step="0.1"
                    class="w-full px-2 py-1 rounded border border-border bg-background text-right font-mono text-xs text-text outline-none focus:border-primary"
                  />
                </td>
                <td class="px-2 py-1">
                  <input
                    v-model.number="f.pesoTotalG"
                    :disabled="!esPropietario"
                    type="number"
                    class="w-full px-2 py-1 rounded border border-border bg-background text-right font-mono text-xs text-text outline-none focus:border-primary"
                  />
                </td>
                <td class="px-2 py-1">
                  <SelectInput
                    :model-value="f.sexo ?? ''"
                    @update:model-value="(v) => (f.sexo = v === '' || v == null ? null : Number(v))"
                    :options="opcionesSexo"
                    :disabled="!esPropietario"
                  />
                </td>
                <td class="px-2 py-1">
                  <SelectInput
                    :model-value="f.estadio ?? ''"
                    @update:model-value="(v) => (f.estadio = v === '' || v == null ? null : Number(v))"
                    :options="opcionesEstadio"
                    :disabled="!esPropietario"
                  />
                </td>
                <td class="px-2 py-1">
                  <SelectInput
                    :model-value="f.replecion ?? ''"
                    @update:model-value="(v) => (f.replecion = v === '' || v == null ? null : Number(v))"
                    :options="opcionesReplecion"
                    :disabled="!esPropietario"
                  />
                </td>
                <td class="px-2 py-1">
                  <input
                    v-model="f.comentarios"
                    :disabled="!esPropietario"
                    type="text"
                    class="w-full px-2 py-1 rounded border border-border bg-background text-xs text-text outline-none focus:border-primary"
                  />
                </td>
                <td class="px-2 py-1 text-right" v-if="esPropietario">
                  <button
                    type="button"
                    tabindex="-1"
                    @click="quitarEjemplar(f, i)"
                    class="px-1.5 py-1 rounded text-error hover:bg-error/10 font-bold text-xs"
                    title="Eliminar ejemplar"
                  >
                    ✕
                  </button>
                </td>
              </tr>
              <tr v-if="!filas.length">
                <td :colspan="esPropietario ? 8 : 7" class="px-4 py-8 text-center text-text-muted">
                  Sin ejemplares en la submuestra.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Panel lateral de validación -->
      <aside class="bg-surface-muted/50 border border-border rounded-xl p-4 flex flex-col gap-2 self-start max-h-[70vh] overflow-y-auto">
        <p class="text-[10px] font-black uppercase tracking-widest text-text-muted">
          Validación ({{ hallazgos.length }})
        </p>
        <p v-if="!hallazgos.length" class="text-xs text-success font-medium">
          Sin observaciones.
        </p>
        <div
          v-for="(h, idx) in hallazgos"
          :key="idx"
          :class="[
            'text-[11px] rounded-lg px-2.5 py-1.5 border leading-snug',
            h.nivel === 'error'
              ? 'bg-error/10 border-error/30 text-error font-semibold'
              : 'bg-warning/10 border-warning/30 text-warning',
          ]"
        >
          {{ h.mensaje }}
        </div>
      </aside>
    </div>
  </VentanaOBS>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import SelectInput from '@/components/common/SelectInput.vue';
import { ESTADIOS, estadioMaximo } from '../../domain/muestra';
import { REPLECIONES, SEXOS, validarEjemplar } from '../../domain/submuestra';
import datosMareaService from '../../services/datos-marea.service';
import VentanaOBS from './VentanaOBS.vue';

interface FilaEjemplarUI {
  localKey: string;
  id?: string;
  largoEnUnidad: number | null;
  pesoTotalG: number | null;
  sexo: number | null;
  estadio: number | null;
  replecion: number | null;
  comentarios: string;
}

const props = defineProps<{
  show: boolean;
  loteId: string;
  muestra: any | null;
  ejemplares: any[];
  nroLance: number | string;
  nombreEspecie: string;
  codigoEspecie?: string;
  esPropietario: boolean;
}>();

const emit = defineEmits<{
  (e: 'cerrar', guardado?: boolean): void;
  (e: 'actualizado'): void;
}>();

const guardando = ref(false);
const filas = ref<FilaEjemplarUI[]>([]);
const eliminadosIds = ref<string[]>([]);

const unidad = computed<'cm' | 'mm'>(() => (props.muestra?.unidadTalla === 'mm' ? 'mm' : 'cm'));
const maxEstadio = computed(() => estadioMaximo(props.codigoEspecie));

const opcionesSexo = [
  { value: '', label: '—' },
  ...SEXOS.map((s) => ({ value: s.codigo, label: `${s.codigo} · ${s.texto}` })),
];
const opcionesReplecion = [
  { value: '', label: '—' },
  ...REPLECIONES.map((r) => ({ value: r.codigo, label: `${r.codigo} · ${r.texto}` })),
];
const opcionesEstadio = computed(() => [
  { value: '', label: '—' },
  ...Array.from({ length: maxEstadio.value }, (_, i) => {
    const e = ESTADIOS.find((x: any) => x.codigo === i + 1);
    return { value: i + 1, label: e ? `${i + 1} · ${e.nombre}` : String(i + 1) };
  }),
]);

watch(
  () => [props.show, props.ejemplares],
  () => {
    if (!props.show) return;
    eliminadosIds.value = [];
    filas.value = [...(props.ejemplares ?? [])]
      .sort((a: any, b: any) => Number(a.nroEjemplar) - Number(b.nroEjemplar))
      .map((s: any) => ({
        localKey: s.id,
        id: s.id,
        largoEnUnidad: s.largoMm != null ? (unidad.value === 'cm' ? Number((s.largoMm / 10).toFixed(1)) : s.largoMm) : null,
        pesoTotalG: s.pesoTotalG ?? null,
        sexo: s.sexo ?? null,
        estadio: s.estadio ?? null,
        replecion: s.replecion ?? null,
        comentarios: s.comentarios ?? '',
      }));
  },
  { immediate: true },
);

const hallazgos = computed(() => {
  const lista: any[] = [];
  filas.value.forEach((f, idx) => {
    const largoMm = f.largoEnUnidad != null ? Math.round(unidad.value === 'cm' ? f.largoEnUnidad * 10 : f.largoEnUnidad) : null;
    const res = validarEjemplar(
      {
        nroEjemplar: idx + 1,
        pesoTotalGX10: f.pesoTotalG != null ? Math.round(f.pesoTotalG * 10) : null,
        sexo: f.sexo,
        estadio: f.estadio,
      },
      { estadioMaximo: maxEstadio.value },
    );
    lista.push(...res);
  });
  return lista;
});

function agregarEjemplar() {
  filas.value.push({
    localKey: `new-${Date.now()}-${Math.random()}`,
    largoEnUnidad: null,
    pesoTotalG: null,
    sexo: null,
    estadio: null,
    replecion: null,
    comentarios: '',
  });
}

function quitarEjemplar(f: FilaEjemplarUI, idx: number) {
  if (f.id) eliminadosIds.value.push(f.id);
  filas.value.splice(idx, 1);
}

async function guardar() {
  if (!props.muestra) return;
  const errores = hallazgos.value.filter((h) => h.nivel === 'error');
  if (errores.length > 0) {
    toast.error(errores[0].mensaje);
    return;
  }
  guardando.value = true;
  try {
    for (const id of eliminadosIds.value) {
      await datosMareaService.eliminarRegistro(props.loteId, 'imp_submuestras', id);
    }
    for (let idx = 0; idx < filas.value.length; idx++) {
      const f = filas.value[idx];
      const largoMm = f.largoEnUnidad != null ? Math.round(unidad.value === 'cm' ? f.largoEnUnidad * 10 : f.largoEnUnidad) : null;
      const payload = {
        nroEjemplar: idx + 1,
        largoMm,
        pesoTotalG: f.pesoTotalG,
        sexo: f.sexo,
        estadio: f.estadio,
        replecion: f.replecion,
        comentarios: f.comentarios || null,
      };
      if (f.id) {
        await datosMareaService.actualizarRegistro(props.loteId, 'imp_submuestras', f.id, payload);
      } else {
        await datosMareaService.crearRegistro(props.loteId, 'imp_submuestras', {
          ...payload,
          muestraId: props.muestra.id,
        });
      }
    }
    toast.success('Submuestra guardada.');
    emit('actualizado');
    emit('cerrar', true);
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar la submuestra.');
  } finally {
    guardando.value = false;
  }
}
</script>
