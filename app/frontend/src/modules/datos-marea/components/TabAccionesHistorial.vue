<template>
  <div class="space-y-6">
    <div v-if="esPropietario" class="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
      <section v-for="t in tarjetas" :key="t.id" v-form-nav class="bg-surface rounded-2xl border border-border shadow-theme-xs p-5 flex flex-col gap-3">
        <div>
          <h3 class="text-sm font-black tracking-tight text-text">{{ t.titulo }}</h3>
          <p class="text-xs text-text-muted leading-relaxed mt-1">{{ t.texto }}</p>
        </div>

        <template v-if="t.id === 'especie'">
          <div>
            <label :class="ETIQUETA">Especie a reemplazar</label>
            <SearchableSelect v-model="especie.origen" :options="especiesDeLaMarea" placeholder="Seleccione..." />
          </div>
          <div>
            <label :class="ETIQUETA">Por esta otra</label>
            <SearchableSelect v-model="especie.destino" :options="opcionesEspecies" placeholder="Seleccione..." />
          </div>
        </template>

        <div v-else-if="t.id === 'fechas'" class="grid grid-cols-3 gap-3">
          <div><label for="fechas-desde" :class="ETIQUETA">Desde lance</label><input id="fechas-desde" v-model.number="fechas.desde" type="number" min="1" :class="CAMPO" /></div>
          <div><label for="fechas-hasta" :class="ETIQUETA">Hasta lance</label><input id="fechas-hasta" v-model.number="fechas.hasta" type="number" min="1" :class="CAMPO" /></div>
          <div><label for="fechas-dias" :class="ETIQUETA">Días (+/−)</label><input id="fechas-dias" v-model.number="fechas.dias" type="number" :class="CAMPO" /></div>
        </div>

        <template v-else-if="t.id === 'descartes'">
          <div class="grid grid-cols-2 gap-3">
            <div><label for="descartes-desde" :class="ETIQUETA">Desde lance</label><input id="descartes-desde" v-model.number="descartes.desde" type="number" min="1" :class="CAMPO" /></div>
            <div><label for="descartes-hasta" :class="ETIQUETA">Hasta lance</label><input id="descartes-hasta" v-model.number="descartes.hasta" type="number" min="1" :class="CAMPO" /></div>
          </div>
          <div>
            <label :class="ETIQUETA">Unidad correcta</label>
            <SelectInput :model-value="descartes.unidad" :options="UNIDADES" @update:model-value="(v) => (descartes.unidad = Number(v) as 0 | 1)" />
          </div>
          <fieldset class="space-y-1.5 text-xs text-text">
            <legend class="sr-only">Qué hacer con el número</legend>
            <label class="flex items-start gap-2 cursor-pointer">
              <input v-model="descartes.conservar" type="radio" :value="true" class="mt-0.5 text-primary focus:ring-primary" />
              <span>El número está bien y la unidad, mal: 20 kg pasa a ser 20 %.</span>
            </label>
            <label class="flex items-start gap-2 cursor-pointer">
              <input v-model="descartes.conservar" type="radio" :value="false" class="mt-0.5 text-primary focus:ring-primary" />
              <span>El dato está bien: pasarlo a la cantidad equivalente.</span>
            </label>
          </fieldset>
        </template>

        <template v-else-if="t.id === 'artes'">
          <div>
            <label :class="ETIQUETA">Conservar</label>
            <SelectInput :model-value="artes.destino" :options="opcionesArtes" @update:model-value="(v) => (artes.destino = v)" />
          </div>
          <fieldset>
            <legend :class="ETIQUETA">Reemplazar y quitar</legend>
            <label v-for="a in artesDelLote.filter((x) => x.id !== artes.destino)" :key="a.id" class="flex items-center gap-2 text-xs text-text py-0.5 cursor-pointer">
              <input v-model="artes.origenes" type="checkbox" :value="a.id" class="w-4 h-4 rounded border-border text-primary focus:ring-primary" />
              {{ a.nombre }}
            </label>
          </fieldset>
        </template>

        <template v-else-if="t.id === 'factor'">
          <div>
            <label :class="ETIQUETA">Producto</label>
            <SelectInput :model-value="factor.id" :options="opcionesProductos" @update:model-value="elegirProducto" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div><label for="factor-nuevo" :class="ETIQUETA">Factor correcto</label><input id="factor-nuevo" v-model.number="factor.valor" type="number" step="0.01" min="0.01" :class="CAMPO" /></div>
            <div><label for="factor-buque" :class="ETIQUETA">Factor del buque</label><input id="factor-buque" v-model.number="factor.buque" type="number" step="0.01" min="0.01" :class="CAMPO" /></div>
          </div>
          <div>
            <label :class="ETIQUETA">Desde el día (vacío: en toda la marea)</label>
            <DatePicker v-model="factor.desde" :show-time="false" />
          </div>
        </template>

        <button
          type="button"
          data-allow-enter
          :disabled="!t.datos"
          class="mt-auto self-start px-4 py-2 rounded-lg bg-primary text-primary-fg hover:opacity-90 disabled:opacity-40 text-xs font-bold shadow-theme-xs transition-all"
          @click="propuesta = { titulo: t.titulo, accion: t.accion, datos: t.datos!, detalle: t.detalle }"
        >
          Ver qué cambiaría
        </button>
      </section>
    </div>

    <HistorialOperaciones :lote="lote" :es-propietario="esPropietario" @actualizado="emit('actualizado')" />
    <HistorialObservador v-if="coordina" :lote-id="lote.id" />
    <DialogoAccionMasiva :lote-id="lote.id" :accion="propuesta" @cerrar="propuesta = null" @aplicada="aplicada" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import DatePicker from '@/components/common/DatePicker.vue';
import SearchableSelect from '@/components/common/SearchableSelect.vue';
import SelectInput from '@/components/common/SelectInput.vue';
import { aEscala, fmtFecha, fmtKg } from '../types/correccion.types';
import type { AccionMasiva } from '../types/operaciones.types';
import DialogoAccionMasiva, { type AccionPropuesta } from './DialogoAccionMasiva.vue';
import HistorialObservador from './HistorialObservador.vue';
import HistorialOperaciones from './HistorialOperaciones.vue';
import { ValidRoles } from '@/modules/auth/interfaces/roles.enum';
import { useAuthStore } from '@/modules/auth/stores/auth.store';

const props = defineProps<{ lote: any; catalogos: any; esPropietario: boolean }>();
const emit = defineEmits<{ (e: 'actualizado'): void }>();

const authStore = useAuthStore();
const coordina = computed(() => authStore.user?.roles.some((rol) => rol === ValidRoles.admin || rol === ValidRoles.coordinador));

const ETIQUETA = 'block text-[11px] font-bold text-text-muted mb-1';
const CAMPO = 'w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-text outline-none focus:border-primary';
const UNIDADES = [
  { value: 0, label: 'kg' },
  { value: 1, label: '%' },
];

interface Tarjeta {
  id: string;
  titulo: string;
  texto: string;
  accion: AccionMasiva;
  /** Lo que se manda, o nulo si todavía falta completar algo. */
  datos: Record<string, unknown> | null;
  detalle?: AccionPropuesta['detalle'];
}

const propuesta = ref<AccionPropuesta | null>(null);
const ultimoLance = computed(() => Math.max(1, ...(props.lote.lances ?? []).map((l: any) => l.nroLance)));
const especie = reactive({ origen: null as string | null, destino: null as string | null });
const fechas = reactive({ desde: 1, hasta: ultimoLance.value, dias: 0 });
const descartes = reactive({ desde: 1, hasta: ultimoLance.value, unidad: 1 as 0 | 1, conservar: true });
const artes = reactive({ destino: '', origenes: [] as string[] });
const factor = reactive({ id: '', valor: null as number | null, buque: null as number | null, desde: null as string | null });

const nombreEspecie = computed(() => new Map<string, string>((props.catalogos.especies ?? []).map((e: any) => [e.id, e.nombreVulgar])));
const opcionesEspecies = computed(() =>
  (props.catalogos.especies ?? []).map((e: any) => ({ value: e.id, label: e.nombreCientifico ? `${e.nombreVulgar} (${e.nombreCientifico})` : e.nombreVulgar })),
);
const especiesDeLaMarea = computed(() => {
  const { capturas = [], muestras = [], productos = [], remanentes = [], etapas = [] } = props.lote;
  const usadas = new Set([...capturas, ...muestras, ...productos, ...remanentes].map((x: any) => x.especieId).concat(etapas.map((e: any) => e.especieObjetivoId)));
  return opcionesEspecies.value.filter((o: any) => usadas.has(o.value));
});

const esPalangre = computed(() => props.lote.mareaDatos?.tipoArte === 'palangre');
const artesDelLote = computed<any[]>(() => (esPalangre.value ? props.lote.palangres : props.lote.redes) ?? []);
const opcionesArtes = computed(() => [{ value: '', label: 'Seleccione...' }, ...artesDelLote.value.map((a) => ({ value: a.id, label: a.nombre }))]);

const opcionesProductos = computed(() => [
  { value: '', label: 'Seleccione...' },
  ...(props.lote.productos ?? []).map((p: any) => {
    const codigo = (props.catalogos.productos ?? []).find((x: any) => x.id === p.productoId)?.codigo ?? '—';
    const actual = p.factorConversionX100 != null ? (p.factorConversionX100 / 100).toLocaleString('es-AR') : 'sin factor';
    return { value: p.id, label: `${nombreEspecie.value.get(p.especieId) ?? '—'} · ${codigo} (${actual})${p.enDesuso ? ', en desuso' : ''}` };
  }),
]);

function elegirProducto(id: string) {
  const p = (props.lote.productos ?? []).find((x: any) => x.id === id);
  factor.id = id;
  factor.valor = p?.factorConversionX100 != null ? p.factorConversionX100 / 100 : null;
  factor.buque = p?.factorBuqueX100 != null ? p.factorBuqueX100 / 100 : null;
}

const lancesConDescarte = computed(() =>
  (props.lote.lances ?? []).filter((l: any) => l.nroLance >= descartes.desde && l.nroLance <= descartes.hasta).map((l: any) => l.id),
);

const tarjetas = computed<Tarjeta[]>(() => {
  const origenIds = artes.origenes.filter((id) => id !== artes.destino);
  const lista: (Tarjeta | false)[] = [
    {
      id: 'especie',
      titulo: 'Reemplazar una especie',
      texto: 'La cambia por otra en capturas, muestras, productos, declarados sin procesar y etapas.',
      accion: 'reemplazar-especie',
      datos: especie.origen && especie.destino && especie.origen !== especie.destino ? { especieOrigenId: especie.origen, especieDestinoId: especie.destino } : null,
    },
    {
      id: 'fechas',
      titulo: 'Mover fechas de lances',
      texto: 'Corre la misma cantidad de días los lances con sus muestras y su producción.',
      accion: 'desplazar-fechas',
      datos: Number.isInteger(fechas.dias) && fechas.dias !== 0 && fechas.desde >= 1 && fechas.hasta >= fechas.desde
        ? { nroLanceDesde: fechas.desde, nroLanceHasta: fechas.hasta, diasDelta: fechas.dias }
        : null,
    },
    {
      id: 'pesos',
      titulo: 'Recalcular pesos de muestras',
      texto: 'Propone el peso de cada muestra por la relación largo-peso de su especie.',
      accion: 'recalcular-pesos',
      datos: {},
      detalle: (pesos: any[]) =>
        pesos
          .filter((p) => p.pesoEstimadoG !== null && p.pesoEstimadoG !== p.pesoActualG)
          .map((p) => `${p.especie}, ${p.muestra}: ${fmtKg(p.pesoActualG)} → ${fmtKg(p.pesoEstimadoG)} kg`),
    },
    !esPalangre.value && {
      id: 'descartes',
      titulo: 'Corregir la unidad de los descartes',
      texto: 'Para descartes cargados en kg que eran porcentajes, o al revés.',
      accion: 'convertir-descartes',
      datos: lancesConDescarte.value.length ? { lanceIds: lancesConDescarte.value, tipoDestino: descartes.unidad, conservarNumero: descartes.conservar } : null,
    },
    artesDelLote.value.length > 1 && {
      id: 'artes',
      titulo: esPalangre.value ? 'Unificar palangres' : 'Unificar redes',
      texto: 'Sus lances pasan a la que se conserva, sin cambiar lo medido en cada uno.',
      accion: 'unificar-artes',
      datos: artes.destino && origenIds.length ? { tipo: esPalangre.value ? 'palangre' : 'red', destinoId: artes.destino, origenIds } : null,
    },
    (props.lote.productos ?? []).length > 0 && {
      id: 'factor',
      titulo: 'Cambiar un factor de conversión',
      texto: 'Lo corrige en toda la marea o, con una fecha, solo desde ese día: lo anterior conserva el suyo.',
      accion: 'cambiar-factor',
      datos: factor.id && (aEscala(factor.valor, 100) ?? 0) > 0
        ? {
            mareaProductoId: factor.id,
            factorConversionX100: aEscala(factor.valor, 100),
            factorBuqueX100: aEscala(factor.buque, 100),
            desde: fmtFecha(factor.desde) || undefined,
          }
        : null,
    },
  ];
  return lista.filter((t): t is Tarjeta => !!t);
});

function aplicada() {
  Object.assign(especie, { origen: null, destino: null });
  Object.assign(artes, { destino: '', origenes: [] });
  Object.assign(factor, { id: '', valor: null, buque: null, desde: null });
  fechas.dias = 0;
  emit('actualizado');
}
</script>
