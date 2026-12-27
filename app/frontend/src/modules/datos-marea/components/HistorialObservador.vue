<template>
  <section class="rounded-2xl border border-border bg-surface shadow-theme-xs">
    <div class="p-5 pb-3">
      <h3 class="text-sm font-black tracking-tight text-text">Historial del observador</h3>
      <p class="mt-1 text-xs leading-relaxed text-text-muted">
        Cambios hechos a bordo en OBS 2027 sobre datos ya cargados, tal como llegaron en el archivo. No se pueden modificar.
      </p>
    </div>

    <p v-if="cargando" class="px-5 pb-5 text-xs text-text-muted">Cargando…</p>
    <p v-else-if="!cambios.length" class="px-5 pb-5 text-xs text-text-muted">La marea no trae cambios registrados.</p>

    <div v-else class="max-h-96 overflow-auto border-t border-border">
      <table class="min-w-full divide-y divide-border text-xs">
        <thead class="sticky top-0 bg-surface-muted text-[11px] uppercase tracking-wider text-text-muted">
          <tr>
            <th class="px-2.5 py-2 text-left font-bold">Cuándo</th>
            <th class="px-2.5 py-2 text-left font-bold">Cambio</th>
            <th class="px-2.5 py-2 text-left font-bold">Dato</th>
            <th class="px-2.5 py-2 text-right font-bold">Antes</th>
            <th class="px-2.5 py-2 text-right font-bold">Después</th>
            <th class="px-2.5 py-2 text-right font-bold" title="Lo disponible menos lo producido y lo declarado sin procesar">Dif. (kg)</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border text-text">
          <tr v-for="c in cambios" :key="c.id">
            <td class="whitespace-nowrap px-2.5 py-2">{{ momento(c.momento) }}</td>
            <td class="whitespace-nowrap px-2.5 py-2">{{ ACCIONES[c.accion] ?? c.accion }} de {{ ENTIDADES[c.entidad] ?? c.entidad }}</td>
            <td class="px-2.5 py-2">
              {{ [c.nroLance != null && `Lance ${c.nroLance}`, c.fechaDato && fmtFechaUI(c.fechaDato), c.especie].filter(Boolean).join(' · ') || '—' }}
            </td>
            <td class="whitespace-nowrap px-2.5 py-2 text-right font-mono">{{ valor(c, c.anterior) }}</td>
            <td class="whitespace-nowrap px-2.5 py-2 text-right font-mono">{{ valor(c, c.nuevo) }}</td>
            <td class="whitespace-nowrap px-2.5 py-2 text-right font-mono">
              {{ c.produccionCargada ? `${fmtKg(c.diferenciaAntesG)} → ${fmtKg(c.diferenciaDespuesG)}` : 'Sin producción' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { toast } from 'vue-sonner';
import datosMareaService from '../services/datos-marea.service';
import { fmtFechaUI, fmtKg } from '../types/correccion.types';

const props = defineProps<{ loteId: string }>();

const ACCIONES: Record<string, string> = { alta: 'Alta', modificacion: 'Modificación', baja: 'Baja' };
const ENTIDADES: Record<string, string> = {
  lance: 'lance',
  captura: 'captura',
  produccion: 'producción',
  remanente: 'declarado sin procesar',
  factor: 'factor de conversión',
  importacion: 'datos importados',
};

const cambios = ref<any[]>([]);
const cargando = ref(true);

const momento = (iso: string) => new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });

// Los valores son gramos, salvo el factor de conversión, que viene multiplicado por cien
function valor(c: any, v: number | null): string {
  if (v == null) return '—';
  return c.entidad === 'factor' ? (v / 100).toLocaleString('es-AR') : `${fmtKg(v)} kg`;
}

onMounted(async () => {
  try {
    cambios.value = await datosMareaService.obtenerHistorialDelObservador(props.loteId);
  } catch (error: any) {
    toast.error(error?.message || 'No se pudo obtener el historial del observador.');
  } finally {
    cargando.value = false;
  }
});
</script>
