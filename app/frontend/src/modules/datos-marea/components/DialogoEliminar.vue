<template>
  <ConfirmationDialog :show="!!registro" :title="`Eliminar ${registro?.etiqueta ?? ''}`" :message="mensaje" @close="emit('cerrar')">
    <ul v-if="perdidas.length" class="mb-4 space-y-1 text-sm text-text list-disc pl-5">
      <li v-for="p in perdidas" :key="p">{{ p }}</li>
    </ul>
    <template v-if="listo">
      <label for="motivo-eliminar" class="block text-xs font-bold text-text-muted mb-1">Motivo (opcional)</label>
      <input id="motivo-eliminar" v-model="motivo" type="text" maxlength="500" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <button type="button" class="px-4 py-2.5 bg-surface border border-border rounded-lg text-sm font-semibold text-text hover:bg-surface-muted transition-all" @click="emit('cerrar')">
          {{ listo || cargando ? 'Cancelar' : 'Cerrar' }}
        </button>
        <button
          v-if="listo || cargando"
          type="button"
          :disabled="cargando || eliminando"
          class="px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-error hover:bg-error/90 disabled:opacity-50 transition-all"
          @click="eliminar"
        >
          {{ eliminando ? 'Eliminando...' : 'Eliminar' }}
        </button>
      </div>
    </template>
  </ConfirmationDialog>
</template>

<script lang="ts">
export interface RegistroAEliminar {
  tabla: string;
  id: string;
  /** Con artículo: «el lance 12». */
  etiqueta: string;
}
</script>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import datosMareaService from '../services/datos-marea.service';

const props = defineProps<{ loteId: string; registro: RegistroAEliminar | null }>();
const emit = defineEmits<{ (e: 'cerrar'): void; (e: 'eliminado'): void }>();

/** [uno, varios]. Lo que no está acá (los datos propios del arte en un lance) no hace falta contarlo. */
const PARTES: Record<string, [string, string]> = {
  capturas: ['captura', 'capturas'],
  muestras: ['muestra', 'muestras'],
  frecuencias: ['talla', 'tallas'],
  frecuenciasEstadio: ['talla por estadío', 'tallas por estadío'],
  ejemplares: ['ejemplar', 'ejemplares'],
  contenidoGastrico: ['registro de contenido gástrico', 'registros de contenido gástrico'],
  produccion: ['registro de producción', 'registros de producción'],
  categoriasBlock: ['categoría de block', 'categorías de block'],
  piezas: ['pieza', 'piezas'],
  cotas: ['cota', 'cotas'],
  croquis: ['croquis', 'croquis'],
};

const cargando = ref(false);
const eliminando = ref(false);
const listo = ref(false);
const problema = ref('');
const motivo = ref('');
const conteo = ref<Record<string, number>>({});

const perdidas = computed(() =>
  Object.entries(PARTES).flatMap(([parte, [uno, varios]]) => {
    const n = conteo.value[parte];
    return n ? [`${n} ${n === 1 ? uno : varios}`] : [];
  }),
);

const mensaje = computed(() => {
  if (cargando.value) return 'Comprobando qué se perdería...';
  if (problema.value) return problema.value;
  const sueltos = conteo.value.produccionSinLance;
  const produccion = sueltos ? ` Su producción (${sueltos} ${sueltos === 1 ? 'registro' : 'registros'}) no se borra: queda como la del día, sin lance.` : '';
  const base = perdidas.value.length ? 'También se eliminará lo que contiene, detallado abajo.' : 'Se eliminará solo este registro.';
  return `${base}${produccion} Puede deshacerlo desde el historial.`;
});

watch(
  () => props.registro,
  async (registro) => {
    listo.value = false;
    problema.value = '';
    motivo.value = '';
    conteo.value = {};
    if (!registro) return;
    cargando.value = true;
    try {
      const { resultado, conflictos } = await datosMareaService.simularEliminar(props.loteId, registro.tabla, registro.id);
      if (props.registro !== registro) return;
      conteo.value = resultado.perdidas;
      if (conflictos.length) problema.value = `No se puede eliminar. ${conflictos.join('; ')}.`;
      else listo.value = true;
    } catch (e: any) {
      if (props.registro === registro) problema.value = e.message || 'No se pudo comprobar qué se perdería.';
    } finally {
      if (props.registro === registro) cargando.value = false;
    }
  },
);

async function eliminar() {
  if (!props.registro) return;
  eliminando.value = true;
  try {
    await datosMareaService.eliminar(props.loteId, props.registro.tabla, props.registro.id, motivo.value || undefined);
    toast.success('Eliminado. Puede deshacerlo desde el historial.');
    emit('cerrar');
    emit('eliminado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo eliminar.');
  } finally {
    eliminando.value = false;
  }
}
</script>
