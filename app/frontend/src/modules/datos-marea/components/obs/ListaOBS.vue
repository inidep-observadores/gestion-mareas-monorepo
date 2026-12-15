<template>
  <section
    ref="seccion"
    class="bg-surface rounded-2xl border border-border shadow-theme-xs flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    @keydown="teclas"
  >
    <!-- Cabecera -->
    <div class="border-border flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3 bg-surface-muted/40">
      <h2 class="text-lg font-black tracking-tight text-text">{{ titulo }}</h2>
      <span class="text-xs font-medium text-text-muted whitespace-nowrap">
        {{ visibles.length }} de {{ filas.length }}
      </span>

      <div v-if="filtroFecha" class="ml-auto flex items-center gap-2">
        <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-text cursor-pointer">
          <input v-model="filtrar" type="checkbox" class="w-4 h-4 rounded border-border text-primary focus:ring-primary" />
          <span>Fecha</span>
        </label>
        <div class="w-36">
          <DatePicker v-model="dia" :disabled="!filtrar" />
        </div>
      </div>

      <input
        ref="buscador"
        v-model="busqueda"
        type="text"
        class="px-3 py-1.5 rounded-lg border border-border bg-background text-xs text-text outline-none focus:border-primary transition-all w-36 flex-1"
        :class="{ 'ml-auto max-w-xs': !filtroFecha }"
        placeholder="Buscar..."
        :aria-label="`Buscar en ${titulo}`"
      />
      <slot name="herramientas" />
    </div>

    <!-- Grilla -->
    <div ref="grilla" class="min-h-0 flex-1 overflow-auto focus:outline-none" tabindex="0">
      <table class="min-w-full divide-y divide-border text-xs">
        <thead class="bg-surface-muted/80 text-text-muted uppercase text-[11px] sticky top-0 z-10 backdrop-blur-xs">
          <tr>
            <th
              v-for="c in columnas"
              :key="c.titulo"
              class="px-3 py-2 font-bold whitespace-nowrap"
              :class="c.numerica ? 'text-right' : 'text-left'"
            >
              {{ c.titulo }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border bg-surface">
          <tr
            v-for="f in visibles"
            :key="f.id"
            :aria-selected="f.id === elegido"
            :class="[
              'cursor-pointer transition-colors',
              f.id === elegido
                ? 'bg-primary/10 text-text'
                : 'hover:bg-surface-muted/50 text-text',
              destacada?.(f) ? 'font-bold border-l-4 border-l-success' : '',
            ]"
            @click="elegido = f.id"
            @dblclick="emit('editar', f)"
          >
            <td
              v-for="c in columnas"
              :key="c.titulo"
              class="px-3 py-2 whitespace-nowrap"
              :class="[c.clase, c.numerica ? 'text-right font-mono' : 'text-left']"
              :title="c.ayuda ? c.ayuda(f) : c.clase ? String(c.valor(f) ?? '') : undefined"
            >
              {{ c.valor(f) }}
            </td>
          </tr>
        </tbody>
        <tfoot
          v-if="conTotales && visibles.length"
          class="bg-surface-muted/90 border-t border-border sticky bottom-0 z-10 font-bold text-text"
        >
          <tr>
            <td
              v-for="(c, i) in columnas"
              :key="c.titulo"
              class="px-3 py-2 whitespace-nowrap"
              :class="c.numerica ? 'text-right font-mono' : 'text-left'"
            >
              {{ c.total ? c.total(visibles) : i === 0 ? 'Total' : '' }}
            </td>
          </tr>
        </tfoot>
      </table>

      <p v-if="!visibles.length" class="text-text-muted p-8 text-center text-sm">
        {{ filas.length ? 'No hay registros con ese filtro.' : vacio }}
      </p>
    </div>

    <slot name="debajo" />

    <!-- Barra inferior de acciones -->
    <div v-if="mostrarAcciones" class="border-border flex flex-wrap items-center justify-end gap-2 border-t px-4 py-2.5 bg-surface-muted/30">
      <p class="text-text-muted mr-auto truncate text-[11px]">
        <template v-if="!readonly">Ins agregar · Enter editar · Supr eliminar</template>
        <template v-else>Solo lectura · Enter ver</template>
      </p>
      <template v-if="!readonly">
        <button
          type="button"
          :disabled="!seleccion"
          @click="seleccion && emit('eliminar', seleccion)"
          class="px-3 py-1.5 rounded-lg text-xs font-bold text-error hover:bg-error/10 disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          Eliminar
        </button>
        <button
          type="button"
          :disabled="!seleccion"
          @click="seleccion && emit('editar', seleccion)"
          class="px-3 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          Editar
        </button>
        <button
          type="button"
          @click="emit('agregar')"
          class="px-3.5 py-1.5 rounded-lg bg-primary text-primary-fg hover:opacity-90 text-xs font-bold shadow-theme-xs transition-all"
        >
          Agregar
        </button>
      </template>
      <template v-else>
        <button
          type="button"
          :disabled="!seleccion"
          @click="seleccion && emit('editar', seleccion)"
          class="px-3 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          Ver detalle
        </button>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts" generic="T extends { id: string; fecha?: string | null }">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import DatePicker from '@/components/common/DatePicker.vue';

export interface ColumnaOBS<F> {
  titulo: string;
  valor: (fila: F) => string | number | null | undefined;
  clase?: string;
  numerica?: boolean;
  total?: (filas: F[]) => string;
  ayuda?: (fila: F) => string | undefined;
}

const props = withDefaults(
  defineProps<{
    titulo: string;
    columnas: ColumnaOBS<T>[];
    filas: T[];
    vacio: string;
    filtroFecha?: boolean;
    ocupada?: boolean;
    autoenfocar?: boolean;
    destacada?: (fila: T) => boolean;
    readonly?: boolean;
    mostrarAcciones?: boolean;
  }>(),
  {
    autoenfocar: false,
    readonly: false,
    mostrarAcciones: true,
  },
);

const elegido = defineModel<string | null>('elegido', { required: true });
const emit = defineEmits<{
  (e: 'agregar'): void;
  (e: 'editar', fila: T): void;
  (e: 'eliminar', fila: T): void;
}>();

const filtrar = ref(false);
const dia = ref('');
const busqueda = ref('');
const grilla = ref<HTMLElement | null>(null);
const buscador = ref<HTMLInputElement | null>(null);
const seccion = ref<HTMLElement | null>(null);

const visibles = computed(() => {
  const texto = busqueda.value.trim().toLowerCase();
  return props.filas.filter((f) => {
    const okFecha = !filtrar.value || !dia.value || (f.fecha ?? '').slice(0, 10) === dia.value.slice(0, 10);
    const okTexto =
      !texto ||
      props.columnas.some((c) => String(c.valor(f) ?? '').toLowerCase().includes(texto));
    return okFecha && okTexto;
  });
});

const conTotales = computed(() => props.columnas.some((c) => c.total));
const seleccion = computed(() => visibles.value.find((f) => f.id === elegido.value) ?? null);

watch(
  visibles,
  (lista) => {
    if (!lista.some((f) => f.id === elegido.value)) {
      elegido.value = lista[0]?.id ?? null;
    }
  },
  { immediate: true },
);

const enfocar = () => nextTick(() => grilla.value?.focus());
onMounted(() => {
  if (props.autoenfocar) void enfocar();
});

let teniaFoco = false;
watch(
  () => props.ocupada,
  (ocupada) => {
    if (ocupada) teniaFoco = !!seccion.value?.contains(document.activeElement);
    else if (teniaFoco) void enfocar();
  },
);

function mostrar(fecha: string) {
  dia.value = fecha.slice(0, 10);
}
defineExpose({ mostrar, visibles });

function mover(paso: number) {
  if (!visibles.value.length) return;
  const i = visibles.value.findIndex((f) => f.id === elegido.value);
  const nextIdx = i < 0 ? 0 : Math.min(visibles.value.length - 1, Math.max(0, i + paso));
  elegido.value = visibles.value[nextIdx]?.id ?? null;
  void nextTick(() => grilla.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
}

function teclas(e: KeyboardEvent) {
  if (props.ocupada) return;
  const enCampo = ['INPUT', 'BUTTON', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName);
  if (e.key === 'Insert' && !props.readonly) emit('agregar');
  else if (e.key === 'Escape') buscador.value?.focus();
  else if (e.key === 'Delete' && !enCampo && seleccion.value && !props.readonly) emit('eliminar', seleccion.value);
  else if (e.key === 'Enter' && !enCampo && seleccion.value) emit('editar', seleccion.value);
  else if (e.key === 'ArrowDown' && !enCampo) mover(1);
  else if (e.key === 'ArrowUp' && !enCampo) mover(-1);
  else return;
  e.preventDefault();
}
</script>
