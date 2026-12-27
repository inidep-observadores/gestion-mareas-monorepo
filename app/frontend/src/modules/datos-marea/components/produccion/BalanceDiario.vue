<template>
  <!-- 3. Balance diario / acumulado -->
  <section class="bg-surface rounded-2xl border border-border shadow-theme-xs p-4 flex min-h-0 flex-1 flex-col">
    <div class="flex items-center justify-between gap-2 shrink-0">
      <h3 class="text-[11px] font-black uppercase tracking-widest text-text">
        {{ esPalangre ? 'Balance acumulado' : 'Balance diario' }}
      </h3>
      <button
        type="button"
        @click="cargarControl"
        class="text-[11px] font-bold text-primary hover:underline"
      >
        {{ cargandoControl ? 'Calculando...' : 'Actualizar' }}
      </button>
    </div>
    <p class="text-[11px] text-text-muted mt-1 shrink-0 leading-snug">
      Captura neta + remanente de ayer contra producción en equivalente vivo (tolerancia 5 %).
    </p>

    <div v-if="balanceFilas.length" class="mt-2 min-h-0 flex-1 overflow-auto">
      <table class="w-full text-xs">
        <thead class="bg-surface sticky top-0 z-10 text-text-muted text-[10px] uppercase border-b border-border">
          <tr>
            <th class="py-1.5 text-left font-bold">Día</th>
            <th class="py-1.5 text-left font-bold">Especie</th>
            <th class="py-1.5 text-right font-bold">Captura</th>
            <th v-if="!esPalangre" class="py-1.5 pl-1.5 text-right font-bold">De ayer</th>
            <th class="py-1.5 text-right font-bold">Prod.</th>
            <th class="py-1.5 text-right font-bold">Dif.</th>
            <th v-if="!esPalangre" class="py-1.5 text-right font-bold">Sin proc. kg</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border/50">
          <tr
            v-for="b in balanceFilas"
            :key="`${b.fecha}|${b.especieId}`"
            :class="b.nivel === 'error' ? 'bg-error/10 text-error font-semibold' : b.nivel === 'advertencia' ? 'bg-warning/10 text-warning' : ''"
            :title="(b.mensajes ?? []).join('\n')"
          >
            <td class="py-1.5 pr-1.5 whitespace-nowrap">{{ fmtFechaUI(b.fecha) }}</td>
            <td class="py-1.5 pr-1.5 max-w-20 truncate">{{ b.especieNombre || b.especie }}</td>
            <td class="py-1.5 pl-1.5 text-right font-mono">{{ fmtKg(b.netaG) }}</td>
            <td v-if="!esPalangre" class="py-1.5 pl-1.5 text-right font-mono">{{ fmtKg(b.deAyerG) }}</td>
            <td class="py-1.5 pl-1.5 text-right font-mono">{{ fmtKg(b.reconstruidaG) }}</td>
            <td class="py-1.5 pl-1.5 text-right font-mono font-bold whitespace-nowrap">
              <span v-if="b.nivel" aria-hidden="true">⚠ </span>{{ fmtKg(diferencia(b)) }}
            </td>
            <td v-if="!esPalangre" class="py-1 pl-2 text-right">
              <input
                type="number"
                step="0.01"
                :disabled="!esPropietario"
                :value="b.declaradoG != null ? Number((b.declaradoG / 1000).toFixed(2)) : ''"
                placeholder="0"
                @change="guardarRemanenteInline(b, $event)"
                class="w-20 px-2 py-0.5 rounded border border-border bg-background text-right font-mono text-xs text-text outline-none focus:border-primary"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="text-xs text-text-muted mt-3">
      Aparece cuando hay capturas y producción de la misma especie en un día.
    </p>
  </section>
</template>

<script setup lang="ts">
// Balance de masa (BR-PRO-005, 012 a 014) calculado en el servidor, con el remanente que se declara por día.
import { computed, onMounted, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import datosMareaService from '../../services/datos-marea.service';
import { fmtFechaUI, fmtKg } from '../../types/correccion.types';

const props = defineProps<{ lote: any; esPropietario: boolean }>();
const emit = defineEmits<{ actualizado: [] }>();

const cargandoControl = ref(false);
const controlData = ref<any | null>(null);
const esPalangre = computed(() => props.lote.mareaDatos?.tipoArte === 'palangre');
const balanceFilas = computed(() => controlData.value?.dias ?? controlData.value?.balance ?? []);

/** Lo elaborado de más (BR-PRO-005) se muestra como diferencia negativa; la regla solo cuenta lo que faltó elaborar. */
const diferencia = (b: any): number =>
  !esPalangre.value && b.hallazgos?.some((h: any) => h.codigo === 'BR-PRO-005') ? b.disponibleG - b.reconstruidaG : b.diferenciaG;

async function cargarControl() {
  cargandoControl.value = true;
  try {
    controlData.value = await datosMareaService.obtenerControlProduccion(props.lote.id);
  } catch {
    // Silencioso en carga inicial
  } finally {
    cargandoControl.value = false;
  }
}

onMounted(() => void cargarControl());
// Cualquier corrección recarga el lote y puede cambiar las cuentas
watch(() => props.lote, () => void cargarControl());

async function guardarRemanenteInline(b: any, e: Event) {
  const val = Number((e.target as HTMLInputElement).value);
  const g = Number.isFinite(val) && val >= 0 ? Math.round(val * 1000) : 0;
  try {
    const existente = (props.lote.remanentes ?? []).find(
      (r: any) => String(r.fecha).slice(0, 10) === String(b.fecha).slice(0, 10) && r.especieId === b.especieId,
    );
    await datosMareaService.guardar(props.lote.id, 'imp_remanentes_produccion', {
      id: existente?.id,
      datos: { fecha: String(b.fecha).slice(0, 10), especieId: b.especieId, remanenteG: g },
    });
    toast.success('Remanente actualizado.');
    emit('actualizado');
  } catch (err: any) {
    toast.error(err.message || 'No se pudo guardar el remanente.');
  }
}
</script>
