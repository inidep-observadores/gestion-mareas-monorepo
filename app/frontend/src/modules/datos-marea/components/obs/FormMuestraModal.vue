<template>
  <VentanaOBS
    :show="show"
    :titulo="muestra ? `Muestra · Lance ${nroLanceDe(form.lanceId)}` : 'Nueva muestra'"
    :es-alta="!muestra"
    :ocupado="guardando"
    :readonly="!esPropietario"
    ancho="max-w-6xl"
    @guardar="intentarGuardar"
    @cancelar="emit('cerrar')"
  >
    <div class="grid grid-cols-1 lg:grid-cols-[1fr_18rem] gap-5">
      <div class="min-w-0 space-y-5">
        <!-- Bloque Muestra -->
        <fieldset class="space-y-3">
          <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
            Muestra
          </legend>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Lance</label>
              <SelectInput
                :model-value="form.lanceId"
                @update:model-value="(v) => (form.lanceId = v)"
                :options="opcionesLances"
                :disabled="!esPropietario"
              />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-text-muted mb-1">Especie</label>
              <SearchableSelect
                v-model="form.especieId"
                :options="opcionesEspecies"
                placeholder="Seleccione especie..."
                :disabled="!esPropietario"
              />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Origen</label>
              <SelectInput
                :model-value="form.origen"
                @update:model-value="(v) => (form.origen = Number(v))"
                :options="opcionesOrigen"
                :disabled="!esPropietario"
              />
            </div>

            <!-- Peso en kg: en langostino es solo lectura (Machos + Hembras) -->
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Peso muestra (kg)</label>
              <input
                v-if="esLangostino"
                :value="pesoLangostinoCalculadoKg"
                disabled
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-border bg-surface-muted text-sm font-mono text-right text-text-muted cursor-not-allowed"
                title="En langostino se calcula como Machos + Hembras"
              />
              <input
                v-else
                v-model.number="form.pesoMuestraKg"
                :disabled="!esPropietario"
                type="number"
                step="0.001"
                class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
              />
            </div>

            <!-- Solo si Origen = Producción (2) (BR-MUE-015 / BR-MUE-016) -->
            <template v-if="form.origen === 2">
              <div class="sm:col-span-2">
                <label class="block text-[11px] font-bold text-text-muted mb-1">Producto</label>
                <SearchableSelect
                  v-model="form.mareaProductoId"
                  :options="opcionesProductosMarea"
                  placeholder="Seleccione producto..."
                  :disabled="!esPropietario"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Peso bruto (kg)</label>
                <input
                  v-model.number="form.pesoBrutoKg"
                  :disabled="!esPropietario"
                  type="number"
                  step="0.001"
                  class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Categoría</label>
                <input
                  v-model="form.categoria"
                  :disabled="!esPropietario"
                  type="text"
                  class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary"
                />
              </div>
            </template>
          </div>
        </fieldset>

        <!-- Bloque Medición -->
        <fieldset class="space-y-3">
          <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
            Medición
          </legend>
          <div class="flex flex-wrap items-end gap-5">
            <div class="w-full sm:w-60">
              <label class="block text-[11px] font-bold text-text-muted mb-1">Largo medido</label>
              <SelectInput
                :model-value="form.modoMedicion"
                @update:model-value="(v) => (form.modoMedicion = Number(v))"
                :options="opcionesMedicion"
                :disabled="!esPropietario"
              />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Intervalo</label>
              <div class="flex items-center gap-2">
                <input
                  v-model.number="form.intervalo"
                  :disabled="!esPropietario"
                  type="number"
                  step="0.5"
                  class="w-24 px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
                />
                <div
                  class="inline-flex rounded-lg border border-border bg-surface-muted p-0.5 shrink-0"
                  role="group"
                  aria-label="Unidad de talla"
                >
                  <button
                    v-for="op in opcionesUnidadTalla"
                    :key="op.value"
                    type="button"
                    :disabled="!esPropietario"
                    @click="form.unidadTalla = op.value as 'cm' | 'mm'"
                    :class="[
                      'px-2.5 py-1.5 rounded-md text-xs font-bold transition-all',
                      form.unidadTalla === op.value
                        ? 'bg-surface text-text shadow-theme-xs'
                        : 'text-text-muted hover:text-text',
                      !esPropietario ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
                    ]"
                  >
                    {{ op.label }}
                  </button>
                </div>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-x-5 gap-y-2 pb-2">
              <label class="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-text">
                <input
                  v-model="form.discriminaSexo"
                  :disabled="!esPropietario || form.conEstadio"
                  type="checkbox"
                  class="w-4 h-4 rounded border-border text-primary focus:ring-primary"
                  @change="alCambiarSexo"
                />
                <span>Separada por sexo</span>
              </label>
              <label v-if="form.discriminaSexo" class="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-text">
                <input
                  v-model="form.hayIndeterminados"
                  :disabled="!esPropietario"
                  type="checkbox"
                  class="w-4 h-4 rounded border-border text-primary focus:ring-primary"
                />
                <span>Con indeterminados</span>
              </label>
              <label v-if="!esLangostino" class="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-text">
                <input
                  v-model="form.conEstadio"
                  :disabled="!esPropietario"
                  type="checkbox"
                  class="w-4 h-4 rounded border-border text-primary focus:ring-primary"
                />
                <span>Con estadío</span>
              </label>
            </div>
          </div>
          <p v-if="esLangostino" class="text-xs text-text-muted">
            Langostino: maduros e impregnadas son parte de los machos y las hembras.
          </p>
        </fieldset>

        <!-- Grilla inline de frecuencias de talla -->
        <fieldset class="space-y-2">
          <div class="flex items-center justify-between border-b border-border/60 pb-1">
            <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted">
              Frecuencias de talla
            </legend>
            <button
              v-if="muestra && !esLangostino && esPropietario"
              type="button"
              @click="recalcularPeso"
              class="text-xs font-bold text-primary hover:underline"
            >
              Recalcular peso teórico
            </button>
          </div>
          <GrillaTallas
            v-model="filasTalla"
            :columnas="columnasTallas"
            :unidad="form.unidadTalla"
            :intervalo-x10="Math.round((form.intervalo || 1) * 10)"
            :es-propietario="esPropietario"
          />
        </fieldset>

        <!-- Pie de langostino (BR-MUE-014) -->
        <fieldset v-if="esLangostino" class="space-y-3">
          <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
            Pesos y descartados (Langostino)
          </legend>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Peso machos (kg)</label>
              <input v-model.number="form.pesoMachosKg" :disabled="!esPropietario" type="number" step="0.001" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Peso hembras (kg)</label>
              <input v-model.number="form.pesoHembrasKg" :disabled="!esPropietario" type="number" step="0.001" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Peso descartados (kg)</label>
              <input v-model.number="form.pesoDescartadoKg" :disabled="!esPropietario" type="number" step="0.001" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-text-muted mb-1">Ejemp. descartados</label>
              <input v-model.number="form.ejemplaresDescartados" :disabled="!esPropietario" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
            </div>
          </div>
        </fieldset>

        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Comentarios</label>
          <input
            v-model="form.comentarios"
            :disabled="!esPropietario"
            type="text"
            class="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary"
          />
        </div>
      </div>

      <!-- Panel lateral sticky: Resumen, histograma y validación -->
      <aside class="bg-surface-muted/50 border border-border rounded-xl p-4 flex flex-col gap-3 self-start lg:sticky lg:top-0 max-h-[75vh]">
        <p class="text-[10px] font-black uppercase tracking-widest text-text-muted">Resumen</p>
        <dl class="space-y-1.5 text-xs">
          <div class="flex justify-between gap-2">
            <dt class="text-text-muted">Ejemplares</dt>
            <dd class="font-mono font-bold text-text">{{ resumenTallasLive.ejemplares }}</dd>
          </div>
          <div v-if="form.discriminaSexo" class="flex justify-between gap-2">
            <dt class="text-text-muted">M / H / I</dt>
            <dd class="font-mono font-bold text-text">
              {{ resumenTallasLive.machos }} / {{ resumenTallasLive.hembras }} / {{ resumenTallasLive.indeterminados }}
            </dd>
          </div>
          <div class="flex justify-between gap-2">
            <dt class="text-text-muted">Rango</dt>
            <dd class="font-mono font-bold text-text">{{ rangoTxt || '—' }}</dd>
          </div>
          <div v-if="form.origen !== 2" class="flex justify-between gap-2">
            <dt class="text-text-muted">{{ form.origen === 1 ? 'Descarte lance' : 'Captura lance' }}</dt>
            <dd class="font-mono font-bold text-text">{{ capturaEspecieLanceTxt }}</dd>
          </div>
          <div class="pt-1 border-t border-border/50 space-y-1.5">
            <div class="flex justify-between gap-2">
              <dt class="text-text-muted">Peso est. (L-P)</dt>
              <dd class="font-mono font-bold text-text">{{ pesoEstimadoTxt }}</dd>
            </div>
            <template v-if="pesoEstimadoGVal != null && !esLangostino">
              <p v-if="estimadoEnUso" class="text-[11px] font-bold text-success">
                ✓ Es el peso de la muestra
              </p>
              <button
                v-else-if="esPropietario"
                type="button"
                @click="usarPesoEstimado"
                class="w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-[11px] font-bold text-text transition-colors text-center"
              >
                ↖ Usar como peso de la muestra
              </button>
            </template>
            <p v-else-if="!relacionesEspecie.length && form.especieId" class="text-[11px] text-text-muted">
              La especie no tiene relación largo-peso.
            </p>
            <p v-else-if="form.modoMedicion === 1" class="text-[11px] text-text-muted">
              Solo con {{ largoHabitualLabel.toLowerCase() }}.
            </p>
          </div>
        </dl>

        <HistogramaTallas
          :frecuencias="frecuenciasValidas"
          :intervalo-x10="Math.round((form.intervalo || 1) * 10)"
          :unidad="form.unidadTalla"
          :por-sexo="form.discriminaSexo"
        />

        <div class="border-t border-border pt-3 min-h-0 flex-1 overflow-y-auto space-y-1.5">
          <p class="text-[10px] font-black uppercase tracking-widest text-text-muted">
            Validación ({{ hallazgos.length }})
          </p>
          <p v-if="!hallazgos.length" class="text-xs text-success font-medium">
            Sin errores ni advertencias.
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
        </div>
      </aside>
    </div>

    <ConfirmationDialog
      :show="confirmAdvertenciasAbierto"
      title="Datos para revisar"
      :message="mensajeAdvertencias"
      confirmText="Guardar igual"
      cancelText="Revisar"
      @close="confirmAdvertenciasAbierto = false"
      @confirm="confirmarGuardarConAdvertencias"
    />
  </VentanaOBS>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import SearchableSelect from '@/components/common/SearchableSelect.vue';
import SelectInput from '@/components/common/SelectInput.vue';
import { CODIGO_LANGOSTINO, pesoEstimadoG, resumenTallas, validarMuestra } from '../../domain/muestra';
import datosMareaService from '../../services/datos-marea.service';
import { fmtFechaUI, fmtKg } from '../../types/correccion.types';
import GrillaTallas, { type ConteoClave, type FilaTallaUI } from '../GrillaTallas.vue';
import HistogramaTallas from '../HistogramaTallas.vue';
import VentanaOBS from './VentanaOBS.vue';

const props = defineProps<{
  show: boolean;
  lote: any;
  catalogos: any;
  muestra: any | null;
  lanceInicialId?: string | null;
  esPropietario: boolean;
}>();

const emit = defineEmits<{
  (e: 'cerrar', guardado?: boolean): void;
  (e: 'actualizado'): void;
}>();

const guardando = ref(false);
const confirmAdvertenciasAbierto = ref(false);
const filasTalla = ref<FilaTallaUI[]>([]);

const opcionesOrigen = [
  { value: 0, label: '0 - Captura' },
  { value: 1, label: '1 - Descarte' },
  { value: 2, label: '2 - Producción' },
];
const opcionesUnidadTalla = [
  { value: 'cm', label: 'cm' },
  { value: 'mm', label: 'mm' },
];
const largoHabitualLabel = computed(() => (esLangostino.value ? 'Largo cefalotórax' : 'Largo total'));
const opcionesMedicion = computed(() => [
  { value: 0, label: largoHabitualLabel.value },
  { value: 1, label: 'Largo estándar' },
]);

const form = reactive({
  lanceId: '',
  especieId: '',
  origen: 0,
  mareaProductoId: null as string | null,
  categoria: '',
  pesoMuestraKg: null as number | null,
  pesoBrutoKg: null as number | null,
  pesoMachosKg: null as number | null,
  pesoHembrasKg: null as number | null,
  pesoDescartadoKg: null as number | null,
  ejemplaresDescartados: null as number | null,
  modoMedicion: 0,
  unidadTalla: 'cm' as 'cm' | 'mm',
  intervalo: 1,
  discriminaSexo: true,
  hayIndeterminados: false,
  conEstadio: false,
  comentarios: '',
});

const gAKg = (g: number | null | undefined) => (g != null ? Number((g / 1000).toFixed(3)) : null);
const kgAG = (kg: number | null | undefined) => (kg !== null && kg !== undefined && !Number.isNaN(kg) ? Math.round(kg * 1000) : null);

const opcionesEspecies = computed(() =>
  (props.catalogos.especies ?? []).map((e: any) => ({
    value: e.id,
    label: e.nombreCientifico ? `${e.nombreVulgar} (${e.nombreCientifico})` : e.nombreVulgar,
  })),
);

const opcionesLances = computed(() =>
  [...(props.lote.lances ?? [])]
    .sort((a: any, b: any) => Number(a.nroLance) - Number(b.nroLance))
    .map((l: any) => ({
      value: l.id,
      label: `Lance #${l.nroLance} (${fmtFechaUI(l.fecha)})`,
    })),
);

const opcionesProductosMarea = computed(() => {
  const especiesMap = new Map<string, string>();
  for (const e of props.catalogos.especies ?? []) especiesMap.set(e.id, e.nombreVulgar);
  const prodsMap = new Map<string, string>();
  for (const p of props.catalogos.productos ?? []) prodsMap.set(p.id, p.nombre || p.codigo);
  return (props.lote.productos ?? []).map((mp: any) => ({
    value: mp.id,
    label: `${especiesMap.get(mp.especieId) ?? 'Especie'} · ${prodsMap.get(mp.productoId) ?? 'Producto'}`,
  }));
});

const esLangostino = computed(() => {
  const esp = (props.catalogos.especies ?? []).find((e: any) => e.id === form.especieId);
  if (!esp) return false;
  return (
    esp.codigoInidep?.trim() === CODIGO_LANGOSTINO ||
    Boolean(esp.nombreCientifico?.toLowerCase().includes('pleoticus muelleri')) ||
    esp.nombreVulgar?.trim().toLowerCase() === 'langostino'
  );
});

const pesoLangostinoCalculadoKg = computed(() => {
  if (form.pesoMachosKg == null && form.pesoHembrasKg == null) return '';
  return ((form.pesoMachosKg ?? 0) + (form.pesoHembrasKg ?? 0)).toFixed(3);
});

watch(
  () => [props.show, props.muestra],
  () => {
    if (!props.show) return;
    const m = props.muestra;
    if (m) {
      form.lanceId = m.lanceId;
      form.especieId = m.especieId ?? '';
      form.origen = m.origen ?? 0;
      form.mareaProductoId = m.mareaProductoId ?? null;
      form.categoria = m.categoria ?? '';
      form.pesoMuestraKg = gAKg(m.pesoMuestraG);
      form.pesoBrutoKg = gAKg(m.pesoBrutoG);
      form.pesoMachosKg = gAKg(m.pesoMachosG);
      form.pesoHembrasKg = gAKg(m.pesoHembrasG);
      form.pesoDescartadoKg = gAKg(m.pesoDescartadoG);
      form.ejemplaresDescartados = m.ejemplaresDescartados ?? null;
      form.modoMedicion = m.modoMedicion ?? 0;
      form.unidadTalla = (m.unidadTalla as 'cm' | 'mm') ?? 'cm';
      form.intervalo = (m.intervaloX10 ?? 10) / 10;
      form.discriminaSexo = m.discriminaSexo ?? true;
      form.conEstadio = m.conEstadio ?? false;
      form.comentarios = m.comentarios ?? '';

      const tallas = (props.lote.detallesTalla ?? [])
        .filter((t: any) => t.muestraId === m.id)
        .sort((a: any, b: any) => Number(a.tallaX10) - Number(b.tallaX10));
      form.hayIndeterminados = tallas.some((t: any) => (t.indeterminados ?? 0) > 0);
      filasTalla.value = tallas.map((t: any) => ({
        talla: String(t.tallaX10 / 10),
        machos: t.machos ? String(t.machos) : '',
        hembras: t.hembras ? String(t.hembras) : '',
        indeterminados: t.indeterminados ? String(t.indeterminados) : '',
        langostinoMachosMaduros: t.langostinoMachosMaduros ? String(t.langostinoMachosMaduros) : '',
        langostinoHembrasMaduras: t.langostinoHembrasMaduras ? String(t.langostinoHembrasMaduras) : '',
        langostinoHembrasImpregnadas: t.langostinoHembrasImpregnadas ? String(t.langostinoHembrasImpregnadas) : '',
      }));
    } else {
      const lancesOrd = [...(props.lote.lances ?? [])].sort((a: any, b: any) => Number(a.nroLance) - Number(b.nroLance));
      form.lanceId = props.lanceInicialId || lancesOrd[0]?.id || '';
      form.especieId = props.catalogos.especies?.[0]?.id ?? '';
      form.origen = 0;
      form.mareaProductoId = null;
      form.categoria = '';
      form.pesoMuestraKg = null;
      form.pesoBrutoKg = null;
      form.pesoMachosKg = null;
      form.pesoHembrasKg = null;
      form.pesoDescartadoKg = null;
      form.ejemplaresDescartados = null;
      form.modoMedicion = 0;
      form.unidadTalla = 'cm';
      form.intervalo = 1;
      form.discriminaSexo = true;
      form.hayIndeterminados = false;
      form.conEstadio = false;
      form.comentarios = '';
      filasTalla.value = [];
    }
  },
  { immediate: true },
);

function nroLanceDe(lanceId: string): number | string {
  return (props.lote.lances ?? []).find((l: any) => l.id === lanceId)?.nroLance ?? '?';
}

function parseIntPos(txt: string): number {
  const n = parseInt(txt.trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function alCambiarSexo() {
  if (!form.discriminaSexo) {
    for (const f of filasTalla.value) {
      const tot = parseIntPos(f.machos) + parseIntPos(f.hembras) + parseIntPos(f.indeterminados);
      f.machos = '';
      f.hembras = '';
      f.langostinoMachosMaduros = '';
      f.langostinoHembrasMaduras = '';
      f.langostinoHembrasImpregnadas = '';
      f.indeterminados = tot ? String(tot) : '';
    }
  }
}

const frecuenciasValidas = computed(() =>
  filasTalla.value
    .map((f) => {
      const t = Number(f.talla.replace(',', '.'));
      if (!Number.isFinite(t) || t <= 0) return null;
      return {
        tallaX10: Math.round(t * 10),
        machos: form.discriminaSexo ? parseIntPos(f.machos) : 0,
        hembras: form.discriminaSexo ? parseIntPos(f.hembras) : 0,
        indeterminados: !form.discriminaSexo || form.hayIndeterminados ? parseIntPos(f.indeterminados) : 0,
        langostinoMachosMaduros: esLangostino.value ? parseIntPos(f.langostinoMachosMaduros) : 0,
        langostinoHembrasMaduras: esLangostino.value ? parseIntPos(f.langostinoHembrasMaduras) : 0,
        langostinoHembrasImpregnadas: esLangostino.value ? parseIntPos(f.langostinoHembrasImpregnadas) : 0,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null),
);

const columnasTallas = computed<{ clave: ConteoClave; titulo: string; ayuda?: string }[]>(() => {
  if (!form.discriminaSexo) {
    return [{ clave: 'indeterminados', titulo: 'Ejemplares' }];
  }
  const cols: { clave: ConteoClave; titulo: string; ayuda?: string }[] = [];
  if (esLangostino.value) cols.push({ clave: 'langostinoMachosMaduros', titulo: 'M. mad.', ayuda: 'Machos maduros' });
  cols.push({ clave: 'machos', titulo: 'Machos' });
  cols.push({ clave: 'hembras', titulo: 'Hembras' });
  if (esLangostino.value) {
    cols.push({ clave: 'langostinoHembrasMaduras', titulo: 'H. mad.', ayuda: 'Hembras maduras' });
    cols.push({ clave: 'langostinoHembrasImpregnadas', titulo: 'H. impr.', ayuda: 'Hembras impregnadas' });
  }
  if (form.hayIndeterminados) cols.push({ clave: 'indeterminados', titulo: 'Indet.' });
  return cols;
});

const resumenTallasLive = computed(() => resumenTallas(frecuenciasValidas.value));
const rangoTxt = computed(() => {
  const freqs = frecuenciasValidas.value;
  if (!freqs.length) return '';
  const min = Math.min(...freqs.map((f) => f.tallaX10));
  const max = Math.max(...freqs.map((f) => f.tallaX10));
  return `${(min / 10).toFixed(1)} – ${(max / 10).toFixed(1)} ${form.unidadTalla}`;
});

const relacionesEspecie = computed(() =>
  (props.catalogos.relacionesLargoPeso ?? []).filter((r: any) => r.especieId === form.especieId),
);

const pesoEstimadoGVal = computed(() => {
  if (!relacionesEspecie.value.length || form.modoMedicion !== 0 || !frecuenciasValidas.value.length) return null;
  return pesoEstimadoG(frecuenciasValidas.value, relacionesEspecie.value, form.unidadTalla);
});

const pesoEstimadoTxt = computed(() =>
  pesoEstimadoGVal.value == null ? '—' : `${(pesoEstimadoGVal.value / 1000).toFixed(3).replace('.', ',')} kg`,
);

const estimadoEnUso = computed(
  () => pesoEstimadoGVal.value != null && kgAG(form.pesoMuestraKg) === pesoEstimadoGVal.value,
);

function usarPesoEstimado() {
  if (pesoEstimadoGVal.value == null) return;
  form.pesoMuestraKg = Number((pesoEstimadoGVal.value / 1000).toFixed(3));
}

const capturaEspecieLanceTxt = computed(() => {
  const cap = (props.lote.capturas ?? []).find(
    (c: any) => c.lanceId === form.lanceId && c.especieId === form.especieId,
  );
  if (!cap) return '—';
  const g = form.origen === 1 ? cap.descarteG : cap.capturaG;
  return g != null ? `${fmtKg(g)} kg` : '—';
});

const hallazgos = computed(() => {
  const esp = (props.catalogos.especies ?? []).find((e: any) => e.id === form.especieId);
  const pesoMuestraG = esLangostino.value
    ? form.pesoMachosKg != null || form.pesoHembrasKg != null
      ? Math.round(((form.pesoMachosKg ?? 0) + (form.pesoHembrasKg ?? 0)) * 1000)
      : null
    : kgAG(form.pesoMuestraKg);
  const intervaloX10 = Math.round((form.intervalo || 1) * 10);

  return validarMuestra(
    {
      especieId: form.especieId || null,
      origen: form.origen,
      mareaProductoId: form.origen === 2 ? form.mareaProductoId : null,
      categoria: form.origen === 2 ? (form.categoria || null) : null,
      pesoBrutoG: form.origen === 2 ? kgAG(form.pesoBrutoKg) : null,
      pesoMuestraG,
      pesoMachosG: esLangostino.value ? kgAG(form.pesoMachosKg) : null,
      pesoHembrasG: esLangostino.value ? kgAG(form.pesoHembrasKg) : null,
      pesoDescartadoG: esLangostino.value ? kgAG(form.pesoDescartadoKg) : null,
      ejemplaresDescartados: esLangostino.value ? form.ejemplaresDescartados : null,
      discriminaSexo: form.discriminaSexo,
      conEstadio: form.conEstadio,
      intervaloX10,
    },
    frecuenciasValidas.value,
    { codigoEspecie: esLangostino.value ? CODIGO_LANGOSTINO : esp?.codigoInidep },
  ).sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'error' ? -1 : 1));
});

const mensajeAdvertencias = computed(() => {
  const advs = hallazgos.value.filter((h) => h.nivel === 'advertencia');
  return `${advs.map((a) => `• ${a.mensaje}`).join('\n')}\n\n¿Guardar igual?`;
});

function intentarGuardar() {
  const errores = hallazgos.value.filter((h) => h.nivel === 'error');
  if (errores.length > 0) {
    toast.error(errores[0].mensaje);
    return;
  }
  const advs = hallazgos.value.filter((h) => h.nivel === 'advertencia');
  if (advs.length > 0) {
    confirmAdvertenciasAbierto.value = true;
    return;
  }
  void ejecutarGuardado();
}

async function confirmarGuardarConAdvertencias() {
  confirmAdvertenciasAbierto.value = false;
  await ejecutarGuardado();
}

async function ejecutarGuardado() {
  guardando.value = true;
  const pesoMuestraG = esLangostino.value
    ? form.pesoMachosKg != null || form.pesoHembrasKg != null
      ? Math.round(((form.pesoMachosKg ?? 0) + (form.pesoHembrasKg ?? 0)) * 1000)
      : null
    : kgAG(form.pesoMuestraKg);

  const payload = {
    lanceId: form.lanceId,
    especieId: form.especieId,
    origen: form.origen,
    mareaProductoId: form.origen === 2 ? form.mareaProductoId : null,
    categoria: form.origen === 2 ? (form.categoria || null) : null,
    pesoBrutoG: form.origen === 2 ? kgAG(form.pesoBrutoKg) : null,
    pesoMuestraG,
    pesoMachosG: esLangostino.value ? kgAG(form.pesoMachosKg) : null,
    pesoHembrasG: esLangostino.value ? kgAG(form.pesoHembrasKg) : null,
    pesoDescartadoG: esLangostino.value ? kgAG(form.pesoDescartadoKg) : null,
    ejemplaresDescartados: esLangostino.value ? form.ejemplaresDescartados : null,
    modoMedicion: form.modoMedicion,
    unidadTalla: form.unidadTalla,
    intervaloX10: Math.round((form.intervalo || 1) * 10),
    discriminaSexo: form.discriminaSexo,
    conEstadio: form.conEstadio,
    comentarios: form.comentarios || null,
    frecuencias: frecuenciasValidas.value,
  };

  try {
    if (props.muestra) {
      await datosMareaService.actualizarRegistro(props.lote.id, 'imp_muestras', props.muestra.id, payload);
      toast.success('Muestra actualizada.');
    } else {
      const creada = await datosMareaService.crearRegistro(props.lote.id, 'imp_muestras', {
        ...payload,
        numeroOrden: (props.lote.muestras?.length ?? 0) + 1,
      });
      if (creada?.id && payload.frecuencias.length > 0) {
        await datosMareaService.actualizarRegistro(props.lote.id, 'imp_muestras', creada.id, {
          frecuencias: payload.frecuencias,
        });
      }
      toast.success('Muestra creada.');
    }
    emit('actualizado');
    emit('cerrar', true);
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar la muestra.');
  } finally {
    guardando.value = false;
  }
}

async function recalcularPeso() {
  if (!props.muestra) return;
  try {
    const res = await datosMareaService.recalcularPesos(props.lote.id, true, props.muestra.id);
    if (res.actualizadas > 0) {
      toast.success('Peso recalculado.');
      emit('actualizado');
    } else {
      toast.info('Sin cambios (verifique relación largo-peso).');
    }
  } catch (e: any) {
    toast.error(e.message || 'Error al recalcular.');
  }
}
</script>
