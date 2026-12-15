<template>
  <div class="space-y-6">
    <!-- Acciones masivas estilo SIGMA + v-form-nav -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- Reemplazar especie -->
      <section v-form-nav class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
        <div class="px-5 py-3.5 border-b border-border bg-surface-muted">
          <h3 class="text-sm font-black uppercase tracking-tight text-text">Reemplazar Especie en Todo el Lote</h3>
        </div>
        <div class="p-5 space-y-4">
          <p class="text-xs text-text-muted leading-relaxed">
            Sustituye una especie por otra en capturas, muestras, productos, remanentes y etapas de la marea.
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Especie origen</label>
              <SearchableSelect
                v-model="reemplazo.origenId"
                :options="opcionesEspecies"
                placeholder="Seleccione origen..."
                :disabled="!esPropietario"
              />
            </div>
            <div>
              <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Especie destino</label>
              <SearchableSelect
                v-model="reemplazo.destinoId"
                :options="opcionesEspecies"
                placeholder="Seleccione destino..."
                :disabled="!esPropietario"
              />
            </div>
          </div>
          <div v-if="esPropietario">
            <button
              type="button"
              data-allow-enter
              :disabled="!reemplazo.origenId || !reemplazo.destinoId || ejecutando"
              @click="ejecutarReemplazoEspecie"
              class="px-4 py-2 rounded-lg bg-primary text-primary-fg hover:opacity-90 disabled:opacity-40 text-xs font-bold shadow-theme-xs transition-all"
            >
              Aplicar reemplazo
            </button>
          </div>
        </div>
      </section>

      <!-- Recalcular pesos y Desplazar fechas -->
      <section v-form-nav class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
        <div class="px-5 py-3.5 border-b border-border bg-surface-muted">
          <h3 class="text-sm font-black uppercase tracking-tight text-text">Recálculo y Ajuste Temporal</h3>
        </div>
        <div class="p-5 space-y-5">
          <div>
            <h4 class="text-xs font-black uppercase tracking-widest text-text-muted mb-1">Recalcular Pesos de Muestras</h4>
            <p class="text-xs text-text-muted mb-3">
              Estima el peso por relación largo-peso para todas las muestras con frecuencias de talla.
            </p>
            <Button v-if="esPropietario" size="xs" variant="primary" :disabled="ejecutando" :onClick="recalcularTodasMuestras">
              Recalcular todas las muestras
            </Button>
          </div>

          <div class="pt-4 border-t border-border space-y-3">
            <h4 class="text-xs font-black uppercase tracking-widest text-text-muted">Desplazar Fechas de Lances</h4>
            <div class="grid grid-cols-3 gap-3">
              <div>
                <label class="block text-[10px] font-black uppercase text-text-muted mb-1">Desde lance</label>
                <input v-model.number="desplazo.desde" :disabled="!esPropietario" type="number" min="1" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[10px] font-black uppercase text-text-muted mb-1">Hasta lance</label>
                <input v-model.number="desplazo.hasta" :disabled="!esPropietario" type="number" min="1" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[10px] font-black uppercase text-text-muted mb-1">Días (+/-)</label>
                <input v-model.number="desplazo.dias" :disabled="!esPropietario" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-text outline-none focus:border-primary" />
              </div>
            </div>
            <button
              v-if="esPropietario"
              type="button"
              data-allow-enter
              :disabled="ejecutando || !desplazo.dias"
              @click="ejecutarDesplazarFechas"
              class="px-4 py-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-40 text-xs font-bold transition-all"
            >
              Desplazar fechas
            </button>
          </div>
        </div>
      </section>
    </div>

    <!-- Historial de cambios con deshacer -->
    <section class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
      <div class="px-6 py-4 border-b border-border bg-surface-muted">
        <h3 class="text-sm font-black uppercase tracking-tight text-text">Historial de Cambios ({{ cambios.length }})</h3>
      </div>
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-border text-xs">
          <thead class="bg-surface-muted/50 text-text-muted uppercase text-[11px]">
            <tr>
              <th class="px-4 py-3 text-left font-bold">Fecha/Hora</th>
              <th class="px-4 py-3 text-left font-bold">Usuario</th>
              <th class="px-4 py-3 text-left font-bold">Tabla / Campo</th>
              <th class="px-4 py-3 text-left font-bold">Anterior → Nuevo</th>
              <th class="px-4 py-3 text-right font-bold" v-if="esPropietario">Acción</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border bg-surface">
            <tr v-for="c in cambios" :key="c.id" class="hover:bg-surface-muted/40">
              <td class="px-4 py-3 whitespace-nowrap text-text">{{ new Date(c.fechaHora).toLocaleString('es-AR') }}</td>
              <td class="px-4 py-3 text-text">{{ c.usuario?.fullName ?? '—' }}</td>
              <td class="px-4 py-3 font-mono text-[11px] text-primary">{{ c.tabla }}.{{ c.campo }}</td>
              <td class="px-4 py-3 max-w-xs truncate text-text-muted">
                {{ JSON.stringify(c.valorAnterior) }} → {{ JSON.stringify(c.valorNuevo) }}
              </td>
              <td class="px-4 py-3 text-right" v-if="esPropietario">
                <button
                  v-if="c.campo !== '_registro'"
                  type="button"
                  @click="deshacer(c.id)"
                  class="text-primary font-bold hover:underline"
                >
                  Deshacer
                </button>
              </td>
            </tr>
            <tr v-if="cambios.length === 0">
              <td colspan="5" class="px-4 py-8 text-center text-text-muted">Sin modificaciones registradas aún.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { toast } from 'vue-sonner';
import SearchableSelect from '@/components/common/SearchableSelect.vue';
import Button from '@/components/ui/Button.vue';
import datosMareaService from '../services/datos-marea.service';

const props = defineProps<{
  lote: any;
  catalogos: any;
  esPropietario: boolean;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void }>();

const ejecutando = ref(false);
const reemplazo = reactive({
  origenId: null as string | null,
  destinoId: null as string | null,
});
const desplazo = reactive({ desde: 1, hasta: 999, dias: 0 });

const cambios = computed(() => props.lote.cambios ?? []);

const opcionesEspecies = computed(() =>
  (props.catalogos.especies ?? []).map((e: any) => ({
    value: e.id,
    label: e.nombreCientifico ? `${e.nombreVulgar} (${e.nombreCientifico})` : e.nombreVulgar,
  })),
);

async function ejecutarReemplazoEspecie() {
  if (!reemplazo.origenId || !reemplazo.destinoId) return;
  ejecutando.value = true;
  try {
    const res = await datosMareaService.reemplazarEspecie(props.lote.id, reemplazo.origenId, reemplazo.destinoId);
    toast.success(`Especie reemplazada en ${res.afectados ?? 0} registros.`);
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo reemplazar la especie.');
  } finally {
    ejecutando.value = false;
  }
}

async function recalcularTodasMuestras() {
  ejecutando.value = true;
  try {
    const res = await datosMareaService.recalcularPesos(props.lote.id, true);
    toast.success(`Pesos recalculados en ${res.propuestas?.length ?? 0} muestras.`);
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudieron recalcular los pesos.');
  } finally {
    ejecutando.value = false;
  }
}

async function ejecutarDesplazarFechas() {
  ejecutando.value = true;
  try {
    const res = await datosMareaService.desplazarFechas(props.lote.id, desplazo.desde, desplazo.hasta, desplazo.dias);
    toast.success(`Fechas desplazadas en ${res.actualizados ?? 0} lances.`);
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudieron desplazar las fechas.');
  } finally {
    ejecutando.value = false;
  }
}

async function deshacer(cambioId: string) {
  try {
    await datosMareaService.deshacerCambio(props.lote.id, cambioId);
    toast.success('Cambio revertido.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo deshacer el cambio.');
  }
}
</script>
