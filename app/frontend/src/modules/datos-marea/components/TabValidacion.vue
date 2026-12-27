<template>
  <div class="space-y-4">
    <!-- Filtros y búsqueda estilo SIGMA -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-surface-muted p-3.5 rounded-xl border border-border">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          @click="filtroNivel = 'todos'"
          :class="[
            'px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
            filtroNivel === 'todos'
              ? 'bg-primary text-primary-fg shadow-xs'
              : 'bg-surface text-text-muted hover:text-text border border-border',
          ]"
        >
          Todos ({{ validacion.errores.length + validacion.advertencias.length }})
        </button>
        <button
          type="button"
          @click="filtroNivel = 'error'"
          :class="[
            'px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
            filtroNivel === 'error'
              ? 'bg-error text-error-fg shadow-xs'
              : 'bg-surface text-error border border-error/30 hover:bg-error/5',
          ]"
        >
          Errores ({{ validacion.errores.length }})
        </button>
        <button
          type="button"
          @click="filtroNivel = 'advertencia'"
          :class="[
            'px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
            filtroNivel === 'advertencia'
              ? 'bg-warning text-warning-fg shadow-xs'
              : 'bg-surface text-warning border border-warning/30 hover:bg-warning/5',
          ]"
        >
          Advertencias ({{ validacion.advertencias.length }})
        </button>
        <button
          v-if="validacion.propias.length"
          type="button"
          title="Controles propios de SIGMA: no figuran en OBS 2027 ni impiden consolidar"
          @click="filtroNivel = 'propias'"
          :class="[
            'px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
            filtroNivel === 'propias'
              ? 'bg-info text-info-fg shadow-xs'
              : 'bg-surface text-info border border-info/30 hover:bg-info/5',
          ]"
        >
          Controles de SIGMA ({{ validacion.propias.length }})
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <label
          class="flex items-center gap-2 text-xs font-bold text-text"
          title="Compara el peso de cada ejemplar con su largo (BR-SUB-012). La opción queda guardada en la marea."
        >
          <input v-model="controlLargoPeso" type="checkbox" class="size-4" :disabled="!esPropietario" />
          Controlar largo-peso
        </label>

        <Button size="sm" variant="outline" :disabled="recalculando" title="Vuelve a aplicar todas las reglas a los datos actuales" :onClick="() => emit('recalcular')">
          {{ recalculando ? 'Recalculando…' : 'Recalcular' }}
        </Button>

        <div class="w-52">
          <SelectInput v-model="filtroModulo" :options="opcionesModulo" />
        </div>

        <input
          v-model="busqueda"
          type="text"
          placeholder="Filtrar por código, lance, especie..."
          class="px-4 py-2.5 rounded-xl border border-border bg-surface text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all w-64"
        />
      </div>
    </div>

    <PanelCurvaLargoPeso
      v-if="controlLargoPeso"
      :lote="lote"
      :catalogos="catalogos"
      :es-propietario="esPropietario"
      @actualizado="emit('actualizado')"
    />

    <div
      v-if="hallazgosFiltrados.length === 0"
      class="p-10 text-center rounded-2xl border-2 border-dashed border-border bg-surface-muted/40 text-sm text-text-muted font-medium"
    >
      No hay hallazgos para los filtros seleccionados.
    </div>

    <p v-if="filtroNivel === 'propias'" class="text-xs text-text-muted">
      Son controles adicionales de SIGMA que OBS 2027 no realiza. Se informan para su revisión: no necesitan aceptarse ni impiden consolidar.
    </p>

    <!-- Tabla detallada de hallazgos -->
    <div v-if="hallazgosFiltrados.length" class="overflow-x-auto rounded-xl border border-border bg-surface">
      <table class="min-w-full divide-y divide-border text-xs">
        <thead class="bg-surface-muted text-text-muted uppercase tracking-wider text-[11px]">
          <tr>
            <th class="px-4 py-3 text-left font-bold">Nivel / Regla</th>
            <th class="px-4 py-3 text-left font-bold">Ubicación exacta</th>
            <th class="px-4 py-3 text-left font-bold">Detalle del problema</th>
            <th class="px-4 py-3 text-right font-bold">Acciones</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border bg-surface">
          <tr
            v-for="(h, idx) in visibles"
            :key="`${h.codigo}-${h.registroId}-${h.campo}-${idx}`"
            class="hover:bg-surface-muted/60 transition-colors"
          >
            <td class="px-4 py-3 align-top whitespace-nowrap">
              <div class="flex flex-col gap-1">
                <CodigoRegla
                  :codigo="h.codigo"
                  :nivel="h.nivel"
                  :mensaje="h.mensaje"
                  :ubicacion="h.etiqueta || h.tabla"
                  :propia="filtroNivel === 'propias'"
                  :class="[
                    'inline-flex w-fit items-center px-2 py-0.5 rounded-md font-mono font-bold text-[11px] border',
                    h.nivel === 'error'
                      ? 'bg-error/10 text-error border-error/20'
                      : filtroNivel === 'propias'
                        ? 'bg-info/10 text-info border-info/20'
                        : h.aceptada
                        ? 'bg-success/10 text-success border-success/20'
                        : 'bg-warning/10 text-warning border-warning/20',
                  ]"
                />
                <span class="text-[11px] text-text-muted font-medium">
                  {{ nombreModulo(h.modulo) }}
                </span>
              </div>
            </td>

            <td class="px-4 py-3 align-top">
              <div class="font-bold text-text">
                {{ h.etiqueta || h.tabla }}
              </div>
              <div class="flex flex-wrap gap-1.5 mt-1 text-[11px] text-text-muted">
                <span v-if="h.fecha" class="px-1.5 py-0.5 rounded bg-surface-muted border border-border">
                  {{ fmtFechaUI(h.fecha) }}
                </span>
                <span v-if="h.especieNombre" class="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                  {{ h.especieNombre }}
                </span>
                <span v-if="h.campo" class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-muted border border-border">
                  campo: {{ h.campo }}
                </span>
              </div>
            </td>

            <td class="px-4 py-3 align-top text-text max-w-md leading-relaxed">
              <p>{{ h.mensaje }}</p>
              <p v-if="h.aceptada" class="mt-1 text-[11px] font-semibold text-success">
                Aceptada: "{{ h.comentarioAceptacion }}"
              </p>
            </td>

            <td class="px-4 py-3 align-top text-right whitespace-nowrap">
              <div class="flex flex-wrap justify-end gap-2 min-w-44">
                <Button size="xs" variant="primary" :onClick="() => emit('ir-a-registro', h)">
                  Ir a corregir
                </Button>
                <Button
                  v-if="h.nivel === 'advertencia' && filtroNivel !== 'propias' && !h.aceptada && esPropietario"
                  size="xs"
                  variant="outline"
                  :onClick="() => emit('aceptar-advertencia', h)"
                >
                  Aceptar
                </Button>
                <Button
                  v-if="h.nivel === 'advertencia' && filtroNivel !== 'propias' && !h.aceptada && esPropietario && pendientesPorRegla.get(h.codigo)! > 1"
                  size="xs"
                  variant="outline"
                  title="Acepta con un mismo motivo todas las pendientes de esta regla"
                  :onClick="() => emit('aceptar-regla', h.codigo, pendientesPorRegla.get(h.codigo)!)"
                >
                  Aceptar las {{ pendientesPorRegla.get(h.codigo) }}
                </Button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="hallazgosFiltrados.length > visibles.length" class="flex flex-wrap items-center justify-center gap-3 text-xs text-text-muted">
      <span>Se muestran {{ visibles.length }} de {{ hallazgosFiltrados.length }}</span>
      <Button size="xs" variant="outline" :onClick="() => (limite += POR_PAGINA)">Mostrar más</Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import SelectInput from '@/components/common/SelectInput.vue';
import Button from '@/components/ui/Button.vue';
import { useControlLargoPeso } from '../obs-ui/largoPeso';
import CodigoRegla from '../reglas/CodigoRegla.vue';
import PanelCurvaLargoPeso from './PanelCurvaLargoPeso.vue';
import { fmtFechaUI, type HallazgoUbicado, type TabCorreccionId } from '../types/correccion.types';

const props = defineProps<{
  validacion: {
    errores: HallazgoUbicado[];
    advertencias: HallazgoUbicado[];
    /** Controles propios de SIGMA, que no cuentan para consolidar. */
    propias: HallazgoUbicado[];
    resumen: {
      totalErrores: number;
      totalAdvertencias: number;
      advertenciasPendientes: number;
      aptoParaConsolidar: boolean;
    };
  };
  esPropietario: boolean;
  recalculando?: boolean;
  lote: any;
  catalogos: any;
}>();

const emit = defineEmits<{
  (e: 'recalcular'): void;
  (e: 'actualizado'): void;
  (e: 'ir-a-registro', hallazgo: HallazgoUbicado): void;
  (e: 'aceptar-advertencia', hallazgo: HallazgoUbicado): void;
  (e: 'aceptar-regla', codigo: string, cantidad: number): void;
}>();

const controlLargoPeso = useControlLargoPeso(() => props.lote, () => emit('actualizado'));
const filtroNivel = ref<'todos' | 'error' | 'advertencia' | 'propias'>('todos');
const filtroModulo = ref<string>('todos');
const busqueda = ref('');

// Una marea de calamar puede tener más de mil: se dibujan por partes
const POR_PAGINA = 100;
const limite = ref(POR_PAGINA);

const opcionesModulo = [
  { value: 'todos', label: 'Todos los módulos' },
  { value: 'marea', label: 'Marea y Etapas' },
  { value: 'lances', label: 'Lances y Capturas' },
  { value: 'muestras', label: 'Muestras y Submuestras' },
  { value: 'produccion', label: 'Producción y Control' },
  { value: 'buque', label: 'Buque, Pozos e Informe' },
];

const hallazgosFiltrados = computed(() => {
  const { errores, advertencias, propias } = props.validacion;
  const todos = filtroNivel.value === 'propias' ? propias : [...errores, ...advertencias];
  const q = busqueda.value.trim().toLowerCase();

  return todos.filter((h) => {
    if (['error', 'advertencia'].includes(filtroNivel.value) && h.nivel !== filtroNivel.value) return false;
    if (filtroModulo.value !== 'todos' && h.modulo !== filtroModulo.value) return false;
    if (!q) return true;
    const texto = `${h.codigo} ${h.mensaje} ${h.etiqueta ?? ''} ${h.especieNombre ?? ''} ${h.fecha ?? ''} ${h.campo ?? ''}`.toLowerCase();
    return texto.includes(q);
  });
});
const pendientesPorRegla = computed(() => {
  const cuenta = new Map<string, number>();
  for (const a of props.validacion.advertencias) if (!a.aceptada) cuenta.set(a.codigo, (cuenta.get(a.codigo) ?? 0) + 1);
  return cuenta;
});
const visibles = computed(() => hallazgosFiltrados.value.slice(0, limite.value));

watch([filtroNivel, filtroModulo, busqueda], () => (limite.value = POR_PAGINA));

function nombreModulo(mod: TabCorreccionId): string {
  const mapa: Record<TabCorreccionId, string> = {
    validacion: 'Validación',
    marea: 'Marea y Etapas',
    lances: 'Lances y Capturas',
    muestras: 'Muestras y Submuestras',
    produccion: 'Producción y Control',
    buque: 'Buque e Informe',
    acciones: 'Acciones Masivas',
  };
  return mapa[mod] ?? mod;
}
</script>
