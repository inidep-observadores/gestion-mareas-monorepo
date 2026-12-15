<template>
  <div class="space-y-6">
    <!-- Ficha técnica del buque estilo SIGMA + v-form-nav -->
    <section v-form-nav class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
      <div class="px-6 py-4 border-b border-border bg-surface-muted flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-black uppercase tracking-tight text-text">Ficha Técnica del Buque</h3>
          <p class="text-xs text-text-muted">Datos relevados a bordo para el informe final.</p>
        </div>
        <button
          v-if="esPropietario"
          type="button"
          data-allow-enter
          :disabled="guardando"
          @click="guardarFicha"
          class="px-4 py-2 rounded-lg bg-primary text-primary-fg hover:opacity-90 disabled:opacity-50 text-xs font-bold shadow-theme-xs transition-all"
        >
          {{ guardando ? 'Guardando...' : 'Guardar ficha' }}
        </button>
      </div>

      <div class="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Bandera</label>
          <input v-model="formFicha.bandera" :disabled="!esPropietario" type="text" class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Matrícula</label>
          <input v-model="formFicha.matricula" :disabled="!esPropietario" type="text" class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Empresa</label>
          <input v-model="formFicha.empresa" :disabled="!esPropietario" type="text" class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Tripulantes</label>
          <input v-model.number="formFicha.numeroTripulantes" :disabled="!esPropietario" type="number" class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm font-mono text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Eslora (m)</label>
          <input v-model.number="formFicha.esloraM" :disabled="!esPropietario" type="number" step="0.01" class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm font-mono text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Manga (m)</label>
          <input v-model.number="formFicha.mangaM" :disabled="!esPropietario" type="number" step="0.01" class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm font-mono text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Puntal (m)</label>
          <input v-model.number="formFicha.puntalM" :disabled="!esPropietario" type="number" step="0.01" class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm font-mono text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">TRB</label>
          <input v-model.number="formFicha.trb" :disabled="!esPropietario" type="number" step="0.01" class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm font-mono text-text outline-none focus:border-primary transition-all" />
        </div>
      </div>
    </section>

    <!-- Informe final de la marea -->
    <section v-form-nav class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
      <div class="px-6 py-4 border-b border-border bg-surface-muted flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-black uppercase tracking-tight text-text">Textos del Informe de Marea</h3>
          <p class="text-xs text-text-muted">Estos textos se incluyen automáticamente en el documento Word.</p>
        </div>
        <button
          v-if="esPropietario"
          type="button"
          data-allow-enter
          :disabled="guardando"
          @click="guardarInforme"
          class="px-4 py-2 rounded-lg bg-primary text-primary-fg hover:opacity-90 disabled:opacity-50 text-xs font-bold shadow-theme-xs transition-all"
        >
          {{ guardando ? 'Guardando...' : 'Guardar informe' }}
        </button>
      </div>

      <div class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Observaciones generales</label>
          <textarea v-model="formInforme.observacionesGenerales" :disabled="!esPropietario" rows="3" class="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Operatoria del buque</label>
          <textarea v-model="formInforme.operatoriaBuque" :disabled="!esPropietario" rows="3" class="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Comportamiento de la flota / fauna acompañante</label>
          <textarea v-model="formInforme.observacionesFauna" :disabled="!esPropietario" rows="2" class="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-text outline-none focus:border-primary transition-all" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Conclusiones</label>
          <textarea v-model="formInforme.conclusiones" :disabled="!esPropietario" rows="2" class="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-text outline-none focus:border-primary transition-all" />
        </div>
      </div>
    </section>

    <!-- Pozos y Cajones -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <section class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
        <div class="px-5 py-3.5 border-b border-border bg-surface-muted">
          <h4 class="text-xs font-black uppercase tracking-widest text-text-muted">Pozos del Buque ({{ pozos.length }})</h4>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-border text-xs">
            <thead class="bg-surface-muted/50 text-text-muted uppercase">
              <tr>
                <th class="px-4 py-2.5 text-left font-bold">Nombre / Geom.</th>
                <th class="px-4 py-2.5 text-right font-bold">Cubicaje (m³)</th>
                <th class="px-4 py-2.5 text-right font-bold">Ton.</th>
                <th class="px-4 py-2.5 text-right font-bold">Cajones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="(p, idx) in pozos" :key="p.id">
                <td class="px-4 py-2.5 font-semibold text-text">Pozo #{{ idx + 1 }} ({{ p.geometria }})</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ p.cubicajeM3X100 ? (p.cubicajeM3X100 / 100).toFixed(2) : '—' }}</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ p.toneladasX10 ? (p.toneladasX10 / 10).toFixed(1) : '—' }}</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ p.cajonesTotales ?? '—' }}</td>
              </tr>
              <tr v-if="pozos.length === 0">
                <td colspan="4" class="px-4 py-6 text-center text-text-muted">Sin pozos registrados.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
        <div class="px-5 py-3.5 border-b border-border bg-surface-muted">
          <h4 class="text-xs font-black uppercase tracking-widest text-text-muted">Cajones del Buque ({{ cajones.length }})</h4>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-border text-xs">
            <thead class="bg-surface-muted/50 text-text-muted uppercase">
              <tr>
                <th class="px-4 py-2.5 text-left font-bold">Nombre</th>
                <th class="px-4 py-2.5 text-right font-bold">Cubicaje (m³)</th>
                <th class="px-4 py-2.5 text-right font-bold">Peso (kg)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="c in cajones" :key="c.id">
                <td class="px-4 py-2.5 font-semibold text-text">{{ c.nombre }}</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ c.cubicajeM3X10000 ? (c.cubicajeM3X10000 / 10000).toFixed(4) : '—' }}</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ c.pesoKgX10 ? (c.pesoKgX10 / 10).toFixed(1) : '—' }}</td>
              </tr>
              <tr v-if="cajones.length === 0">
                <td colspan="3" class="px-4 py-6 text-center text-text-muted">Sin cajones registrados.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Bitácora -->
    <section class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
      <div class="px-6 py-4 border-b border-border bg-surface-muted flex items-center justify-between">
        <h4 class="text-sm font-black uppercase tracking-tight text-text">Notas de Bitácora ({{ notas.length }})</h4>
        <Button v-if="esPropietario" size="xs" variant="soft" :onClick="abrirNuevaNota">
          + Agregar Nota
        </Button>
      </div>
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-border text-xs">
          <thead class="bg-surface-muted/50 text-text-muted uppercase">
            <tr>
              <th class="px-4 py-3 text-left font-bold">Fecha</th>
              <th class="px-4 py-3 text-left font-bold">Título / Categoría</th>
              <th class="px-4 py-3 text-left font-bold">Detalle</th>
              <th class="px-4 py-3 text-right font-bold" v-if="esPropietario">Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border bg-surface">
            <tr v-for="n in notas" :key="n.id" class="hover:bg-surface-muted/40">
              <td class="px-4 py-3 whitespace-nowrap text-text">{{ fmtFechaUI(n.fecha) }}</td>
              <td class="px-4 py-3 font-bold text-text">{{ n.titulo || n.categoria || 'Nota' }}</td>
              <td class="px-4 py-3 text-text-muted">{{ n.contenido }}</td>
              <td class="px-4 py-3 text-right" v-if="esPropietario">
                <button type="button" @click="notaAEliminar = n" class="text-error font-bold hover:underline">Eliminar</button>
              </td>
            </tr>
            <tr v-if="notas.length === 0">
              <td colspan="4" class="px-4 py-6 text-center text-text-muted">Sin notas de bitácora.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Modal Nota (BaseModal SIGMA + DatePicker + v-form-nav) -->
    <BaseModal :show="modalNotaAbierto" title="Nueva Nota de Bitácora" maxWidth="md" @close="modalNotaAbierto = false">
      <div v-form-nav class="space-y-4">
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Fecha</label>
          <DatePicker v-model="formNota.fecha" :show-time="false" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Título</label>
          <input v-model="formNota.titulo" type="text" class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Contenido</label>
          <textarea v-model="formNota.contenido" rows="3" class="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-text outline-none focus:border-primary" />
        </div>
        <div class="flex justify-end gap-2.5 pt-2 border-t border-border">
          <Button size="sm" variant="outline" :onClick="() => (modalNotaAbierto = false)">Cancelar</Button>
          <button type="button" data-allow-enter @click="guardarNota" class="px-4 py-2 rounded-lg bg-primary text-primary-fg text-sm font-bold shadow-theme-xs hover:opacity-90">
            Guardar nota
          </button>
        </div>
      </div>
    </BaseModal>

    <ConfirmationDialog
      :show="!!notaAEliminar"
      title="Eliminar Nota de Bitácora"
      message="¿Confirma que desea eliminar esta nota de bitácora?"
      confirmText="Eliminar"
      confirmButtonClass="bg-error hover:bg-error/90 shadow-error/20"
      @close="notaAEliminar = null"
      @confirm="confirmarEliminarNota"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import BaseModal from '@/components/common/BaseModal.vue';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import DatePicker from '@/components/common/DatePicker.vue';
import Button from '@/components/ui/Button.vue';
import datosMareaService from '../services/datos-marea.service';
import { fmtFecha, fmtFechaUI } from '../types/correccion.types';

const props = defineProps<{
  lote: any;
  esPropietario: boolean;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void }>();

const guardando = ref(false);
const modalNotaAbierto = ref(false);
const notaAEliminar = ref<any>(null);

const formFicha = reactive({
  bandera: '',
  matricula: '',
  empresa: '',
  numeroTripulantes: null as number | null,
  esloraM: null as number | null,
  mangaM: null as number | null,
  puntalM: null as number | null,
  trb: null as number | null,
});

const formInforme = reactive({
  observacionesGenerales: '',
  operatoriaBuque: '',
  observacionesFauna: '',
  conclusiones: '',
});

const formNota = reactive({
  fecha: new Date().toISOString().slice(0, 10) as string | null,
  titulo: '',
  contenido: '',
});

const pozos = computed(() => props.lote.pozosBuque ?? []);
const cajones = computed(() => props.lote.cajonesBuque ?? []);
const notas = computed(() => props.lote.notasBitacora ?? []);

watch(
  () => props.lote.fichaBuque,
  (f) => {
    formFicha.bandera = f?.bandera ?? '';
    formFicha.matricula = f?.matricula ?? '';
    formFicha.empresa = f?.empresa ?? '';
    formFicha.numeroTripulantes = f?.numeroTripulantes ?? null;
    formFicha.esloraM = f?.esloraX100 != null ? f.esloraX100 / 100 : null;
    formFicha.mangaM = f?.mangaX100 != null ? f.mangaX100 / 100 : null;
    formFicha.puntalM = f?.puntalX100 != null ? f.puntalX100 / 100 : null;
    formFicha.trb = f?.trbX100 != null ? f.trbX100 / 100 : null;
  },
  { immediate: true },
);

watch(
  () => props.lote.informeMarea,
  (inf) => {
    formInforme.observacionesGenerales = inf?.observacionesGenerales ?? '';
    formInforme.operatoriaBuque = inf?.operatoriaBuque ?? '';
    formInforme.observacionesFauna = inf?.observacionesFauna ?? '';
    formInforme.conclusiones = inf?.conclusiones ?? '';
  },
  { immediate: true },
);

async function guardarFicha() {
  guardando.value = true;
  const esc2 = (v: number | null) => (v !== null && !Number.isNaN(v) ? Math.round(v * 100) : null);
  const payload = {
    bandera: formFicha.bandera || null,
    matricula: formFicha.matricula || null,
    empresa: formFicha.empresa || null,
    numeroTripulantes: formFicha.numeroTripulantes,
    esloraX100: esc2(formFicha.esloraM),
    mangaX100: esc2(formFicha.mangaM),
    puntalX100: esc2(formFicha.puntalM),
    trbX100: esc2(formFicha.trb),
  };
  try {
    if (props.lote.fichaBuque?.id) {
      await datosMareaService.actualizarRegistro(props.lote.id, 'imp_fichas_buque', props.lote.fichaBuque.id, payload);
    } else {
      await datosMareaService.crearRegistro(props.lote.id, 'imp_fichas_buque', payload);
    }
    toast.success('Ficha del buque guardada.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar la ficha.');
  } finally {
    guardando.value = false;
  }
}

async function guardarInforme() {
  guardando.value = true;
  try {
    const payload = {
      observacionesGenerales: formInforme.observacionesGenerales || null,
      operatoriaBuque: formInforme.operatoriaBuque || null,
      observacionesFauna: formInforme.observacionesFauna || null,
      conclusiones: formInforme.conclusiones || null,
    };
    if (props.lote.informeMarea?.id) {
      await datosMareaService.actualizarRegistro(props.lote.id, 'imp_informes_marea', props.lote.informeMarea.id, payload);
    } else {
      await datosMareaService.crearRegistro(props.lote.id, 'imp_informes_marea', payload);
    }
    toast.success('Informe guardado.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar el informe.');
  } finally {
    guardando.value = false;
  }
}

function abrirNuevaNota() {
  formNota.fecha = new Date().toISOString().slice(0, 10);
  formNota.titulo = '';
  formNota.contenido = '';
  modalNotaAbierto.value = true;
}

async function guardarNota() {
  if (!formNota.contenido.trim()) {
    toast.error('Ingrese el contenido de la nota.');
    return;
  }
  try {
    await datosMareaService.crearRegistro(props.lote.id, 'imp_notas_bitacora', {
      fecha: fmtFecha(formNota.fecha),
      titulo: formNota.titulo || null,
      contenido: formNota.contenido,
    });
    modalNotaAbierto.value = false;
    toast.success('Nota agregada.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar la nota.');
  }
}

async function confirmarEliminarNota() {
  const n = notaAEliminar.value;
  notaAEliminar.value = null;
  if (!n) return;
  try {
    await datosMareaService.eliminarRegistro(props.lote.id, 'imp_notas_bitacora', n.id);
    toast.success('Nota eliminada.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo eliminar.');
  }
}
</script>
