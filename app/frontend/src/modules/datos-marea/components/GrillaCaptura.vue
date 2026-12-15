<template>
  <section
    ref="raiz"
    v-form-nav
    @keydown="teclas"
    class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden"
  >
    <div class="px-5 py-3.5 border-b border-border bg-surface-muted flex flex-wrap items-center justify-between gap-2">
      <div>
        <h4 class="text-xs font-black uppercase tracking-widest text-text">
          Captura por Especie ({{ filas.length }})
        </h4>
        <p class="text-xs text-text-muted mt-0.5">
          Total calculado: <strong class="text-text">{{ fmtKg(calculo.total.capturaG) }} kg</strong>
          · Descarte: <strong class="text-text">{{ fmtKg(calculo.total.descarteG) }} kg</strong>
        </p>
      </div>
      <Button v-if="esPropietario" size="xs" variant="soft" :onClick="agregarFila">
        + Agregar Especie (Ins)
      </Button>
    </div>

    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-border text-xs">
        <thead class="bg-surface-muted/60 text-text-muted uppercase text-[11px]">
          <tr>
            <th class="px-3 py-2.5 text-left w-8 font-bold">Nº</th>
            <th class="px-3 py-2.5 text-left min-w-60 font-bold">Especie</th>
            <template v-if="palangre">
              <th class="px-3 py-2.5 text-right w-28 font-bold">Captura kg</th>
              <th class="px-3 py-2.5 text-right w-24 font-bold">Piezas</th>
              <th class="px-3 py-2.5 text-right w-28 font-bold">Descarte kg</th>
              <th class="px-3 py-2.5 text-right w-28 font-bold">kg por pieza</th>
            </template>
            <template v-else>
              <th class="px-3 py-2.5 text-right w-24 font-bold">Dato</th>
              <th class="px-3 py-2.5 text-left min-w-[120px] w-32 font-bold">Método</th>
              <th class="px-3 py-2.5 text-right w-24 font-bold">Descarte</th>
              <th class="px-3 py-2.5 text-left min-w-[88px] w-24 font-bold">Desc. u.</th>
              <th class="px-3 py-2.5 text-right w-24 font-bold">Cap. (kg)</th>
              <th class="px-3 py-2.5 text-right w-24 font-bold">Desc. (kg)</th>
            </template>
            <th class="px-3 py-2.5 text-right w-16 font-bold" v-if="esPropietario"></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border bg-surface">
          <template v-for="(f, i) in filas" :key="f.localKey">
            <tr :data-renglon="i" class="hover:bg-surface-muted/40 transition-colors">
              <td class="px-3 py-2 text-text-muted font-bold">{{ i + 1 }}</td>
              <td class="px-3 py-2">
                <SearchableSelect
                  v-model="f.especieId"
                  :options="opcionesEspecies"
                  placeholder="Buscar especie..."
                  :disabled="!esPropietario"
                  :error="repetidas[i]"
                />
              </td>
              <td class="px-3 py-2">
                <input
                  v-model.number="f.datoCaptura"
                  :disabled="!esPropietario"
                  type="number"
                  step="0.01"
                  :data-campo="`dato-${i}`"
                  class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-text text-right font-mono text-sm outline-none focus:border-primary transition-all"
                />
              </td>

              <template v-if="palangre">
                <td class="px-3 py-2">
                  <input
                    v-model.number="f.piezas"
                    :disabled="!esPropietario"
                    type="number"
                    min="0"
                    :data-campo="`individuos-${i}`"
                    class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-text text-right font-mono text-sm outline-none focus:border-primary transition-all"
                  />
                </td>
                <td class="px-3 py-2">
                  <input
                    v-model.number="f.datoDescarte"
                    :disabled="!esPropietario"
                    type="number"
                    step="0.01"
                    class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-text text-right font-mono text-sm outline-none focus:border-primary transition-all"
                  />
                </td>
                <td class="px-3 py-2 text-right font-mono text-text-muted">
                  {{ kgPorIndividuo(i) }}
                </td>
              </template>

              <template v-else>
                <td class="px-3 py-2">
                  <SelectInput
                    :model-value="f.tipoDatoCaptura"
                    @update:model-value="(val) => (f.tipoDatoCaptura = Number(val) as 0 | 1 | 2)"
                    :options="opcionesMetodoCaptura"
                    :disabled="!esPropietario"
                  />
                </td>
                <td class="px-3 py-2">
                  <input
                    v-model.number="f.datoDescarte"
                    :disabled="!esPropietario"
                    type="number"
                    step="0.01"
                    class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-text text-right font-mono text-sm outline-none focus:border-primary transition-all"
                  />
                </td>
                <td class="px-3 py-2">
                  <SelectInput
                    :model-value="f.tipoDatoDescarte"
                    @update:model-value="(val) => (f.tipoDatoDescarte = Number(val) as 0 | 1)"
                    :options="opcionesMetodoDescarte"
                    :disabled="!esPropietario"
                  />
                </td>
                <td class="px-3 py-2 text-right font-mono font-bold text-text">
                  {{ fmtKg(calculo.items[i]?.capturaG) }}
                </td>
                <td class="px-3 py-2 text-right font-mono text-text-muted">
                  {{ fmtKg(calculo.items[i]?.descarteG) }}
                </td>
              </template>

              <td class="px-3 py-2 text-right whitespace-nowrap" v-if="esPropietario">
                <div class="inline-flex items-center justify-end gap-1">
                  <button
                    v-if="!palangre && !pide(f)"
                    type="button"
                    tabindex="-1"
                    @click="alternarIndividuos(i)"
                    :class="[
                      'px-1.5 py-1 rounded-md text-sm font-black transition-colors',
                      conIndividuos(f) ? 'text-primary bg-primary/10' : 'text-text-muted hover:text-text hover:bg-surface-muted',
                    ]"
                    title="Número de individuos (Ctrl+I)"
                  >
                    #
                  </button>
                  <button
                    type="button"
                    tabindex="-1"
                    @click="pedirEliminarFila(f, i)"
                    class="px-1.5 py-1 rounded-md text-error hover:bg-error/10 font-bold text-xs transition-all"
                    title="Eliminar especie"
                  >
                    ✕
                  </button>
                </div>
              </td>
            </tr>

            <!-- Subfila de individuos (BR-CAP-011 / Ctrl+I / botón #): no ocupa columna -->
            <tr v-if="conIndividuos(f)" :data-renglon="i" class="bg-surface-muted/30">
              <td />
              <td :colspan="esPropietario ? 8 : 7" class="px-3 py-1.5">
                <div class="flex items-center gap-2 text-xs">
                  <label :for="`individuos-${i}`" class="text-text-muted font-semibold">Individuos</label>
                  <input
                    :id="`individuos-${i}`"
                    v-model.number="f.piezas"
                    :disabled="!esPropietario"
                    type="number"
                    min="0"
                    :data-campo="`individuos-${i}`"
                    class="w-24 px-2.5 py-1 rounded-lg border border-border bg-background text-text text-right font-mono text-xs outline-none focus:border-primary transition-all"
                  />
                  <span class="text-text-muted font-mono">{{ kgPorIndividuo(i) }} kg c/u</span>
                </div>
              </td>
            </tr>
          </template>

          <tr v-if="filas.length === 0">
            <td :colspan="colspanVacio" class="px-4 py-8 text-center text-text-muted">
              Sin capturas registradas en este lance.
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ConfirmationDialog
      :show="!!filaAEliminar"
      title="Eliminar Captura"
      message="¿Confirma que desea eliminar esta especie de la captura del lance?"
      confirmText="Eliminar"
      confirmButtonClass="bg-error hover:bg-error/90 shadow-error/20"
      @close="filaAEliminar = null"
      @confirm="confirmarEliminarFila"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import SearchableSelect from '@/components/common/SearchableSelect.vue';
import SelectInput from '@/components/common/SelectInput.vue';
import Button from '@/components/ui/Button.vue';
import { calcularCapturas, pesoPorIndividuoG, pideIndividuos, type DatoCaptura } from '../domain/captura';
import datosMareaService from '../services/datos-marea.service';
import { fmtKg } from '../types/correccion.types';

interface FilaUI {
  localKey: string;
  id?: string;
  especieId: string | null;
  tipoDatoCaptura: 0 | 1 | 2;
  datoCaptura: number;
  tipoDatoDescarte: 0 | 1;
  datoDescarte: number | null;
  piezas: number | null;
  conIndividuos?: boolean;
}

const props = defineProps<{
  loteId: string;
  lanceId: string;
  capturas: any[];
  capturaTotalG: number | null;
  especies: any[];
  frecuentes: string[];
  palangre?: boolean;
  esPropietario: boolean;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void }>();

const raiz = ref<HTMLElement | null>(null);
const filas = ref<FilaUI[]>([]);
const filaAEliminar = ref<{ fila: FilaUI; idx: number } | null>(null);

const opcionesMetodoCaptura = [
  { value: 0, label: 'kg' },
  { value: 1, label: '% lance' },
  { value: 2, label: 'kg muestra' },
];

const opcionesMetodoDescarte = [
  { value: 0, label: 'kg' },
  { value: 1, label: '%' },
];

const colspanVacio = computed(() => {
  if (props.palangre) return props.esPropietario ? 7 : 6;
  return props.esPropietario ? 9 : 8;
});

watch(
  () => props.capturas,
  (lista) => {
    filas.value = (lista ?? []).map((c, idx) => ({
      localKey: c.id ?? `row-${idx}`,
      id: c.id,
      especieId: c.especieId ?? null,
      tipoDatoCaptura: (c.tipoDatoCaptura ?? 0) as 0 | 1 | 2,
      datoCaptura: (c.datoCapturaX100 ?? 0) / 100,
      tipoDatoDescarte: (c.tipoDatoDescarte ?? 0) as 0 | 1,
      datoDescarte: c.datoDescarteX100 !== null && c.datoDescarteX100 !== undefined ? c.datoDescarteX100 / 100 : 0,
      piezas: c.piezas ?? null,
      conIndividuos: c.piezas !== null && c.piezas !== undefined && c.piezas > 0,
    }));
  },
  { immediate: true },
);

const especiesById = computed(() => {
  const m = new Map<string, any>();
  for (const e of props.especies ?? []) m.set(e.id, e);
  return m;
});

const opcionesEspecies = computed(() => {
  const freq = new Set(props.frecuentes ?? []);
  const todas = props.especies.map((e) => ({
    value: e.id,
    label: `${freq.has(e.id) ? '★ ' : ''}${e.nombreVulgar}${e.nombreCientifico ? ' (' + e.nombreCientifico + ')' : ''}`,
    frecuente: freq.has(e.id),
  }));
  return [...todas.filter((x) => x.frecuente), ...todas.filter((x) => !x.frecuente)];
});

const repetidas = computed(() =>
  filas.value.map((f, i) => {
    if (!f.especieId) return undefined;
    const antes = filas.value.findIndex((o) => o.especieId === f.especieId);
    return antes >= 0 && antes < i ? `Repetida (fila ${antes + 1})` : undefined;
  }),
);

const calculo = computed(() => {
  const datos: DatoCaptura[] = filas.value.map((f) => ({
    especieId: f.especieId ?? '',
    tipoDatoCaptura: f.tipoDatoCaptura,
    datoCapturaX100: Math.round((f.datoCaptura || 0) * 100),
    tipoDatoDescarte: f.tipoDatoDescarte ?? 0,
    datoDescarteX100: f.datoDescarte !== null ? Math.round((f.datoDescarte || 0) * 100) : 0,
    piezas: f.piezas,
  }));
  const res = calcularCapturas(datos, props.capturaTotalG);
  return { items: res.items, total: res };
});

/** BR-CAP-011: especies que piden número de individuos, ya lo tienen, o se activó con # / Ctrl+I. */
function pide(f: FilaUI): boolean {
  if (!f.especieId) return false;
  return pideIndividuos(especiesById.value.get(f.especieId)?.codigoInidep);
}

function conIndividuos(f: FilaUI): boolean {
  return !props.palangre && (pide(f) || !!f.conIndividuos || (f.piezas !== null && f.piezas !== undefined && f.piezas > 0));
}

async function alternarIndividuos(i: number) {
  const f = filas.value[i];
  if (!f) return;
  if (conIndividuos(f) && !pide(f) && !(f.piezas !== null && f.piezas > 0)) {
    f.conIndividuos = false;
    f.piezas = null;
    await nextTick();
    raiz.value?.querySelector<HTMLInputElement>(`[data-campo="dato-${i}"]`)?.focus();
    return;
  }
  f.conIndividuos = true;
  await nextTick();
  raiz.value?.querySelector<HTMLInputElement>(`[data-campo="individuos-${i}"]`)?.focus();
}

function kgPorIndividuo(i: number): string {
  const g = pesoPorIndividuoG(calculo.value.items[i]?.capturaG, filas.value[i]?.piezas);
  if (g == null) return '—';
  return (Math.round(g / 100) / 10).toFixed(1).replace('.', ',');
}

function agregarFila() {
  filas.value.push({
    localKey: `new-${Date.now()}-${Math.random()}`,
    especieId: null,
    tipoDatoCaptura: 0,
    datoCaptura: 0,
    tipoDatoDescarte: 0,
    datoDescarte: 0,
    piezas: null,
    conIndividuos: false,
  });
}

function teclas(e: KeyboardEvent) {
  if (!props.esPropietario) return;
  if (e.key === 'Insert') {
    e.preventDefault();
    agregarFila();
    return;
  }
  if (!props.palangre && e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'i') {
    const renglon = (e.target as HTMLElement).closest<HTMLElement>('[data-renglon]')?.dataset.renglon;
    if (renglon == null) return;
    e.preventDefault();
    void alternarIndividuos(Number(renglon));
  }
}

async function guardarCambios(lanceIdOverride?: string) {
  const targetLanceId = lanceIdOverride || props.lanceId;
  for (let idx = 0; idx < filas.value.length; idx++) {
    const f = filas.value[idx];
    if (!f.especieId) {
      throw new Error(`Seleccione una especie en la fila ${idx + 1} de captura por especie.`);
    }
  }

  for (let idx = 0; idx < filas.value.length; idx++) {
    const f = filas.value[idx];
    const payload = {
      especieId: f.especieId,
      tipoDatoCaptura: f.tipoDatoCaptura,
      datoCapturaX100: Math.round((f.datoCaptura || 0) * 100),
      tipoDatoDescarte: f.datoDescarte !== null ? f.tipoDatoDescarte : null,
      datoDescarteX100: f.datoDescarte !== null ? Math.round((f.datoDescarte || 0) * 100) : null,
      piezas: f.piezas !== null && f.piezas !== undefined && String(f.piezas) !== '' ? Number(f.piezas) : null,
    };
    if (f.id) {
      await datosMareaService.actualizarRegistro(props.loteId, 'imp_capturas', f.id, payload);
    } else {
      await datosMareaService.crearRegistro(props.loteId, 'imp_capturas', {
        ...payload,
        lanceId: targetLanceId,
        numeroOrden: idx + 1,
      });
    }
  }
}

function pedirEliminarFila(f: FilaUI, idx: number) {
  if (!f.id) {
    filas.value.splice(idx, 1);
    return;
  }
  filaAEliminar.value = { fila: f, idx };
}

async function confirmarEliminarFila() {
  const item = filaAEliminar.value;
  filaAEliminar.value = null;
  if (!item?.fila.id) return;
  try {
    await datosMareaService.eliminarRegistro(props.loteId, 'imp_capturas', item.fila.id);
    toast.success('Captura eliminada.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo eliminar.');
  }
}

defineExpose({ guardarCambios });
</script>
