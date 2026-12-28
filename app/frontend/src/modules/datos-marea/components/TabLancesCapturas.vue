<template>
  <div ref="contenedor" class="flex h-[calc(100vh-19rem)] min-h-[540px] gap-0" @keydown="teclas">
    <section
      v-if="sinEtapas"
      class="bg-surface rounded-2xl border border-border mx-auto h-fit max-w-xl p-6 text-center space-y-2"
    >
      <h2 class="text-lg font-black text-text">Lances</h2>
      <p class="text-sm text-text-muted">
        La marea no tiene etapas cargadas. Cargue la primera etapa en la pestaña <strong>Marea y Etapas</strong> antes de registrar lances.
      </p>
    </section>

    <ListaOBS
      v-else
      v-model:elegido="lanceSeleccionadoId"
      titulo="Lances"
      :columnas="columnas"
      :filas="filas"
      vacio="Todavía no hay lances en esta marea. Cargue el primero con «Agregar» (tecla Ins)."
      :ocupada="modalAbierto || !!diaAbierto || !!aEliminar"
      :readonly="!esPropietario"
      :style="conMapa ? { flex: `0 0 ${((1 - anchoMapa) * 100).toFixed(1)}%` } : undefined"
      @agregar="abrirForm(null)"
      @editar="abrirForm($event)"
      @eliminar="confirmarEliminar($event)"
    >
      <template #herramientas>
        <button
          type="button"
          :aria-pressed="conMapa"
          @click="conMapa = !conMapa"
          :class="[
            'px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors',
            conMapa
              ? 'border-primary/40 bg-primary/10 text-primary'
              : 'border-border bg-surface text-text hover:bg-surface-muted',
          ]"
          :title="conMapa ? 'Ocultar el mapa (M)' : 'Mostrar el mapa (M)'"
        >
          Mapa
        </button>
        <button
          type="button"
          :disabled="!lanceSeleccionadoId"
          @click="lanceSeleccionadoId && emit('ver-muestras', lanceSeleccionadoId)"
          class="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold disabled:opacity-40 disabled:pointer-events-none transition-colors"
          title="Ver las muestras de tallas del lance elegido"
        >
          Muestras
        </button>
        <template v-if="esPoteras && esPropietario">
          <button type="button" class="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold" @click="abrirDia(null)">
            Día sin pesca
          </button>
          <button
            type="button"
            :disabled="!faltantes.length"
            class="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold disabled:opacity-40 disabled:pointer-events-none"
            title="Cargar uno por uno los días sin lance ni día sin pesca"
            @click="abrirDia(null, true)"
          >
            Completar días ({{ faltantes.length }})
          </button>
        </template>
      </template>
    </ListaOBS>

    <template v-if="!sinEtapas && conMapa">
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Ancho del mapa (flechas izquierda y derecha)"
        tabindex="0"
        :aria-valuenow="Math.round(anchoMapa * 100)"
        aria-valuemin="25"
        aria-valuemax="75"
        class="group flex w-3 shrink-0 cursor-col-resize touch-none items-center justify-center focus:outline-none"
        @pointerdown="arrastrarDivisor"
        @keydown="teclasDivisor"
        @dblclick="anchoMapa = ANCHO_INICIAL"
      >
        <span class="bg-border group-hover:bg-primary group-focus-visible:bg-primary h-12 w-1 rounded-full transition-colors" />
      </div>
      <div class="min-w-0 flex-1">
        <MapaLances
          :lances="lote.lances ?? []"
          :elegido="lanceSeleccionadoId"
          :buque-id="lote.marea?.buqueId"
          :palangres="lote.lancesPalangre ?? []"
          @elegir="elegirDesdeMapa"
          @abrir="abrirDesdeMapa"
        />
      </div>
    </template>

    <FormLanceArrastre
      v-if="modalAbierto && esArrastre"
      :lote="lote"
      :catalogos="catalogos"
      :lance="lanceEditando"
      :es-propietario="esPropietario"
      :campo-inicial="campoAlAbrir"
      :registro-inicial="registroAlAbrir"
      @cerrar="cerrarForm()"
      @actualizado="emit('actualizado')"
    />
    <FormLancePalangre
      v-if="modalAbierto && esPalangre"
      :lote="lote"
      :catalogos="catalogos"
      :lance="lanceEditando"
      :es-propietario="esPropietario"
      :campo-inicial="campoAlAbrir"
      :registro-inicial="registroAlAbrir"
      @cerrar="cerrarForm()"
      @actualizado="emit('actualizado')"
    />
    <FormLancePotera
      v-if="modalAbierto && esPoteras"
      :lote="lote"
      :catalogos="catalogos"
      :lance="lanceEditando"
      :es-propietario="esPropietario"
      :campo-inicial="campoAlAbrir"
      @cerrar="cerrarForm()"
      @actualizado="emit('actualizado')"
    />
    <FormJornada
      v-if="diaAbierto"
      :lote="lote"
      :jornada="diaAbierto.jornada"
      :faltantes="diaAbierto.faltantes"
      :es-propietario="esPropietario"
      :campo-inicial="diaAbierto.campo"
      @cerrar="diaAbierto = null"
      @actualizado="emit('actualizado')"
    />

    <DialogoEliminar :lote-id="lote.id" :registro="aEliminar" @cerrar="aEliminar = null" @eliminado="emit('actualizado')" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { diasFaltantesDeEtapa, NOTAS_JORNADA } from '../domain';
import { reposoMinutos } from '../domain/palangre';
import { illexDe } from '../obs-ui/calamar';
import { hoy } from '../obs-ui/formato';
import { diezMilesimasATexto } from '../lib/coordenada';
import datosMareaService from '../services/datos-marea.service';
import { fmtFecha, fmtFechaUI, fmtHora, fmtKg } from '../types/correccion.types';
import DialogoEliminar, { type RegistroAEliminar } from './DialogoEliminar.vue';
import FormLanceArrastre from './obs/FormLanceArrastre.vue';
import FormJornada from './obs/FormJornada.vue';
import FormLancePalangre from './obs/FormLancePalangre.vue';
import FormLancePotera from './obs/FormLancePotera.vue';
import ListaOBS, { type ColumnaOBS } from './obs/ListaOBS.vue';
import MapaLances from './obs/MapaLances.vue';

const props = defineProps<{
  lote: any;
  catalogos: any;
  esPropietario: boolean;
  lanceInicialId?: string | null;
  /** Campo y registro del hallazgo desde el que se llegó: el formulario se abre ahí. */
  campoInicial?: string | null;
  registroInicial?: string | null;
}>();

const emit = defineEmits<{
  (e: 'actualizado'): void;
  (e: 'ver-muestras', lanceId: string): void;
}>();

const contenedor = ref<HTMLElement | null>(null);
const lanceSeleccionadoId = ref<string | null>(null);
const modalAbierto = ref(false);
const lanceEditando = ref<any | null>(null);
const aEliminar = ref<RegistroAEliminar | null>(null);

const sinEtapas = computed(() => !(props.lote.etapas?.length > 0));
const esPalangre = computed(() => props.lote.mareaDatos?.tipoArte === 'palangre');
const esArrastre = computed(() => props.lote.mareaDatos?.tipoArte === 'arrastre');
const esPoteras = computed(() => props.lote.mareaDatos?.tipoArte === 'poteras');

// ── Poteras: la lista va por día, con los días sin pesca entre los lances ──
const diaAbierto = ref<{ jornada: any | null; faltantes: string[]; campo: string | null } | null>(null);
const faltantes = computed(() => {
  if (!esPoteras.value) return [];
  const registrados = [...(props.lote.lances ?? []), ...(props.lote.jornadasSinPesca ?? [])].map((x: any) => fmtFecha(x.fecha));
  return (props.lote.etapas ?? []).flatMap((e: any) =>
    diasFaltantesDeEtapa({ fechaZarpada: fmtFecha(e.fechaZarpada), fechaArribo: fmtFecha(e.fechaArribo) || null }, registrados, hoy()),
  );
});
function abrirDia(jornada: any | null, completar = false, campo: string | null = null) {
  diaAbierto.value = { jornada, faltantes: completar ? faltantes.value : [], campo };
}
const filas = computed(() => {
  if (!esPoteras.value) return lancesEnriquecidos.value;
  const illex = illexDe(props.catalogos);
  const lances = lancesEnriquecidos.value.map((l: any) => {
    const potera = (props.lote.lancesPotera ?? []).find((x: any) => x.lanceId === l.id);
    const calamarG = (props.lote.capturas ?? [])
      .filter((c: any) => c.lanceId === l.id && c.especieId === illex)
      .reduce((s: number, c: any) => s + (c.datoCapturaX100 ?? 0) * 10, 0);
    return { ...l, potera, calamarG };
  });
  const dias = (props.lote.jornadasSinPesca ?? []).map((j: any) => ({
    ...j,
    esDia: true,
    gradosLatIni: j.gradosLat,
    minutosLatIniX100: j.minutosLatX100,
    gradosLonIni: j.gradosLon,
    minutosLonIniX100: j.minutosLonX100,
  }));
  return [...lances, ...dias].sort((a: any, b: any) => fmtFecha(a.fecha).localeCompare(fmtFecha(b.fecha)) || (a.nroLance ?? 0) - (b.nroLance ?? 0));
});
const actividad = (f: any) => (f.esDia ? (NOTAS_JORNADA.find((n) => n.codigo === f.nota)?.texto ?? f.nota) : 'Pesca');
const campoAlAbrir = ref<string | null>(null);
const registroAlAbrir = ref<string | null>(null);

// Divisor y toggle del mapa (persistido en localStorage)
const CLAVE_MAPA = 'sigma.obs.lances.mapa';
const CLAVE_ANCHO = 'sigma.obs.lances.mapa.ancho';
const conMapa = ref(localStorage.getItem(CLAVE_MAPA) !== '0');
const ANCHO_MINIMO = 0.25;
const ANCHO_MAXIMO = 0.75;
const ANCHO_INICIAL = 1 / 3;
const limitar = (f: number) => Math.min(ANCHO_MAXIMO, Math.max(ANCHO_MINIMO, f));
const anchoMapa = ref(limitar(Number(localStorage.getItem(CLAVE_ANCHO)) || ANCHO_INICIAL));
watch(conMapa, (v) => localStorage.setItem(CLAVE_MAPA, v ? '1' : '0'));
watch(anchoMapa, (v) => localStorage.setItem(CLAVE_ANCHO, v.toFixed(3)));

function arrastrarDivisor(e: PointerEvent) {
  const divisor = e.currentTarget as HTMLElement;
  if (!contenedor.value) return;
  const caja = contenedor.value.getBoundingClientRect();
  divisor.setPointerCapture(e.pointerId);
  const mover = (m: PointerEvent) => {
    anchoMapa.value = limitar((caja.right - m.clientX) / caja.width);
  };
  divisor.addEventListener('pointermove', mover);
  divisor.addEventListener('pointerup', () => divisor.removeEventListener('pointermove', mover), { once: true });
}

function teclasDivisor(e: KeyboardEvent) {
  const paso = e.key === 'ArrowLeft' ? 0.05 : e.key === 'ArrowRight' ? -0.05 : 0;
  if (!paso) return;
  e.preventDefault();
  anchoMapa.value = limitar(anchoMapa.value + paso);
}

function teclas(e: KeyboardEvent) {
  if (e.key.toLowerCase() !== 'm' || e.ctrlKey || e.altKey || e.metaKey || modalAbierto.value) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
  e.preventDefault();
  conMapa.value = !conMapa.value;
}

watch(
  () => props.lanceInicialId,
  (id) => {
    const dia = id ? (props.lote.jornadasSinPesca ?? []).find((j: any) => j.id === id) : null;
    if (dia) {
      lanceSeleccionadoId.value = dia.id;
      abrirDia(dia, false, props.campoInicial ?? null);
      return;
    }
    const lance = id ? (props.lote.lances ?? []).find((l: any) => l.id === id) : null;
    if (!lance) return;
    lanceSeleccionadoId.value = lance.id;
    if (props.campoInicial) {
      abrirForm(lance);
      campoAlAbrir.value = props.campoInicial;
      registroAlAbrir.value = props.registroInicial ?? null;
    }
  },
  { immediate: true },
);

const coordTxt = (g: number | null | undefined, m: number | null | undefined) =>
  g != null && m != null ? diezMilesimasATexto(g * 10000 + m) : '';

const artesMap = computed(() => {
  const map = new Map<string, string>();
  for (const a of props.catalogos.artes ?? []) map.set(a.id, a.nombre);
  return map;
});

const lancesEnriquecidos = computed(() => {
  const capturasPorLance = new Map<string, number>();
  for (const c of props.lote.capturas ?? []) {
    capturasPorLance.set(c.lanceId, (capturasPorLance.get(c.lanceId) ?? 0) + 1);
  }
  const muestrasPorLance = new Map<string, number>();
  for (const m of props.lote.muestras ?? []) {
    muestrasPorLance.set(m.lanceId, (muestrasPorLance.get(m.lanceId) ?? 0) + 1);
  }
  const palMap = new Map<string, any>();
  for (const p of props.lote.lancesPalangre ?? []) palMap.set(p.lanceId, p);
  const etapas = props.lote.etapas ?? [];

  return [...(props.lote.lances ?? [])]
    .sort((a: any, b: any) => Number(a.nroLance) - Number(b.nroLance))
    .map((l: any) => {
      const fStr = l.fecha ? String(l.fecha).slice(0, 10) : '';
      const etapaIdx = etapas.findIndex((et: any) => {
        const z = et.fechaZarpada ? String(et.fechaZarpada).slice(0, 10) : '';
        const ar = et.fechaArribo ? String(et.fechaArribo).slice(0, 10) : '';
        return (!z || fStr >= z) && (!ar || fStr <= ar);
      });
      return {
        ...l,
        etapaNro: etapaIdx >= 0 ? (etapas[etapaIdx].numero ?? etapaIdx + 1) : '—',
        arteNombre: l.arteId ? (artesMap.value.get(l.arteId) ?? '—') : '—',
        cantCapturas: capturasPorLance.get(l.id) ?? 0,
        cantMuestras: muestrasPorLance.get(l.id) ?? 0,
        palangre: palMap.get(l.id) ?? null,
      };
    });
});

function reposo(l: any): string {
  const min = l.palangre ? reposoMinutos(l, l.palangre) : null;
  return min === null || min < 0 ? '' : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} h`;
}

const todas: ColumnaOBS<any>[] = [
  { titulo: 'Nº', valor: (l) => l.nroLance, numerica: true },
  { titulo: 'Etapa', valor: (l) => l.etapaNro, numerica: true },
  { titulo: 'Fecha', valor: (l) => fmtFechaUI(l.fecha) },
  { titulo: 'Inicio', valor: (l) => fmtHora(l.horaIni) },
  { titulo: 'Fin', valor: (l) => fmtHora(l.horaFin) },
  { titulo: 'Latitud', valor: (l) => coordTxt(l.gradosLatIni, l.minutosLatIniX100) },
  { titulo: 'Longitud', valor: (l) => coordTxt(l.gradosLonIni, l.minutosLonIniX100) },
  { titulo: 'Arte', valor: (l) => l.arteNombre, clase: 'max-w-40 truncate' },
  { titulo: 'Captura kg', valor: (l) => fmtKg(l.capturaTotalG), numerica: true },
  { titulo: 'Especies', valor: (l) => l.cantCapturas, numerica: true },
  { titulo: 'Muestras', valor: (l) => l.cantMuestras || '', numerica: true },
];

const reducidas: ColumnaOBS<any>[] = [
  todas[0]!,
  todas[2]!,
  todas[3]!,
  { titulo: 'Lat. final', valor: (l) => coordTxt(l.gradosLatFin, l.minutosLatFinX100) },
  { titulo: 'Lon. final', valor: (l) => coordTxt(l.gradosLonFin, l.minutosLonFinX100) },
  todas[8]!,
];

const dePalangre: ColumnaOBS<any>[] = [
  todas[0]!,
  todas[1]!,
  { titulo: 'Filado', valor: (l) => fmtFechaUI(l.fecha) },
  todas[3]!,
  { titulo: 'Virado', valor: (l) => (l.palangre?.fechaVirado ? fmtFechaUI(l.palangre.fechaVirado) : '') },
  { titulo: 'Reposo', valor: reposo, numerica: true },
  { titulo: 'Anzuelos', valor: (l) => l.palangre?.anzuelosTotal ?? '', numerica: true },
  todas[8]!,
  todas[9]!,
];

const reducidasDePalangre: ColumnaOBS<any>[] = [todas[0]!, dePalangre[2]!, dePalangre[4]!, todas[8]!];

const dePoteras: ColumnaOBS<any>[] = [
  { titulo: 'Nº', valor: (f) => f.nroLance ?? '', numerica: true },
  { titulo: 'Fecha', valor: (f) => fmtFechaUI(f.fecha) },
  { titulo: 'Actividad', valor: actividad },
  { titulo: 'Inicio', valor: (f) => (f.esDia ? '' : fmtHora(f.horaIni)) },
  { titulo: 'Latitud', valor: (f) => coordTxt(f.gradosLatIni, f.minutosLatIniX100) },
  { titulo: 'Longitud', valor: (f) => coordTxt(f.gradosLonIni, f.minutosLonIniX100) },
  { titulo: 'Líneas', valor: (f) => f.potera?.numeroLineas ?? '', numerica: true },
  { titulo: 'Calamar kg', valor: (f) => (f.esDia ? '' : fmtKg(f.calamarG)), numerica: true },
  { titulo: 'Otras kg', valor: (f) => (f.esDia || f.capturaTotalG == null ? '' : fmtKg(f.capturaTotalG - f.calamarG)), numerica: true },
  { titulo: 'Muestras', valor: (f) => f.cantMuestras || '', numerica: true },
];
const reducidasDePoteras: ColumnaOBS<any>[] = [dePoteras[0]!, dePoteras[1]!, dePoteras[2]!, dePoteras[7]!];

const columnas = computed(() => {
  if (esPoteras.value) return conMapa.value ? reducidasDePoteras : dePoteras;
  if (esPalangre.value) return conMapa.value ? reducidasDePalangre : dePalangre;
  return conMapa.value ? reducidas : todas;
});

async function elegirDesdeMapa(id: string) {
  lanceSeleccionadoId.value = id;
  await nextTick();
  contenedor.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}

function abrirDesdeMapa(id: string) {
  const l = (props.lote.lances ?? []).find((x: any) => x.id === id);
  if (l) abrirForm(l);
}

function abrirForm(l: any | null) {
  if (l?.esDia) return abrirDia(l);
  campoAlAbrir.value = null;
  registroAlAbrir.value = null;
  lanceEditando.value = l;
  modalAbierto.value = true;
}

function cerrarForm(guardado?: boolean) {
  modalAbierto.value = false;
  if (guardado) emit('actualizado');
}

function confirmarEliminar(l: any) {
  if (l.esDia) {
    aEliminar.value = { tabla: 'imp_jornadas_sin_pesca', id: l.id, etiqueta: `el día sin pesca del ${fmtFechaUI(l.fecha)}` };
    return;
  }
  aEliminar.value = { tabla: 'imp_lances', id: l.id, etiqueta: `el lance ${l.nroLance}` };
}
</script>
