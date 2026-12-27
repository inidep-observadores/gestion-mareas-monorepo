<template>
  <ConfirmationDialog :show="!!accion" :title="accion?.titulo ?? ''" :message="mensaje" @close="emit('cerrar')">
    <template v-if="simulacion">
      <ul v-if="simulacion.conflictos.length" class="mb-4 max-h-48 overflow-y-auto space-y-1 text-sm text-error list-disc pl-5">
        <li v-for="c in simulacion.conflictos" :key="c">{{ c }}</li>
      </ul>
      <template v-else-if="simulacion.afectados.length">
        <ul class="mb-4 space-y-1 text-sm text-text list-disc pl-5">
          <li v-for="a in simulacion.afectados" :key="a.parte"><span class="font-semibold first-letter:uppercase">{{ a.parte }}</span>: {{ describir(a) }}</li>
        </ul>
        <ul v-if="detalle.length" class="mb-4 max-h-40 overflow-y-auto rounded-lg border border-border bg-surface-muted p-3 space-y-1 text-xs text-text-muted">
          <li v-for="(d, i) in detalle" :key="i">{{ d }}</li>
        </ul>
        <label for="motivo-accion" class="block text-xs font-bold text-text-muted mb-1">Motivo (opcional)</label>
        <input id="motivo-accion" v-model="motivo" type="text" maxlength="500" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary" />
      </template>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <button type="button" class="px-4 py-2.5 bg-surface border border-border rounded-lg text-sm font-semibold text-text hover:bg-surface-muted transition-all" @click="emit('cerrar')">
          {{ aplicable ? 'Cancelar' : 'Cerrar' }}
        </button>
        <button
          v-if="aplicable"
          type="button"
          :disabled="aplicando"
          class="px-4 py-2.5 rounded-lg text-sm font-semibold bg-primary text-primary-fg hover:opacity-90 disabled:opacity-50 transition-all"
          @click="aplicar"
        >
          {{ aplicando ? 'Aplicando...' : 'Aplicar' }}
        </button>
      </div>
    </template>
  </ConfirmationDialog>
</template>

<script lang="ts">
import type { AccionMasiva, ResultadoSimulacion } from '../types/operaciones.types';

export interface AccionPropuesta {
  titulo: string;
  accion: AccionMasiva;
  datos: Record<string, unknown>;
  /** Renglones que explican el resultado propuesto. */
  detalle?: (resultado: any) => string[];
}
</script>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import datosMareaService from '../services/datos-marea.service';

const props = defineProps<{ loteId: string; accion: AccionPropuesta | null }>();
const emit = defineEmits<{ (e: 'cerrar'): void; (e: 'aplicada'): void }>();

const simulacion = ref<ResultadoSimulacion | null>(null);
const problema = ref('');
const motivo = ref('');
const aplicando = ref(false);

const aplicable = computed(() => !!simulacion.value?.afectados.length && !simulacion.value.conflictos.length);
const detalle = computed(() => (simulacion.value && props.accion?.detalle?.(simulacion.value.resultado)) || []);
const mensaje = computed(() => {
  if (problema.value) return problema.value;
  if (!simulacion.value) return 'Calculando qué cambiaría...';
  if (simulacion.value.conflictos.length) return 'No se puede aplicar hasta corregir lo siguiente:';
  return simulacion.value.afectados.length ? 'Todavía no se guardó nada. Al aplicarlo cambiarán:' : 'No hay nada que cambiar.';
});

function describir(a: ResultadoSimulacion['afectados'][number]): string {
  return [
    [a.modificaciones, 'con cambios'],
    [a.altas, a.altas === 1 ? 'nuevo' : 'nuevos'],
    [a.bajas, a.bajas === 1 ? 'eliminado' : 'eliminados'],
  ]
    .filter(([n]) => n)
    .map(([n, texto]) => `${n} ${texto}`)
    .join(', ');
}

watch(
  () => props.accion,
  async (accion) => {
    simulacion.value = null;
    problema.value = '';
    motivo.value = '';
    if (!accion) return;
    try {
      const resultado = (await datosMareaService.accionMasiva(props.loteId, accion.accion, accion.datos, true)) as ResultadoSimulacion;
      if (props.accion === accion) simulacion.value = resultado;
    } catch (e: any) {
      if (props.accion === accion) problema.value = e.message || 'No se pudo calcular qué cambiaría.';
    }
  },
);

async function aplicar() {
  if (!props.accion) return;
  aplicando.value = true;
  try {
    await datosMareaService.accionMasiva(props.loteId, props.accion.accion, { ...props.accion.datos, motivo: motivo.value || undefined }, false);
    toast.success('Cambios aplicados. Puede deshacerlos desde el historial.');
    emit('cerrar');
    emit('aplicada');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo aplicar.');
  } finally {
    aplicando.value = false;
  }
}
</script>
