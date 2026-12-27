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
                    @click="filas.splice(i, 1)"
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

  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import SearchableSelect from '@/components/common/SearchableSelect.vue';
import SelectInput from '@/components/common/SelectInput.vue';
import Button from '@/components/ui/Button.vue';
import { calcularCapturas, pesoPorIndividuoG, pideIndividuos, type DatoCaptura } from '../domain/captura';
import { aEscala, fmtKg } from '../types/correccion.types';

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
  capturas: any[];
  capturaTotalG: number | null;
  especies: any[];
  frecuentes: string[];
  palangre?: boolean;
  esPropietario: boolean;
}>();

const raiz = ref<HTMLElement | null>(null);
const filas = ref<FilaUI[]>([]);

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

/** Las capturas como se guardan con el lance. Las que se quitaron de la grilla se borran al guardarlo. */
function leerCapturas() {
  const sinEspecie = filas.value.findIndex((f) => !f.especieId);
  if (sinEspecie >= 0) throw new Error(`Seleccione una especie en la fila ${sinEspecie + 1} de captura por especie.`);
  return filas.value.map((f) => ({
    id: f.id,
    especieId: f.especieId,
    tipoDatoCaptura: f.tipoDatoCaptura,
    datoCapturaX100: aEscala(f.datoCaptura, 100) ?? 0,
    tipoDatoDescarte: f.tipoDatoDescarte,
    datoDescarteX100: aEscala(f.datoDescarte, 100) ?? 0,
    piezas: aEscala(f.piezas, 1),
  }));
}

defineExpose({ leerCapturas });
</script>
