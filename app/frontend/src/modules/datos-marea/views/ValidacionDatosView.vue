<template>
  <AdminLayout>
    <div class="p-4 sm:p-6 space-y-6 font-brand">
      <!-- Encabezado -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="text-2xl font-black text-text tracking-tight">
            Validación y Datos de Marea
          </h1>
          <p class="text-sm text-text-muted mt-1">
            Recepción de archivos <code class="text-xs px-1.5 py-0.5 rounded bg-surface-muted border border-border text-text font-mono">.marea.json</code> (OBS 2027), corrección en área de trabajo y consolidación.
          </p>
        </div>

        <button
          type="button"
          @click="abrirModalImportar"
          class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-fg hover:opacity-90 text-sm font-bold shadow-theme-xs transition-all"
        >
          <span>+ Importar .marea.json</span>
        </button>
      </div>

      <!-- Filtros -->
      <div class="flex flex-wrap items-center justify-between gap-3 bg-surface p-3.5 rounded-2xl border border-border shadow-theme-xs">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[10px] font-black uppercase tracking-widest text-text-muted mr-2">
            Estado del lote:
          </span>
          <button
            v-for="est in estadosFiltro"
            :key="est.value"
            type="button"
            @click="seleccionarEstado(est.value)"
            :class="[
              'px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
              filtroEstado === est.value
                ? 'bg-primary text-primary-fg shadow-xs'
                : 'bg-surface-muted text-text-muted hover:text-text border border-border',
            ]"
          >
            {{ est.label }}
          </button>
        </div>

        <label v-if="!filtroEstado" class="inline-flex items-center gap-2 text-xs font-semibold text-text-muted cursor-pointer select-none">
          <input v-model="incluirHistoricos" type="checkbox" class="w-4 h-4 rounded border-border text-primary focus:ring-primary" />
          <span>Incluir reemplazados (histórico)</span>
        </label>
      </div>

      <!-- Tabla de Lotes -->
      <div class="bg-surface rounded-2xl border border-border overflow-hidden shadow-theme-xs">
        <div v-if="cargando" class="py-12 flex flex-col items-center justify-center">
          <div class="w-7 h-7 border-3 border-primary/20 border-t-primary rounded-full animate-spin"></div>
          <p class="text-xs font-bold text-text-muted mt-3 uppercase tracking-widest">Cargando lotes de importación...</p>
        </div>

        <div v-else-if="lotesVisibles.length === 0" class="p-12 text-center text-sm text-text-muted font-medium">
          No hay lotes registrados con el filtro seleccionado.
        </div>

        <div v-else class="overflow-x-auto">
          <table class="min-w-full divide-y divide-border text-sm">
            <thead class="bg-surface-muted text-[11px] uppercase tracking-wider text-text-muted">
              <tr>
                <th class="px-4 py-3 text-left font-bold">Marea / Entrega</th>
                <th class="px-4 py-3 text-left font-bold">Buque</th>
                <th class="px-4 py-3 text-left font-bold">Estado Marea</th>
                <th class="px-4 py-3 text-left font-bold">Estado Lote</th>
                <th class="px-4 py-3 text-left font-bold">Asignado a</th>
                <th class="px-4 py-3 text-left font-bold">Resumen</th>
                <th class="px-4 py-3 text-right font-bold">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr
                v-for="lote in lotesVisibles"
                :key="lote.id"
                :class="[
                  'hover:bg-surface-muted/50 transition-colors',
                  esHistorico(lote.estado) ? 'opacity-60 bg-surface-muted/30' : '',
                ]"
              >
                <td class="px-4 py-3 whitespace-nowrap">
                  <div class="font-bold text-text">
                    {{ lote.marea.anioMarea }}-{{ String(lote.marea.nroMarea).padStart(3, '0') }}
                    <span class="ml-1 text-xs font-normal text-text-muted">({{ lote.marea.tipoMarea }})</span>
                  </div>
                  <div class="text-[11px] text-text-muted mt-0.5">
                    Recibido: {{ fmtFechaHora(lote.creadoEn) }}
                  </div>
                </td>
                <td class="px-4 py-3 text-text font-medium">
                  {{ lote.marea.buque?.nombreBuque }}
                  <span class="block text-xs font-normal text-text-muted">Mat. {{ lote.marea.buque?.matricula }}</span>
                </td>
                <td class="px-4 py-3 text-xs text-text">
                  {{ lote.marea.estadoActual?.nombre }}
                </td>
                <td class="px-4 py-3">
                  <span :class="badgeEstadoClase(lote.estado)" class="px-2.5 py-0.5 rounded-full text-xs font-bold border">
                    {{ lote.estado }}
                  </span>
                  <span v-if="lote._count?.referenciasPendientes && !esHistorico(lote.estado)" class="block mt-1 text-[11px] font-semibold text-warning">
                    Catálogos sin conciliar
                  </span>
                </td>
                <td class="px-4 py-3 text-xs text-text-muted">
                  {{ lote.usuarioBloqueo?.fullName ?? 'Sin asignar' }}
                </td>
                <td class="px-4 py-3 text-xs">
                  <div v-if="lote.resumenIngesta" class="flex flex-wrap gap-2">
                    <span class="text-text font-medium">{{ lote.resumenIngesta.lances }} lances</span>
                    <span
                      :class="lote.resumenIngesta.errores > 0 ? 'text-error font-bold' : 'text-success font-bold'"
                    >
                      {{ lote.resumenIngesta.errores }} err.
                    </span>
                    <span class="text-warning font-semibold">
                      {{ lote.resumenIngesta.advertencias }} adv.
                    </span>
                  </div>
                  <span v-else class="text-text-muted">—</span>
                </td>
                <td class="px-4 py-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    @click="irACorreccion(lote.id)"
                    :class="[
                      'px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all',
                      claseBotonAccion(lote),
                    ]"
                  >
                    {{ textoBotonAccion(lote) }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Modal Importar .marea.json (BaseModal SIGMA) -->
    <BaseModal
      :show="modalImportarAbierto"
      :title="importado ? 'Marea importada' : 'Recibir archivo .marea.json (OBS 2027)'"
      maxWidth="lg"
      @close="cerrarModalImportar"
    >
      <div v-if="importado" class="space-y-5">
        <ResumenImportacion :resumen="importado.resumen!" :pendientes="importado.pendientesConciliacion ?? 0" />
        <div class="flex justify-end gap-3">
          <button
            type="button"
            class="px-4 py-2 rounded-lg border border-border bg-surface text-xs font-bold text-text hover:bg-surface-muted transition-colors"
            @click="cerrarModalImportar"
          >
            Cerrar
          </button>
          <button
            type="button"
            class="px-4 py-2 rounded-lg bg-primary text-primary-fg hover:opacity-90 text-xs font-bold shadow-theme-xs transition-all"
            @click="irACorreccion(importado.loteId!)"
          >
            Abrir la marea
          </button>
        </div>
      </div>
      <div v-else v-form-nav class="space-y-4">
        <!-- Buscador de Marea -->
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">
            1. Seleccione la marea en SIGMA
          </label>
          <input
            v-model="busquedaMarea"
            @input="buscarMareas"
            type="text"
            placeholder="Buscar por número, año o buque..."
            class="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary focus:ring-3 focus:ring-primary/10 transition-all"
          />
          <ul
            v-if="resultadosMareas.length > 0 && !mareaSeleccionada"
            class="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-border bg-surface divide-y divide-border shadow-lg"
          >
            <li
              v-for="m in resultadosMareas"
              :key="m.id"
              @click="seleccionarMarea(m)"
              class="px-3.5 py-2.5 text-xs cursor-pointer hover:bg-primary/10 text-text transition-colors"
            >
              <strong class="block">{{ m.title }}</strong>
              <span class="text-text-muted">{{ m.subtitle }}</span>
            </li>
          </ul>
          <div
            v-if="mareaSeleccionada"
            class="mt-2 flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-primary/10 border border-primary/20 text-xs text-text"
          >
            <div>
              <strong class="block text-primary">{{ mareaSeleccionada.title }}</strong>
              <span class="text-text-muted">{{ mareaSeleccionada.subtitle }}</span>
            </div>
            <button type="button" @click="seleccionarMarea(null)" class="text-primary underline font-bold">
              Cambiar
            </button>
          </div>
        </div>

        <!-- Archivo -->
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">
            2. Archivo exportado por OBS 2027 (.marea.json)
          </label>
          <input
            type="file"
            accept=".json,.marea.json"
            @change="onFileSelected"
            class="block w-full text-xs text-text-muted file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-border file:text-xs file:font-bold file:bg-surface-muted file:text-text hover:file:bg-primary/10 transition-all"
          />
        </div>

        <!-- Confirmación diferencias cabecera -->
        <div
          v-if="requiereConfirmacionCabecera"
          class="p-3.5 rounded-xl bg-warning/10 border border-warning/30 space-y-2 text-xs text-text"
        >
          <p class="font-bold text-warning">Se detectaron diferencias entre el archivo y la marea seleccionada:</p>
          <ul class="list-disc pl-5 space-y-0.5 text-text-muted">
            <li v-for="dif in diferenciasCabecera" :key="dif">{{ dif }}</li>
          </ul>
          <label class="flex items-center gap-2 pt-1 font-semibold cursor-pointer">
            <input v-model="confirmarDiferenciaCabecera" type="checkbox" class="rounded border-border text-primary focus:ring-primary" />
            Confirmo que el archivo corresponde a esta marea
          </label>
          <input
            v-if="confirmarDiferenciaCabecera"
            v-model="motivoDiferenciaCabecera"
            type="text"
            placeholder="Indique el motivo de la diferencia..."
            class="w-full px-3 py-2 rounded-lg border border-border bg-background text-text outline-none focus:border-primary"
          />
        </div>

        <!-- Confirmación reemplazo -->
        <div
          v-if="requiereConfirmacionReemplazo"
          class="p-3.5 rounded-xl bg-error/10 border border-error/30 space-y-2 text-xs text-text"
        >
          <p class="font-bold text-error">
            Ya existe un lote activo en área de trabajo para esta marea. Si continúa, se reemplazarán todos los datos y correcciones previas (el lote anterior quedará en el historial).
          </p>
          <label class="flex items-center gap-2 font-semibold cursor-pointer">
            <input v-model="confirmarReemplazo" type="checkbox" class="rounded border-border text-error focus:ring-error" />
            Confirmo el reemplazo completo del lote anterior
          </label>
        </div>

        <!-- Error visible en el modal -->
        <div
          v-if="errorImportacion"
          class="p-3.5 rounded-xl bg-error/10 border border-error/30 text-xs text-error font-semibold"
        >
          {{ errorImportacion }}
        </div>

        <div class="flex justify-end gap-3 pt-2">
          <button
            type="button"
            @click="cerrarModalImportar"
            class="px-4 py-2 rounded-lg border border-border bg-surface text-xs font-bold text-text hover:bg-surface-muted transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-allow-enter
            :disabled="importando || !mareaSeleccionada || !archivoSeleccionado || faltaConfirmar"
            @click="ejecutarImportacion"
            class="px-4 py-2 rounded-lg bg-primary text-primary-fg hover:opacity-90 disabled:opacity-50 text-xs font-bold shadow-theme-xs transition-all"
          >
            {{ importando ? 'Procesando...' : 'Importar al área de trabajo' }}
          </button>
        </div>
      </div>
    </BaseModal>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import AdminLayout from '@/components/layout/AdminLayout.vue';
import BaseModal from '@/components/common/BaseModal.vue';
import { useAuthStore } from '@/modules/auth/stores/auth.store';
import mareasService from '@/modules/mareas/services/mareas.service';
import datosMareaService from '../services/datos-marea.service';
import ResumenImportacion from '../components/ResumenImportacion.vue';
import type { ResultadoIngestaMarea } from '../types/importacion.types';

const router = useRouter();
const authStore = useAuthStore();

const cargando = ref(false);
const lotes = ref<any[]>([]);
const filtroEstado = ref<string>('');
const incluirHistoricos = ref(false);

const modalImportarAbierto = ref(false);
const busquedaMarea = ref('');
const resultadosMareas = ref<any[]>([]);
const mareaSeleccionada = ref<any>(null);
const archivoSeleccionado = ref<File | null>(null);
const importando = ref(false);

const requiereConfirmacionCabecera = ref(false);
const diferenciasCabecera = ref<string[]>([]);
const confirmarDiferenciaCabecera = ref(false);
const motivoDiferenciaCabecera = ref('');

const requiereConfirmacionReemplazo = ref(false);
const confirmarReemplazo = ref(false);
const errorImportacion = ref('');
const importado = ref<ResultadoIngestaMarea | null>(null);

const faltaConfirmar = computed(
  () =>
    (requiereConfirmacionCabecera.value && !(confirmarDiferenciaCabecera.value && motivoDiferenciaCabecera.value.trim())) ||
    (requiereConfirmacionReemplazo.value && !confirmarReemplazo.value),
);

const estadosFiltro = [
  { value: '', label: 'Activos' },
  { value: 'RECIBIDO', label: 'Recibido' },
  { value: 'EN_CORRECCION', label: 'En corrección' },
  { value: 'DELEGADO', label: 'Delegado' },
  { value: 'CONSOLIDADO', label: 'Consolidado' },
];

const esHistorico = (estado: string) => estado === 'REEMPLAZADO' || estado === 'DESESTIMADO';

const lotesVisibles = computed(() => {
  if (filtroEstado.value || incluirHistoricos.value) return lotes.value;
  return lotes.value.filter((l) => !esHistorico(l.estado));
});

const fmtFechaHora = (iso?: string | null) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const textoBotonAccion = (lote: any) => {
  if (esHistorico(lote.estado)) return 'Ver histórico (solo lectura)';
  if (lote.estado === 'CONSOLIDADO') return 'Ver / Exportar';
  if (lote.estado === 'RECIBIDO') return 'Tomar y corregir';
  if (lote.estado === 'EN_CORRECCION') {
    if (!lote.usuarioBloqueoId) return 'Tomar y corregir';
    return lote.usuarioBloqueoId === authStore.user?.id ? 'Continuar corrección' : 'Ver (en uso)';
  }
  return 'Abrir área de trabajo';
};

const claseBotonAccion = (lote: any) => {
  if (esHistorico(lote.estado)) {
    return 'border border-border text-text-muted hover:bg-surface-muted';
  }
  if (lote.estado === 'RECIBIDO' || (lote.estado === 'EN_CORRECCION' && lote.usuarioBloqueoId === authStore.user?.id)) {
    return 'bg-primary text-primary-fg hover:opacity-90 shadow-theme-xs';
  }
  return 'bg-primary/10 text-primary hover:bg-primary/20';
};

const badgeEstadoClase = (estado: string) => {
  switch (estado) {
    case 'RECIBIDO':
      return 'bg-info/10 text-info border-info/20';
    case 'EN_CORRECCION':
      return 'bg-warning/10 text-warning border-warning/20';
    case 'CONSOLIDADO':
      return 'bg-success/10 text-success border-success/20';
    case 'DELEGADO':
      return 'bg-purple/10 text-purple border-purple/20';
    default:
      return 'bg-surface-muted text-text-muted border-border';
  }
};

const cargarLotes = async () => {
  cargando.value = true;
  try {
    lotes.value = await datosMareaService.listarLotes(filtroEstado.value || undefined);
  } catch (error: any) {
    toast.error(error?.response?.data?.message || 'No fue posible cargar los lotes.');
  } finally {
    cargando.value = false;
  }
};

const seleccionarEstado = (estado: string) => {
  filtroEstado.value = estado;
  cargarLotes();
};

const irACorreccion = (loteId: string) => {
  router.push({ name: 'CorreccionLote', params: { loteId } });
};

// Lo confirmado vale para esa marea y ese archivo: al cambiar uno, se vuelve a preguntar
const reiniciarConfirmaciones = () => {
  requiereConfirmacionCabecera.value = false;
  confirmarDiferenciaCabecera.value = false;
  motivoDiferenciaCabecera.value = '';
  requiereConfirmacionReemplazo.value = false;
  confirmarReemplazo.value = false;
  errorImportacion.value = '';
};

const abrirModalImportar = () => {
  mareaSeleccionada.value = null;
  archivoSeleccionado.value = null;
  busquedaMarea.value = '';
  resultadosMareas.value = [];
  importado.value = null;
  reiniciarConfirmaciones();
  modalImportarAbierto.value = true;
};

const cerrarModalImportar = () => {
  modalImportarAbierto.value = false;
};

const buscarMareas = async () => {
  if (busquedaMarea.value.trim().length < 2) {
    resultadosMareas.value = [];
    return;
  }
  try {
    resultadosMareas.value = await mareasService.search(busquedaMarea.value.trim());
  } catch {
    resultadosMareas.value = [];
  }
};

const seleccionarMarea = (m: any) => {
  mareaSeleccionada.value = m;
  resultadosMareas.value = [];
  reiniciarConfirmaciones();
};

const onFileSelected = (event: Event) => {
  const target = event.target as HTMLInputElement;
  archivoSeleccionado.value = target.files?.[0] ?? null;
  reiniciarConfirmaciones();
};

const ejecutarImportacion = async () => {
  if (!mareaSeleccionada.value || !archivoSeleccionado.value) return;
  importando.value = true;
  errorImportacion.value = '';
  try {
    const res = await datosMareaService.importarArchivo(mareaSeleccionada.value.id, archivoSeleccionado.value, {
      confirmarDiferenciaCabecera: confirmarDiferenciaCabecera.value,
      motivoDiferenciaCabecera: motivoDiferenciaCabecera.value || undefined,
      confirmarReemplazo: confirmarReemplazo.value,
    });

    if (res.requiereConfirmacionReemplazo) {
      requiereConfirmacionReemplazo.value = true;
      toast.warning('Ya existe un lote activo para esta marea. Confirme si desea reemplazarlo.');
      return;
    }

    if (res.requiereConfirmacionCabecera) {
      requiereConfirmacionCabecera.value = true;
      diferenciasCabecera.value = res.diferenciasCabecera || [];
      toast.warning('Existen diferencias en la cabecera. Por favor confirme antes de continuar.');
      return;
    }

    toast.success('La marea se importó correctamente.');
    importado.value = res;
    cargarLotes();
  } catch (error: any) {
    const msg = error?.response?.data?.message || error?.message || 'Error al importar el archivo.';
    errorImportacion.value = msg;
    toast.error(msg);
  } finally {
    importando.value = false;
  }
};

onMounted(() => {
  cargarLotes();
});
</script>
