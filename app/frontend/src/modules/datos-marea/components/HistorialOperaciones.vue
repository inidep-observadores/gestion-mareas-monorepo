<template>
  <section class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
    <div class="px-5 py-4 border-b border-border bg-surface-muted">
      <h3 class="text-sm font-black uppercase tracking-tight text-text">Historial de correcciones ({{ historial?.total ?? 0 }})</h3>
      <p class="text-xs text-text-muted mt-0.5">Cada corrección se deshace entera. Si después se tocó lo mismo, deshaga primero la más reciente.</p>
    </div>

    <p v-if="problema" class="px-5 py-8 text-center text-sm text-error">{{ problema }}</p>
    <p v-else-if="!historial" class="px-5 py-8 text-center text-sm text-text-muted">Cargando...</p>
    <p v-else-if="!historial.operaciones.length" class="px-5 py-8 text-center text-sm text-text-muted">Todavía no hay correcciones.</p>
    <ul v-else class="divide-y divide-border">
      <li v-for="o in historial.operaciones" :key="o.id" class="px-5 py-3">
        <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div class="min-w-0">
            <p class="text-sm font-semibold break-words" :class="o.deshechaEn ? 'text-text-muted line-through' : 'text-text'">{{ o.descripcion }}</p>
            <p class="text-xs text-text-muted">{{ momento(o.fechaHora) }} · {{ o.usuario?.fullName ?? 'Usuario eliminado' }}</p>
            <p v-if="o.motivo" class="text-xs text-text mt-0.5">Motivo: {{ o.motivo }}</p>
            <p v-if="o.deshechaEn" class="text-xs text-warning mt-0.5">Deshecha el {{ momento(o.deshechaEn) }} por {{ o.deshechaPor?.fullName ?? 'un usuario eliminado' }}</p>
          </div>
          <div class="flex items-center gap-4 text-xs font-bold">
            <button type="button" class="text-text-muted hover:text-text" :aria-expanded="abierta === o.id" @click="abierta = abierta === o.id ? null : o.id">
              {{ abierta === o.id ? 'Ocultar' : `Ver ${o.cantidadCambios} ${o.cantidadCambios === 1 ? 'cambio' : 'cambios'}` }}
            </button>
            <button v-if="esPropietario && !o.deshechaEn && o.tipo !== 'previa'" type="button" class="text-primary hover:underline disabled:opacity-50" :disabled="!!deshaciendo" @click="aDeshacer = o">
              {{ deshaciendo === o.id ? 'Deshaciendo...' : 'Deshacer' }}
            </button>
          </div>
        </div>
        <ul v-if="abierta === o.id" class="mt-2 rounded-lg border border-border bg-surface-muted p-3 space-y-1 text-xs text-text">
          <li v-for="c in o.cambios" :key="c.id" class="break-words">
            <span class="text-text-muted first-letter:uppercase">{{ c.parte }}</span>
            <template v-if="c.accion === 'modificacion'"> · <span class="font-mono">{{ c.campo }}</span>: {{ valor(c.valorAnterior) }} → {{ valor(c.valorNuevo) }}</template>
            <template v-else> · {{ c.accion === 'alta' ? 'se agregó' : 'se eliminó' }}</template>
          </li>
          <li v-if="o.cantidadCambios > o.cambios.length" class="text-text-muted">y {{ o.cantidadCambios - o.cambios.length }} más</li>
        </ul>
      </li>
    </ul>

    <div v-if="historial && paginas > 1" class="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-muted">
      <button type="button" class="font-bold text-primary disabled:opacity-40" :disabled="pagina === 1" @click="pagina--">Más recientes</button>
      <span>Página {{ pagina }} de {{ paginas }}</span>
      <button type="button" class="font-bold text-primary disabled:opacity-40" :disabled="pagina >= paginas" @click="pagina++">Anteriores</button>
    </div>

    <ConfirmationDialog
      :show="!!aDeshacer"
      title="Deshacer la corrección"
      :message="`«${aDeshacer?.descripcion ?? ''}»: se vuelve atrás entera y la marea queda como estaba antes de ella.`"
      confirm-text="Deshacer"
      cancel-text="Cancelar"
      @close="aDeshacer = null"
      @confirm="deshacer"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import datosMareaService from '../services/datos-marea.service';
import type { HistorialOperaciones, OperacionHistorial } from '../types/operaciones.types';

const props = defineProps<{ lote: any; esPropietario: boolean }>();
const emit = defineEmits<{ (e: 'actualizado'): void }>();

const historial = ref<HistorialOperaciones | null>(null);
const problema = ref('');
const pagina = ref(1);
const abierta = ref<string | null>(null);
const aDeshacer = ref<OperacionHistorial | null>(null);
const deshaciendo = ref<string | null>(null);

const paginas = computed(() => Math.ceil((historial.value?.total ?? 0) / (historial.value?.porPagina ?? 1)));

const momento = (iso: string) => new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
function valor(v: unknown): string {
  if (v === null || v === undefined) return 'vacío';
  if (typeof v === 'boolean') return v ? 'sí' : 'no';
  return typeof v === 'string' ? `«${v}»` : String(v);
}

// Cada corrección trae un lote nuevo
watch(
  [() => props.lote, pagina],
  async () => {
    try {
      historial.value = await datosMareaService.obtenerHistorial(props.lote.id, pagina.value);
      problema.value = '';
    } catch (e: any) {
      problema.value = e.message || 'No se pudo cargar el historial.';
    }
  },
  { immediate: true },
);

async function deshacer() {
  const operacion = aDeshacer.value;
  aDeshacer.value = null;
  if (!operacion) return;
  deshaciendo.value = operacion.id;
  try {
    await datosMareaService.deshacerOperacion(props.lote.id, operacion.id);
    toast.success('Corrección deshecha.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo deshacer.');
  } finally {
    deshaciendo.value = null;
  }
}
</script>
