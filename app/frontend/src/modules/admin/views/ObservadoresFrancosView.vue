<template>
  <AdminLayout>
    <div class="sticky top-[56px] lg:top-[72px] z-30 bg-surface pt-2 pb-3 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 border-b border-border mb-6 flex flex-col gap-4">
      <BackButton routeName="SistemaObservadores" label="Regresar al Panel" />

      <!-- Encabezado Principal & Acciones -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-black text-text uppercase tracking-tight">Planilla Mensual de Francos</h1>
          <p class="text-sm font-medium text-text-muted mt-1">
            Francos compensatorios generados en fines de semana y feriados por marea
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <!-- Selector de Mes -->
          <div class="relative">
            <select
              v-model="selectedMonth"
              @change="fetchData"
              class="h-10 pl-4 pr-10 rounded-lg border bg-surface text-sm font-bold border-border outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 appearance-none transition-all text-text cursor-pointer"
            >
              <option v-for="(m, i) in months" :key="i" :value="i + 1">{{ m }}</option>
            </select>
            <ChevronDownIcon class="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
          </div>

          <!-- Selector de Año -->
          <div class="relative">
            <select
              v-model="selectedYear"
              @change="fetchData"
              class="h-10 pl-4 pr-10 rounded-lg border bg-surface text-sm font-bold border-border outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 appearance-none transition-all text-text cursor-pointer"
            >
              <option v-for="y in availableYears" :key="y" :value="y">{{ y }}</option>
            </select>
            <ChevronDownIcon class="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
          </div>

          <ExportExcelButton
            label="EXPORTAR"
            title="Exportar planilla de francos a Excel"
            :loading="isExporting"
            :disabled="isLoading || !data || filteredItems.length === 0"
            @click="exportToExcel"
            class="px-4 py-1.5 h-10 rounded bg-surface shadow-theme-xs border-border"
          />
        </div>
      </div>

      <!-- Filtros Compactos Expandibles -->
      <div v-if="data" class="rounded-xl border border-border bg-surface shadow-sm overflow-hidden">
        <button
          @click="isFiltersExpanded = !isFiltersExpanded"
          class="w-full flex items-center justify-between px-4 py-3 text-left transition-colors hover:bg-surface-muted/50 cursor-pointer"
        >
          <span class="text-xs font-black uppercase tracking-widest text-text">
            Filtros
          </span>
          <ChevronDownIcon
            class="w-4 h-4 text-text-muted transition-transform duration-300"
            :class="{ 'rotate-180': isFiltersExpanded }"
          />
        </button>

        <Transition
          enter-active-class="transition-all duration-300 ease-out"
          enter-from-class="max-h-0 opacity-0"
          enter-to-class="max-h-[500px] opacity-100"
          leave-active-class="transition-all duration-200 ease-in"
          leave-from-class="max-h-[500px] opacity-100"
          leave-to-class="max-h-0 opacity-0"
        >
          <div v-if="isFiltersExpanded" class="p-4 pt-0 border-t border-border/50 flex flex-wrap items-center gap-6">
            <SearchInput
              v-model="searchQuery"
              placeholder="Buscar observador, marea o buque..."
              class="w-full md:w-72 shrink-0"
            />

            <div class="flex flex-wrap items-center gap-4 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[10px] font-black uppercase tracking-widest text-text-muted mr-1">Observador:</span>
                <button
                  v-for="t in tiposObservador"
                  :key="t"
                  @click="toggleTipoObservador(t)"
                  class="px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase transition-all cursor-pointer"
                  :class="activeTipoObservador.has(t) ? 'bg-primary/10 border border-primary text-primary' : 'bg-surface border border-border text-text-muted opacity-50'"
                >
                  {{ t }}
                </button>
              </div>

              <div class="w-px h-6 bg-border mx-2 hidden lg:block"></div>

              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[10px] font-black uppercase tracking-widest text-text-muted mr-1">Contrato:</span>
                <button
                  v-for="c in tiposContrato"
                  :key="c"
                  @click="toggleTipoContrato(c)"
                  class="px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase transition-all cursor-pointer"
                  :class="activeTipoContrato.has(c) ? 'bg-info/10 border border-info text-info' : 'bg-surface border border-border text-text-muted opacity-50'"
                >
                  {{ c }}
                </button>
              </div>
            </div>
          </div>
        </Transition>
      </div>
    </div>

    <!-- Contenido -->
    <div class="space-y-6">
      <div v-if="isLoading" class="flex flex-col items-center justify-center py-20 gap-3 text-text-muted">
        <div class="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
        <span class="text-sm font-medium">Calculando francos del período...</span>
      </div>

      <div
        v-else-if="data && filteredItems.length === 0"
        class="rounded-2xl border border-border bg-surface p-12 text-center shadow-sm"
      >
        <p class="text-base font-bold text-text">No se encontraron registros para el período y filtros seleccionados.</p>
        <p class="text-sm text-text-muted mt-1">
          Verifique el mes seleccionado o ajuste los filtros de tipo de observador y contrato.
        </p>
      </div>

      <div v-else-if="data" class="rounded-2xl border border-border bg-surface shadow-sm overflow-hidden">
        <!-- Barra de resumen -->
        <div class="px-5 py-3 bg-surface-muted/40 border-b border-border flex flex-wrap items-center justify-between gap-3 text-xs">
          <span class="font-bold text-text-muted">
            Mostrando <span class="text-text font-black">{{ filteredItems.length }}</span>
            {{ filteredItems.length === 1 ? 'registro' : 'registros' }}
          </span>
          <div class="flex items-center gap-4">
            <span class="font-bold text-text-muted">
              Total francos del mes:
              <span class="text-primary font-black">{{ totalFrancosMes }}</span>
            </span>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-border bg-surface-muted/60 text-[11px] font-black uppercase tracking-wider text-text-muted">
                <th class="px-4 py-3.5">Marea</th>
                <th class="px-4 py-3.5">Observador</th>
                <th class="px-4 py-3.5">Tipo de Contrato</th>
                <th class="px-4 py-3.5">Período Observador</th>
                <th class="px-4 py-3.5">Navegación (Etapas)</th>
                <th class="px-4 py-3.5 text-center">Francos Totales Marea</th>
                <th class="px-4 py-3.5 text-center">Francos en {{ months[selectedMonth - 1] }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border text-sm">
              <tr
                v-for="item in filteredItems"
                :key="`${item.mareaId}_${item.observador.id}`"
                @click="selectedItem = item"
                class="cursor-pointer transition-colors"
                :class="isSelected(item) ? 'bg-primary/5 hover:bg-primary/10' : 'hover:bg-surface-muted/30'"
              >
                <!-- Código de Marea -->
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <div class="flex items-center gap-2">
                    <span class="font-black text-text">{{ item.codigoMarea }}</span>
                    <span
                      v-if="item.esSecundario"
                      class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-info/10 text-info border border-info/20"
                    >
                      Secundario
                    </span>
                  </div>
                  <div v-if="item.buqueNombre" class="text-xs text-text-muted mt-0.5">
                    {{ item.buqueNombre }}
                  </div>
                </td>

                <!-- Nombre del Observador -->
                <td class="px-4 py-3.5">
                  <div class="font-bold text-text">
                    {{ item.observador.apellido }}, {{ item.observador.nombre }}
                  </div>
                  <div class="text-xs text-text-muted flex items-center gap-2 mt-0.5">
                    <span>Leg. #{{ item.observador.codigoInterno }}</span>
                    <span>•</span>
                    <span>{{ item.observador.tipoObservador }}</span>
                  </div>
                </td>

                <!-- Tipo de Contrato -->
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <span class="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-surface-muted text-text border border-border">
                    {{ item.observador.tipoContrato }}
                  </span>
                </td>

                <!-- Período Observador -->
                <td class="px-4 py-3.5 whitespace-nowrap text-xs">
                  <div class="flex flex-col gap-1">
                    <div>
                      <span class="text-text-muted font-semibold">Inicio: </span>
                      <span class="font-bold text-text">{{ formatFecha(item.fechaInicioObservador) }}</span>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <span class="text-text-muted font-semibold">Fin: </span>
                      <span v-if="item.fechaFinObservador" class="font-bold text-text">
                        {{ formatFecha(item.fechaFinObservador) }}
                      </span>
                      <span
                        v-else-if="item.enCurso"
                        class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-warning/15 text-warning border border-warning/30"
                      >
                        En curso
                      </span>
                      <span v-else class="text-text-muted">-</span>
                    </div>
                  </div>
                </td>

                <!-- Navegación (Etapas) -->
                <td class="px-4 py-3.5 whitespace-nowrap text-xs">
                  <div class="flex flex-col gap-1">
                    <div>
                      <span class="text-text-muted font-semibold">Zarpada 1ª: </span>
                      <span class="font-bold text-text">{{ formatFecha(item.fechaZarpada) }}</span>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <span class="text-text-muted font-semibold">Arribo últ.: </span>
                      <span v-if="item.fechaArribo" class="font-bold text-text">
                        {{ formatFecha(item.fechaArribo) }}
                      </span>
                      <span
                        v-else-if="item.enCurso"
                        class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-warning/15 text-warning border border-warning/30"
                      >
                        En curso
                      </span>
                      <span v-else class="text-text-muted">-</span>
                    </div>
                  </div>
                </td>

                <!-- Francos Totales Marea -->
                <td class="px-4 py-3.5 text-center whitespace-nowrap">
                  <span
                    class="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-lg text-sm font-black"
                    :class="item.francosTotalesMarea > 0 ? 'bg-surface-muted text-text border border-border' : 'text-text-muted'"
                  >
                    {{ item.francosTotalesMarea }}
                  </span>
                </td>

                <!-- Francos en el Mes -->
                <td class="px-4 py-3.5 text-center whitespace-nowrap">
                  <span
                    class="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-lg text-sm font-black"
                    :class="item.francosMes > 0 ? 'bg-primary/15 text-primary border border-primary/30' : 'bg-surface-muted/50 text-text-muted'"
                  >
                    {{ item.francosMes }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Panel Lateral de Detalle de Francos -->
    <TransitionRoot :show="!!selectedItem" as="template">
      <Dialog as="div" class="relative z-50" @close="selectedItem = null">
        <TransitionChild
          as="template"
          enter="ease-out duration-300"
          enter-from="opacity-0"
          enter-to="opacity-100"
          leave="ease-in duration-200"
          leave-from="opacity-100"
          leave-to="opacity-0"
        >
          <div class="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity" />
        </TransitionChild>

        <div class="fixed inset-0 overflow-hidden">
          <div class="absolute inset-0 overflow-hidden">
            <div class="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10">
              <TransitionChild
                as="template"
                enter="transform transition ease-in-out duration-300"
                enter-from="translate-x-full"
                enter-to="translate-x-0"
                leave="transform transition ease-in-out duration-200"
                leave-from="translate-x-0"
                leave-to="translate-x-full"
              >
                <DialogPanel class="pointer-events-auto w-screen max-w-md bg-surface border-l border-border shadow-2xl flex flex-col h-full">
                  <!-- Cabecera -->
                  <div v-if="selectedItem" class="px-6 py-5 border-b border-border flex items-start justify-between gap-4 bg-surface-muted/30">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                          {{ selectedItem.codigoMarea }}
                        </span>
                        <span
                          v-if="selectedItem.esSecundario"
                          class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-info/10 text-info border border-info/20"
                        >
                          Secundario
                        </span>
                        <span
                          v-if="selectedItem.enCurso"
                          class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-warning/15 text-warning border border-warning/30"
                        >
                          En curso
                        </span>
                      </div>
                      <DialogTitle class="text-lg font-black text-text mt-2 truncate">
                        {{ selectedItem.observador.apellido }}, {{ selectedItem.observador.nombre }}
                      </DialogTitle>
                      <p class="text-xs text-text-muted mt-0.5">
                        {{ selectedItem.observador.tipoContrato }}
                        <span v-if="selectedItem.buqueNombre"> • {{ selectedItem.buqueNombre }}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      @click="selectedItem = null"
                      class="p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-surface-muted transition-colors cursor-pointer"
                      aria-label="Cerrar detalle"
                    >
                      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <!-- Resumen -->
                  <div v-if="selectedItem" class="px-6 py-4 grid grid-cols-2 gap-3 border-b border-border bg-surface">
                    <div class="rounded-xl border border-primary/20 bg-primary/5 p-3">
                      <div class="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                        En {{ months[selectedMonth - 1] }}
                      </div>
                      <div class="text-2xl font-black text-primary mt-0.5">
                        {{ selectedItem.francosMes }}
                      </div>
                    </div>
                    <div class="rounded-xl border border-border bg-surface-muted/40 p-3">
                      <div class="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                        Total marea
                      </div>
                      <div class="text-2xl font-black text-text mt-0.5">
                        {{ selectedItem.francosTotalesMarea }}
                      </div>
                    </div>
                  </div>

                  <!-- Listado de días que generaron franco -->
                  <div v-if="selectedItem" class="flex-1 overflow-y-auto px-6 py-4 space-y-3">
                    <div class="flex items-center justify-between">
                      <h3 class="text-xs font-black uppercase tracking-widest text-text-muted">
                        Detalle de días computados ({{ selectedItem.detalleFrancos.length }})
                      </h3>
                    </div>

                    <div
                      v-if="selectedItem.detalleFrancos.length === 0"
                      class="rounded-xl border border-dashed border-border p-6 text-center text-sm text-text-muted"
                    >
                      Esta marea no generó francos compensatorios porque todos sus días evaluados fueron hábiles.
                    </div>

                    <div
                      v-for="dia in selectedItem.detalleFrancos"
                      :key="dia.fecha"
                      class="rounded-xl border p-3.5 transition-colors"
                      :class="dia.enMesSeleccionado ? 'border-primary/30 bg-primary/[0.03]' : 'border-border bg-surface'"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-sm font-bold text-text capitalize">
                          {{ formatFechaConDia(dia.fecha) }}
                        </span>
                        <span
                          class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                          :class="dia.enMesSeleccionado ? 'bg-primary/15 text-primary' : 'bg-surface-muted text-text-muted'"
                        >
                          {{ dia.enMesSeleccionado ? months[selectedMonth - 1] : 'Otro período' }}
                        </span>
                      </div>

                      <div class="flex flex-wrap items-center gap-1.5 mt-2">
                        <span
                          v-if="dia.feriadoNombre"
                          class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-error/10 text-error border border-error/20"
                        >
                          Feriado: {{ dia.feriadoNombre }}
                        </span>
                        <span
                          v-if="dia.esFinSemana"
                          class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-warning/15 text-warning border border-warning/30"
                        >
                          Fin de semana
                        </span>
                      </div>

                      <div class="mt-2 text-xs text-text-muted flex items-center gap-1.5">
                        <span class="font-semibold text-text">{{ formatEstadoLabel(dia.estado) }}</span>
                        <span v-if="dia.detalle && dia.estado !== 'NAVEGANDO'">• {{ dia.detalle }}</span>
                      </div>
                    </div>
                  </div>
                </DialogPanel>
              </TransitionChild>
            </div>
          </div>
        </div>
      </Dialog>
    </TransitionRoot>
  </AdminLayout>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { Dialog, DialogPanel, DialogTitle, TransitionRoot, TransitionChild } from '@headlessui/vue';
import AdminLayout from '@/components/layout/AdminLayout.vue';
import BackButton from '@/components/common/BackButton.vue';
import SearchInput from '@/components/ui/SearchInput.vue';
import ExportExcelButton from '@/modules/shared/components/ExportExcelButton.vue';
import { ChevronDownIcon } from '@/icons';
import { toast } from 'vue-sonner';
import presentismoApi from '../services/presentismo.service';
import presentismoExportService from '../services/presentismo-export.service';
import type { PlanillaFrancosResponse, FrancoMareaRow } from '../interfaces/planilla-francos.interface';

const currentDate = new Date();
const selectedMonth = ref(currentDate.getMonth() + 1);
const selectedYear = ref(currentDate.getFullYear());
const availableYears = Array.from({ length: 5 }, (_, i) => currentDate.getFullYear() - 2 + i);

const months = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const data = ref<PlanillaFrancosResponse | null>(null);
const selectedItem = ref<FrancoMareaRow | null>(null);
const isLoading = ref(false);
const isExporting = ref(false);
const searchQuery = ref('');
const isFiltersExpanded = ref(true);

const activeTipoObservador = ref(new Set<string>());
const activeTipoContrato = ref(new Set<string>());

const tiposObservador = computed(() => {
  if (!data.value) return [];
  return Array.from(new Set(data.value.items.map(r => r.observador.tipoObservador))).sort();
});

const tiposContrato = computed(() => {
  if (!data.value) return [];
  return Array.from(new Set(data.value.items.map(r => r.observador.tipoContrato))).sort();
});

const filteredItems = computed(() => {
  if (!data.value) return [];
  const s = searchQuery.value.trim().toLowerCase();

  return data.value.items.filter(item => {
    const o = item.observador;
    const matchSearch =
      !s ||
      `${o.nombre} ${o.apellido} ${o.codigoInterno} ${item.codigoMarea} ${item.buqueNombre || ''}`
        .toLowerCase()
        .includes(s);
    const matchTO = activeTipoObservador.value.has(o.tipoObservador);
    const matchTC = activeTipoContrato.value.has(o.tipoContrato);
    return matchSearch && matchTO && matchTC;
  });
});

const totalFrancosMes = computed(() => {
  return filteredItems.value.reduce((acc, item) => acc + item.francosMes, 0);
});

const toggleTipoObservador = (t: string) => {
  if (activeTipoObservador.value.has(t)) {
    activeTipoObservador.value.delete(t);
  } else {
    activeTipoObservador.value.add(t);
  }
};

const toggleTipoContrato = (c: string) => {
  if (activeTipoContrato.value.has(c)) {
    activeTipoContrato.value.delete(c);
  } else {
    activeTipoContrato.value.add(c);
  }
};

const formatFecha = (val: string | null): string => {
  if (!val) return '-';
  const d = new Date(val);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Argentina/Buenos_Aires',
  });
};

const formatFechaConDia = (isoDate: string): string => {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return dateObj.toLocaleDateString('es-AR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Argentina/Buenos_Aires',
  });
};

const formatEstadoLabel = (estado: string): string => {
  const map: Record<string, string> = {
    NAVEGANDO: 'Navegando',
    PUERTO: 'En puerto',
    VIAJE: 'En viaje',
    ESPERANDO_ZARPADA: 'Esperando zarpada',
  };
  return map[estado] || estado;
};

const isSelected = (item: FrancoMareaRow): boolean => {
  if (!selectedItem.value) return false;
  return selectedItem.value.mareaId === item.mareaId && selectedItem.value.observador.id === item.observador.id;
};

const fetchData = async () => {
  selectedItem.value = null;
  isLoading.value = true;
  try {
    const res = await presentismoApi.obtenerPlanillaFrancos(selectedYear.value, selectedMonth.value);

    // Inicializar filtros por defecto igual que en Presentismo (excluir TECNICO y MONOTRIBUTISTA)
    const newActiveTO = new Set<string>();
    const newActiveTC = new Set<string>();

    res.items.forEach(item => {
      if (item.observador.tipoObservador !== 'TECNICO') {
        newActiveTO.add(item.observador.tipoObservador);
      }
      if (item.observador.tipoContrato !== 'MONOTRIBUTISTA') {
        newActiveTC.add(item.observador.tipoContrato);
      }
    });

    activeTipoObservador.value = newActiveTO;
    activeTipoContrato.value = newActiveTC;
    data.value = res;
  } catch {
    toast.error('Ocurrió un error al cargar la planilla de francos');
    data.value = null;
  } finally {
    isLoading.value = false;
  }
};

const exportToExcel = async () => {
  if (!data.value || filteredItems.value.length === 0) return;

  isExporting.value = true;
  try {
    const params = {
      year: selectedYear.value,
      month: selectedMonth.value,
      keys: filteredItems.value.map(item => `${item.mareaId}_${item.observador.id}`),
    };

    const blob = await presentismoExportService.exportarFrancosAExcel(params);
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const filename = `FRANCOS_OBSERVADORES_${selectedYear.value}_${selectedMonth.value.toString().padStart(2, '0')}.xlsx`;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    toast.success('Planilla exportada correctamente');
  } catch {
    toast.error('No se pudo exportar la planilla de francos');
  } finally {
    isExporting.value = false;
  }
};

onMounted(() => {
  fetchData();
});
</script>
