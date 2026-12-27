<template>
  <div ref="contenedor" class="flex flex-col gap-3 lg:h-[calc(100vh-19rem)] lg:min-h-[540px] lg:flex-row lg:gap-0">
    <!-- Lista izquierda de producción -->
    <ListaOBS
      ref="lista"
      class="max-lg:h-[70vh] max-lg:flex-none"
      v-model:elegido="prodSeleccionadaId"
      titulo="Producción"
      :columnas="columnas"
      :filas="produccionesEnriquecidas"
      vacio="Todavía no hay registros de producción en esta marea."
      :filtro-fecha="true"
      :ocupada="!!abierto || !!aEliminar"
      :readonly="!esPropietario"
      @agregar="abrirNuevaProd"
      @editar="abrirEditarProd($event)"
      @eliminar="pedirEliminarProd($event)"
    >
      <template #herramientas>
        <button
          v-if="hayLangostino && esPropietario"
          type="button"
          @click="abrirDia('langostino')"
          class="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold transition-colors"
        >
          Langostino por día
        </button>
        <button
          v-if="hayBolsas && esPropietario"
          type="button"
          @click="abrirDia('bolsas')"
          class="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold transition-colors"
        >
          Merluza negra por día
        </button>
      </template>
    </ListaOBS>

    <!-- Divisor arrastrable -->
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Ancho de la barra de control"
      tabindex="0"
      class="group hidden w-3 shrink-0 cursor-col-resize lg:flex touch-none items-center justify-center focus:outline-none"
      @pointerdown="arrastrarDivisor"
      @keydown="teclasDivisor"
      @dblclick="anchoLateral = ANCHO_INICIAL"
    >
      <span class="bg-border group-hover:bg-primary group-focus-visible:bg-primary h-12 w-1 rounded-full transition-colors" />
    </div>

    <!-- Barra lateral derecha: Especies y Productos + Resumen merluza negra + Balance diario -->
    <aside
      class="flex min-w-0 shrink-0 flex-col gap-3 lg:min-h-0 lg:w-[var(--ancho)] lg:overflow-hidden"
      :style="{ '--ancho': `${anchoLateral}px` }"
    >
      <PanelCombinaciones :combinaciones="combinaciones" :es-propietario="esPropietario" @editar="abrirComb" @eliminar="pedirEliminarComb" />
      <ResumenBolsas v-if="hayBolsas" :combinaciones="combinaciones" :registros="produccionesEnriquecidas" />
      <BalanceDiario class="max-lg:h-[60vh] max-lg:flex-none" :lote="lote" :es-propietario="esPropietario" @actualizado="emit('actualizado')" />
    </aside>

    <FormProduccion v-if="abierto?.tipo === 'registro'" :lote="lote" :catalogos="catalogos" :es-propietario="esPropietario" :registro="abierto.registro"
      :propuesta="abierto.propuesta" :campo-inicial="abierto.campo" @cerrar="abierto = null" @actualizado="emit('actualizado')" />
    <FormCombinacion v-else-if="abierto?.tipo === 'combinacion'" :lote="lote" :catalogos="catalogos" :es-propietario="esPropietario" :combinacion="abierto.combinacion"
      @cerrar="abierto = null" @actualizado="emit('actualizado')" />
    <FormProduccionDia v-else-if="abierto?.tipo === 'langostino'" :lote="lote" :catalogos="catalogos" :es-propietario="esPropietario" :fecha-inicial="abierto.fecha"
      @cerrar="abierto = null" @actualizado="emit('actualizado')" />
    <FormBolsasDia v-else-if="abierto?.tipo === 'bolsas'" :lote="lote" :catalogos="catalogos" :es-propietario="esPropietario" :fecha-inicial="abierto.fecha"
      @cerrar="abierto = null" @actualizado="emit('actualizado')" />

    <DialogoEliminar :lote-id="lote.id" :registro="aEliminar" @cerrar="aEliminar = null" @eliminado="emit('actualizado')" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { combinacionesDe, dia, diaSiguienteA, hoy, type Combinacion } from '../obs-ui/produccion';
import { fmtFechaUI, fmtKg } from '../types/correccion.types';
import DialogoEliminar, { type RegistroAEliminar } from './DialogoEliminar.vue';
import FormBolsasDia from './obs/FormBolsasDia.vue';
import FormCombinacion from './obs/FormCombinacion.vue';
import FormProduccion from './obs/FormProduccion.vue';
import FormProduccionDia from './obs/FormProduccionDia.vue';
import ListaOBS, { type ColumnaOBS } from './obs/ListaOBS.vue';
import BalanceDiario from './produccion/BalanceDiario.vue';
import PanelCombinaciones from './produccion/PanelCombinaciones.vue';
import ResumenBolsas from './produccion/ResumenBolsas.vue';

const props = defineProps<{
  lote: any;
  catalogos: any;
  esPropietario: boolean;
  fechaFiltroInicial?: string | null;
  /** Registro que pidió corregir la validación. */
  foco?: { tabla: string; registroId: string | null; campo: string | null } | null;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void; (e: 'foco-usado'): void }>();

type Formulario =
  | { tipo: 'registro'; registro: any | null; propuesta?: { fecha?: string; mareaProductoId?: string | null; lanceId?: string | null }; campo?: string | null }
  | { tipo: 'combinacion'; combinacion: Combinacion | null }
  | { tipo: 'langostino' | 'bolsas'; fecha: string };

const contenedor = ref<HTMLElement | null>(null);
const lista = ref<{ mostrar: (fecha: string) => void } | null>(null);
const prodSeleccionadaId = ref<string | null>(null);
const abierto = ref<Formulario | null>(null);
const aEliminar = ref<RegistroAEliminar | null>(null);

const CLAVE_ANCHO = 'sigma.obs.produccion.lateral';
const ANCHO_MINIMO = 320;
const ANCHO_INICIAL = 480;
const limitar = (px: number) => Math.round(Math.min(Math.max(ANCHO_MINIMO, px), (contenedor.value?.clientWidth ?? 1300) * 0.6));
const anchoLateral = ref(Math.max(ANCHO_MINIMO, Number(localStorage.getItem(CLAVE_ANCHO)) || ANCHO_INICIAL));
watch(anchoLateral, (v) => localStorage.setItem(CLAVE_ANCHO, String(Math.round(v))));

function arrastrarDivisor(e: PointerEvent) {
  const divisor = e.currentTarget as HTMLElement;
  if (!contenedor.value) return;
  const caja = contenedor.value.getBoundingClientRect();
  divisor.setPointerCapture(e.pointerId);
  const mover = (m: PointerEvent) => {
    anchoLateral.value = limitar(caja.right - m.clientX);
  };
  divisor.addEventListener('pointermove', mover);
  divisor.addEventListener('pointerup', () => divisor.removeEventListener('pointermove', mover), { once: true });
}

function teclasDivisor(e: KeyboardEvent) {
  const paso = e.key === 'ArrowLeft' ? 32 : e.key === 'ArrowRight' ? -32 : 0;
  if (!paso) return;
  e.preventDefault();
  anchoLateral.value = limitar(anchoLateral.value + paso);
}

const combinaciones = computed(() => combinacionesDe(props.lote, props.catalogos));
const hayLangostino = computed(() => combinaciones.value.some((c) => c.porCajas));
const hayBolsas = computed(() => combinaciones.value.some((c) => c.porBolsas));

const produccionesEnriquecidas = computed(() => {
  const mpMap = new Map(combinaciones.value.map((c) => [c.id, c]));
  const lancesMap = new Map<string, number>((props.lote.lances ?? []).map((l: any) => [l.id, l.nroLance]));
  return [...(props.lote.producciones ?? [])]
    .sort((a: any, b: any) => String(a.fecha).localeCompare(String(b.fecha)))
    .map((p: any) => {
      const mp = mpMap.get(p.mareaProductoId);
      const fX100 = mp?.factorConversionX100 ?? 100;
      return {
        ...p,
        nroLance: p.lanceId ? (lancesMap.get(p.lanceId) ?? '') : '',
        especieNombre: mp?.especie ?? '—',
        productoCodigo: mp?.producto ?? '—',
        factorX100: fX100,
        equivG: p.pesoG != null ? Math.round((p.pesoG * fX100) / 100) : null,
      };
    });
});

const sumar = (xs: (number | null | undefined)[]) => xs.reduce<number>((a, x) => a + (x ?? 0), 0);

const columnas = computed<ColumnaOBS<any>[]>(() => [
  { titulo: 'Fecha', valor: (r) => fmtFechaUI(r.fecha) },
  { titulo: 'Lance', valor: (r) => r.nroLance, numerica: true },
  { titulo: 'Especie', valor: (r) => r.especieNombre, clase: 'max-w-44 truncate' },
  { titulo: 'Producto', valor: (r) => r.productoCodigo },
  { titulo: 'Categoría', valor: (r) => r.categoria ?? '' },
  ...(hayLangostino.value ? [{ titulo: 'Cajas', valor: (r: any) => r.cajas ?? '', numerica: true }] : []),
  ...(hayBolsas.value
    ? [
        { titulo: 'Bolsas', valor: (r: any) => r.bolsas ?? '', numerica: true, total: (rs: any[]) => String(sumar(rs.map((x) => x.bolsas))) },
        { titulo: 'Piezas', valor: (r: any) => r.piezas ?? '', numerica: true, total: (rs: any[]) => String(sumar(rs.map((x) => x.piezas))) },
      ]
    : []),
  { titulo: 'Producido kg', valor: (r) => fmtKg(r.pesoG), numerica: true, total: (rs) => fmtKg(sumar(rs.map((x) => x.pesoG))) },
  { titulo: 'Factor', valor: (r) => fmtFactor(r.factorX100), numerica: true },
  { titulo: 'Equiv. kg', valor: (r) => fmtKg(r.equivG), numerica: true, total: (rs) => fmtKg(sumar(rs.map((x) => x.equivG))) },
]);

function fmtFactor(x100: number | null | undefined): string {
  return x100 != null ? (x100 / 100).toFixed(2).replace('.', ',') : '1,00';
}

const ultimo = () => produccionesEnriquecidas.value.at(-1);

/** Un alta propone la fecha, la combinación y el lance del último registro. */
function abrirNuevaProd() {
  const u = ultimo();
  abierto.value = {
    tipo: 'registro',
    registro: null,
    propuesta: u ? { fecha: dia(u.fecha), mareaProductoId: u.mareaProductoId, lanceId: u.lanceId ?? null } : { mareaProductoId: combinaciones.value[0]?.id ?? null },
  };
}

function abrirEditarProd(p: any, campo: string | null = null) {
  abierto.value = { tipo: 'registro', registro: p, campo };
}

function abrirComb(combinacion: Combinacion | null) {
  abierto.value = { tipo: 'combinacion', combinacion };
}

/** La carga por día arranca en el siguiente al último cargado. */
function abrirDia(tipo: 'langostino' | 'bolsas') {
  const u = ultimo();
  abierto.value = { tipo, fecha: u ? diaSiguienteA(dia(u.fecha)) : hoy() };
}

function pedirEliminarProd(p: any) {
  aEliminar.value = { tabla: 'imp_producciones', id: p.id, etiqueta: `la producción de ${p.especieNombre} del ${fmtFechaUI(p.fecha)}` };
}

function pedirEliminarComb(c: Combinacion) {
  aEliminar.value = { tabla: 'imp_mareas_productos', id: c.id, etiqueta: `el producto «${c.especie} · ${c.producto}»` };
}

/** «Ir a corregir»: abre el registro observado o, si el aviso es de un día, deja la lista en esa fecha. */
async function irA() {
  const { foco, fechaFiltroInicial: fecha } = props;
  if (!foco) return;
  await nextTick();
  const registro = foco.tabla === 'imp_producciones' ? produccionesEnriquecidas.value.find((p: any) => p.id === foco.registroId) : null;
  const combinacion = foco.tabla === 'imp_mareas_productos' ? combinaciones.value.find((c) => c.id === foco.registroId) : null;
  if (registro) {
    prodSeleccionadaId.value = registro.id;
    abrirEditarProd(registro, foco.campo);
  } else if (combinacion) abrirComb(combinacion);
  else if (fecha) lista.value?.mostrar(fecha);
  emit('foco-usado');
}
onMounted(irA);
watch(() => props.foco, irA);
</script>
