<template>
  <AdminLayout>
    <div class="p-4 sm:p-6 space-y-6 font-brand">
      <!-- Barra superior de navegación y acciones estilo SIGMA -->
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-surface p-5 rounded-2xl border border-border shadow-theme-xs">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              @click="volverABandeja"
              class="text-xs font-bold text-primary hover:underline flex items-center gap-1"
            >
              ← Validación y Datos
            </button>
            <span class="text-border">/</span>
            <h1 class="text-lg sm:text-xl font-black text-text tracking-tight" v-if="detalle">
              Marea {{ detalle.lote.marea.anioMarea }}-{{ String(detalle.lote.marea.nroMarea).padStart(3, '0') }}
              · {{ detalle.lote.marea.buque?.nombreBuque }}
            </h1>
          </div>
          <div class="flex flex-wrap items-center gap-3 text-xs text-text-muted" v-if="detalle">
            <span>
              Estado Marea:
              <strong class="px-2 py-0.5 rounded-full bg-info/10 text-info border border-info/20 ml-1">
                {{ detalle.lote.marea.estadoActual?.nombre }}
              </strong>
            </span>
            <span>·</span>
            <span>Estado Lote: <strong class="text-text">{{ detalle.lote.estado }}</strong></span>
            <span>·</span>
            <span>Asignado a: <strong class="text-text">{{ detalle.lote.usuarioBloqueo?.fullName ?? 'Sin asignar' }}</strong></span>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2" v-if="detalle">
          <Button v-if="puedeTomar" size="sm" variant="primary" :onClick="tomarLote">
            Tomar lote para corregir
          </Button>

          <Button v-if="esPropietario && detalle.lote.estado === 'EN_CORRECCION'" size="sm" variant="outline" :onClick="liberarLote">
            Liberar lote
          </Button>

          <Button
            v-if="detalle.lote.estado !== 'CONSOLIDADO' && detalle.lote.estado !== 'REEMPLAZADO'"
            size="sm"
            variant="success"
            :disabled="detalle.validacion.resumen.totalErrores > 0 || detalle.validacion.resumen.advertenciasPendientes > 0 || !esPropietario || sinConciliar"
            :title="detalle.validacion.resumen.totalErrores + detalle.validacion.resumen.advertenciasPendientes > 0 ? 'Para consolidar corrija los errores y acepte las advertencias pendientes' : undefined"
            :onClick="intentarConsolidar"
          >
            Consolidar a definitivas
          </Button>

          <Button v-if="detalle.lote.estado === 'CONSOLIDADO'" size="sm" variant="warning" :onClick="() => (modalReabrir = true)">
            Reabrir corrección
          </Button>

          <Button v-if="puedeExportar" size="sm" variant="soft" :disabled="exportando" :onClick="exportarMarea">
            {{ exportando ? 'Exportando…' : 'Exportar a OBS 2027' }}
          </Button>

          <Button v-if="detalle.lote.estado === 'CONSOLIDADO'" size="sm" variant="primary" :onClick="descargarInformeWord">
            Informe Word (.docx)
          </Button>

          <Button v-if="detalle.lote.estado === 'CONSOLIDADO'" size="sm" variant="outline" :onClick="descargarReciboOtolitos">
            Recibo Otolitos (.pdf)
          </Button>
        </div>
      </div>

      <div v-if="cargando" class="py-16 flex flex-col items-center justify-center">
        <div class="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
        <p class="text-xs font-bold text-text-muted mt-4 uppercase tracking-widest">Cargando área de trabajo del lote...</p>
      </div>

      <template v-else-if="detalle">
        <!-- Resumen KPIs estilo SIGMA -->
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div class="p-4 rounded-xl bg-surface border border-border shadow-theme-xs">
            <span class="text-[10px] font-black uppercase tracking-widest text-text-muted">Lances</span>
            <p class="text-xl font-black text-text mt-1">{{ detalle.lote.lances.length }}</p>
          </div>
          <div class="p-4 rounded-xl bg-surface border border-border shadow-theme-xs">
            <span class="text-[10px] font-black uppercase tracking-widest text-text-muted">Muestras</span>
            <p class="text-xl font-black text-text mt-1">{{ detalle.lote.muestras.length }}</p>
          </div>
          <div class="p-4 rounded-xl bg-surface border border-border shadow-theme-xs">
            <span class="text-[10px] font-black uppercase tracking-widest text-text-muted">Errores pendientes</span>
            <p :class="detalle.validacion.resumen.totalErrores > 0 ? 'text-error' : 'text-success'" class="text-xl font-black mt-1">
              {{ detalle.validacion.resumen.totalErrores }}
            </p>
          </div>
          <div class="p-4 rounded-xl bg-surface border border-border shadow-theme-xs">
            <span class="text-[10px] font-black uppercase tracking-widest text-text-muted">Advertencias pend.</span>
            <p class="text-xl font-black text-warning mt-1">
              {{ detalle.validacion.resumen.advertenciasPendientes }} / {{ detalle.validacion.resumen.totalAdvertencias }}
            </p>
          </div>
          <div class="p-4 rounded-xl bg-surface border border-border shadow-theme-xs">
            <span class="text-[10px] font-black uppercase tracking-widest text-text-muted">Tipo arte / buque</span>
            <p class="text-sm font-bold text-text mt-1.5 capitalize">
              {{ detalle.lote.mareaDatos?.tipoArte }} · {{ detalle.lote.mareaDatos?.tipoBuque }}
            </p>
          </div>
        </div>

        <PanelConciliacion
          v-if="sinConciliar"
          :lote-id="loteId"
          :puede-conciliar="puedeConciliar"
          @conciliado="cargarTodo"
        />

        <!-- Pestañas estilo SIGMA -->
        <div class="flex flex-wrap gap-1 bg-surface-muted p-1 rounded-xl border border-border w-fit">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            @click="tabActiva = tab.id"
            :class="[
              'px-4 py-2 text-xs font-bold rounded-lg transition-all',
              tabActiva === tab.id
                ? 'bg-surface text-primary shadow-xs ring-1 ring-border'
                : 'text-text-muted hover:text-text',
            ]"
          >
            {{ tab.label }}
          </button>
        </div>

        <!-- Contenido de pestañas -->
        <div class="bg-surface rounded-2xl border border-border shadow-theme-xs p-5">
          <TabValidacion
            v-if="tabActiva === 'validacion'"
            :validacion="detalle.validacion"
            :es-propietario="puedeEditar"
            :recalculando="recalculando"
            :lote="detalle.lote"
            :catalogos="detalle.catalogos"
            @actualizado="cargarTodo"
            @recalcular="recalcular"
            @ir-a-registro="irARegistro"
            @aceptar-advertencia="abrirModalAceptarAdv"
            @aceptar-regla="abrirModalAceptarRegla"
          />

          <TabMareaEtapas
            v-else-if="tabActiva === 'marea'"
            :lote="detalle.lote"
            :catalogos="detalle.catalogos"
            :es-propietario="puedeEditar"
            :foco="focoMarea"
            @foco-usado="focoMarea = null"
            @actualizado="cargarTodo"
          />

          <TabLancesCapturas
            v-else-if="tabActiva === 'lances'"
            :lote="detalle.lote"
            :catalogos="detalle.catalogos"
            :es-propietario="puedeEditar"
            :lance-inicial-id="focoLanceId"
            :campo-inicial="focoCampo"
            :registro-inicial="focoRegistro"
            @actualizado="cargarTodo"
            @ver-muestras="irAMuestrasDeLance"
          />

          <TabMuestrasSubmuestras
            v-else-if="tabActiva === 'muestras'"
            :lote="detalle.lote"
            :catalogos="detalle.catalogos"
            :es-propietario="puedeEditar"
            :muestra-inicial-id="focoMuestraId"
            :lance-filtro-inicial="filtroLanceMuestras"
            :foco="focoDeMuestras"
            @foco-usado="focoDeMuestras = null"
            @actualizado="cargarTodo"
          />

          <ProduccionPotera
            v-else-if="tabActiva === 'produccion' && detalle.lote.mareaDatos?.tipoArte === 'poteras'"
            :lote="detalle.lote"
            :catalogos="detalle.catalogos"
            :es-propietario="puedeEditar"
            @actualizado="cargarTodo"
          />
          <TabProduccionControl
            v-else-if="tabActiva === 'produccion'"
            :lote="detalle.lote"
            :catalogos="detalle.catalogos"
            :es-propietario="puedeEditar"
            :fecha-filtro-inicial="focoFecha"
            :foco="focoProduccion"
            @foco-usado="focoProduccion = null"
            @actualizado="cargarTodo"
          />

          <TabBuqueInforme
            v-else-if="tabActiva === 'buque'"
            :lote="detalle.lote"
            :es-propietario="puedeEditar"
            :foco="focoBuque"
            @foco-usado="focoBuque = null"
            @actualizado="cargarTodo"
          />

          <TabAccionesHistorial
            v-else-if="tabActiva === 'acciones'"
            :lote="detalle.lote"
            :catalogos="detalle.catalogos"
            :es-propietario="puedeEditar"
            @actualizado="cargarTodo"
          />
        </div>
      </template>
    </div>

    <!-- Modal aceptar advertencia (BaseModal SIGMA) -->
    <BaseModal :show="modalAdvAbierto" :title="reglaPorAceptar ? `Aceptar las ${reglaPorAceptar.cantidad} advertencias de ${reglaPorAceptar.codigo}` : 'Aceptar Advertencia'" maxWidth="md" @close="modalAdvAbierto = false">
      <div v-form-nav class="space-y-4">
        <p class="text-sm text-text-muted leading-relaxed" v-if="advSeleccionada">{{ advSeleccionada.mensaje }}</p>
        <p class="text-sm text-text-muted leading-relaxed" v-else-if="reglaPorAceptar">
          Se aceptarán todas las pendientes de esta regla con la misma justificación, aunque los filtros no las muestren. Cada una queda registrada.
        </p>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Justificación técnica</label>
          <textarea
            v-model="comentarioAdv"
            rows="3"
            placeholder="Ingrese una justificación técnica obligatoria..."
            class="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
        <div class="flex justify-end gap-2.5 pt-2">
          <Button size="sm" variant="outline" :onClick="() => (modalAdvAbierto = false)">Cancelar</Button>
          <button
            type="button"
            data-allow-enter
            :disabled="!comentarioAdv.trim()"
            @click="confirmarAceptarAdv"
            class="px-4 py-2 rounded-lg bg-primary text-primary-fg text-sm font-bold shadow-theme-xs hover:opacity-90 disabled:opacity-50"
          >
            Guardar aceptación
          </button>
        </div>
      </div>
    </BaseModal>

    <!-- Modal reabrir lote (BaseModal SIGMA) -->
    <BaseModal :show="modalReabrir" title="Reabrir Corrección" maxWidth="md" @close="modalReabrir = false">
      <div v-form-nav class="space-y-4">
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Motivo de reapertura</label>
          <textarea
            v-model="motivoReapertura"
            rows="3"
            placeholder="Indique el motivo de la reapertura..."
            class="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
        <div class="flex justify-end gap-2.5 pt-2">
          <Button size="sm" variant="outline" :onClick="() => (modalReabrir = false)">Cancelar</Button>
          <button
            type="button"
            data-allow-enter
            :disabled="!motivoReapertura.trim()"
            @click="confirmarReabrir"
            class="px-4 py-2 rounded-lg bg-warning text-warning-fg text-sm font-bold shadow-theme-xs hover:opacity-90 disabled:opacity-50"
          >
            Reabrir lote
          </button>
        </div>
      </div>
    </BaseModal>

  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import AdminLayout from '@/components/layout/AdminLayout.vue';
import BaseModal from '@/components/common/BaseModal.vue';
import Button from '@/components/ui/Button.vue';
import { useAuthStore } from '@/modules/auth/stores/auth.store';
import { ValidRoles } from '@/modules/auth/interfaces/roles.enum';
import datosMareaService from '../services/datos-marea.service';
import PanelConciliacion from '../components/PanelConciliacion.vue';
import TabValidacion from '../components/TabValidacion.vue';
import TabMareaEtapas from '../components/TabMareaEtapas.vue';
import TabLancesCapturas from '../components/TabLancesCapturas.vue';
import TabMuestrasSubmuestras from '../components/TabMuestrasSubmuestras.vue';
import TabProduccionControl from '../components/TabProduccionControl.vue';
import ProduccionPotera from '../components/obs/ProduccionPotera.vue';
import TabBuqueInforme from '../components/TabBuqueInforme.vue';
import TabAccionesHistorial from '../components/TabAccionesHistorial.vue';
import type { HallazgoUbicado, TabCorreccionId } from '../types/correccion.types';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const cargando = ref(true);
const detalle = ref<any>(null);
const tabActiva = ref<TabCorreccionId>('validacion');

const focoLanceId = ref<string | null>(null);
const focoCampo = ref<string | null>(null);
const focoMarea = ref<{ tabla: string; registroId: string | null; campo: string | null } | null>(null);
const focoRegistro = ref<string | null>(null);
const focoMuestraId = ref<string | null>(null);
const focoFecha = ref<string | null>(null);
const focoBuque = ref<{ tabla: string; registroId: string | null; campo: string | null } | null>(null);
const focoProduccion = ref<{ tabla: string; registroId: string | null; campo: string | null } | null>(null);
const focoDeMuestras = ref<{ tabla: string; registroId: string | null; campo: string | null } | null>(null);

const modalAdvAbierto = ref(false);
const advSeleccionada = ref<HallazgoUbicado | null>(null);
const comentarioAdv = ref('');

const exportando = ref(false);
const modalReabrir = ref(false);
const motivoReapertura = ref('');

const reglaPorAceptar = ref<{ codigo: string; cantidad: number } | null>(null);
const filtroLanceMuestras = ref<string | null>(null);

function irAMuestrasDeLance(lanceId: string) {
  filtroLanceMuestras.value = lanceId;
  tabActiva.value = 'muestras';
}

const tabs: Array<{ id: TabCorreccionId; label: string }> = [
  { id: 'validacion', label: 'Validación' },
  { id: 'marea', label: 'Marea y Etapas' },
  { id: 'lances', label: 'Lances y Capturas' },
  { id: 'muestras', label: 'Muestras y Submuestras' },
  { id: 'produccion', label: 'Producción y Control' },
  { id: 'buque', label: 'Buque e Informe' },
  { id: 'acciones', label: 'Acciones e Historial' },
];

const loteId = computed(() => String(route.params.loteId));
const esPropietario = computed(() => detalle.value?.lote?.usuarioBloqueoId === authStore.user?.id);
const puedeTomar = computed(() => {
  const est = detalle.value?.lote?.estado;
  return est === 'RECIBIDO' || (est === 'EN_CORRECCION' && !detalle.value?.lote?.usuarioBloqueoId);
});
// Con catálogos sin equivalente la marea se ve, pero no se corrige. El historial no se concilia
const sinConciliar = computed(
  () =>
    detalle.value?.lote?._count?.referenciasPendientes > 0 &&
    !['REEMPLAZADO', 'DESESTIMADO'].includes(detalle.value.lote.estado),
);
const puedeConciliar = computed(
  () => ['RECIBIDO', 'EN_CORRECCION'].includes(detalle.value?.lote?.estado) && (!detalle.value.lote.usuarioBloqueoId || esPropietario.value),
);
const puedeEditar = computed(
  () => esPropietario.value && detalle.value?.lote?.estado === 'EN_CORRECCION' && !sinConciliar.value,
);

// Durante la corrección y ya consolidada: quien la tiene tomada, un coordinador o un administrador
const puedeExportar = computed(
  () =>
    (esPropietario.value || authStore.user?.roles.some((rol) => rol === ValidRoles.admin || rol === ValidRoles.coordinador)) &&
    !sinConciliar.value &&
    !['REEMPLAZADO', 'DESESTIMADO'].includes(detalle.value?.lote?.estado),
);

const cargarTodo = async () => {
  // Al refrescar no se muestra la espera: un formulario abierto (alta continua) debe seguir en pantalla
  cargando.value = !detalle.value;
  try {
    detalle.value = await datosMareaService.obtenerDetalleLote(loteId.value);
  } catch (error: any) {
    toast.error(error?.message || 'No fue posible cargar el lote.');
  } finally {
    cargando.value = false;
  }
};

// La validación se calcula al pedir el lote: recalcular es volver a pedirlo
const recalculando = ref(false);
const recalcular = async () => {
  recalculando.value = true;
  await cargarTodo();
  recalculando.value = false;
};

const inferirModuloPorTabla = (tabla?: string): TabCorreccionId => {
  if (!tabla) return 'marea';
  if (tabla.startsWith('imp_lances') || tabla === 'imp_capturas' || tabla === 'imp_jornadas_sin_pesca') return 'lances';
  if (tabla.startsWith('imp_muestras') || tabla === 'imp_submuestras') return 'muestras';
  if (tabla === 'imp_producciones' || tabla === 'imp_remanentes_produccion' || tabla === 'imp_mareas_productos' || tabla === 'imp_categorias_block') return 'produccion';
  if (
    tabla === 'imp_fichas_buque' ||
    tabla === 'imp_equipos_buque' ||
    tabla === 'imp_pozos_buque' ||
    tabla === 'imp_cajones_buque' ||
    tabla === 'imp_informes_marea' ||
    tabla === 'imp_notas_bitacora'
  ) {
    return 'buque';
  }
  return 'marea';
};

const irARegistro = (h: HallazgoUbicado) => {
  const moduloDestino: TabCorreccionId =
    h.modulo && h.modulo !== 'validacion' ? h.modulo : inferirModuloPorTabla(h.tabla);

  let lanceId = h.lanceId ?? null;
  if (!lanceId && (h.tabla?.startsWith('imp_lances') || h.tabla === 'imp_jornadas_sin_pesca') && h.registroId) {
    lanceId = h.registroId;
  }
  if (!lanceId && h.nroLance != null) {
    const encontrado = detalle.value?.lote?.lances?.find((l: any) => l.nroLance === h.nroLance);
    if (encontrado) lanceId = encontrado.id;
  }

  let muestraId = h.muestraId ?? null;
  if (!muestraId && (h.tabla === 'imp_muestras') && h.registroId) {
    muestraId = h.registroId;
  }

  let fecha = h.fecha ?? null;
  if (!fecha && h.tabla === 'imp_producciones' && h.registroId) {
    const prod = detalle.value?.lote?.producciones?.find((p: any) => p.id === h.registroId);
    if (prod?.fecha) fecha = String(prod.fecha).slice(0, 10);
  }
  if (!fecha) {
    const matchFecha = h.mensaje?.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (matchFecha) fecha = matchFecha[1];
  }

  focoCampo.value = h.campo ?? null;
  focoRegistro.value = h.registroId ?? null;
  focoLanceId.value = lanceId;
  focoMuestraId.value = muestraId;
  focoFecha.value = fecha;
  focoMarea.value = moduloDestino === 'marea' && h.tabla ? { tabla: h.tabla, registroId: h.registroId ?? null, campo: h.campo ?? null } : null;
  focoDeMuestras.value = moduloDestino === 'muestras' && h.tabla ? { tabla: h.tabla, registroId: h.registroId ?? muestraId, campo: h.campo ?? null } : null;
  focoBuque.value = moduloDestino === 'buque' && h.tabla ? { tabla: h.tabla, registroId: h.registroId ?? null, campo: h.campo ?? null } : null;
  focoProduccion.value = moduloDestino === 'produccion' && h.tabla ? { tabla: h.tabla, registroId: h.registroId ?? null, campo: h.campo ?? null } : null;
  tabActiva.value = moduloDestino;
};

const volverABandeja = () => {
  router.push({ name: 'ValidacionDatos' });
};

const tomarLote = async () => {
  try {
    await datosMareaService.tomarLote(loteId.value);
    toast.success('Lote asignado para corrección.');
    await cargarTodo();
  } catch (error: any) {
    toast.error(error?.message || 'No se pudo tomar el lote.');
  }
};

const liberarLote = async () => {
  try {
    await datosMareaService.liberarLote(loteId.value);
    toast.success('Lote liberado.');
    await cargarTodo();
  } catch (error: any) {
    toast.error(error?.message || 'No se pudo liberar el lote.');
  }
};

const abrirModalAceptarAdv = (adv: HallazgoUbicado) => {
  advSeleccionada.value = adv;
  reglaPorAceptar.value = null;
  comentarioAdv.value = '';
  modalAdvAbierto.value = true;
};

const abrirModalAceptarRegla = (codigo: string, cantidad: number) => {
  advSeleccionada.value = null;
  reglaPorAceptar.value = { codigo, cantidad };
  comentarioAdv.value = '';
  modalAdvAbierto.value = true;
};

const confirmarAceptarAdv = async () => {
  if (reglaPorAceptar.value) {
    try {
      const { aceptadas } = await datosMareaService.aceptarRegla(loteId.value, reglaPorAceptar.value.codigo, comentarioAdv.value.trim());
      modalAdvAbierto.value = false;
      toast.success(`${aceptadas} advertencias aceptadas.`);
      await cargarTodo();
    } catch (error: any) {
      toast.error(error?.message || 'Error al aceptar las advertencias.');
    }
    return;
  }
  if (!advSeleccionada.value) return;
  try {
    await datosMareaService.aceptarAdvertencia(loteId.value, {
      codigoRegla: advSeleccionada.value.codigo,
      tabla: advSeleccionada.value.tabla,
      registroId: advSeleccionada.value.registroId,
      campo: advSeleccionada.value.campo,
      mensaje: advSeleccionada.value.mensaje,
      comentario: comentarioAdv.value.trim(),
    });
    modalAdvAbierto.value = false;
    toast.success('Advertencia aceptada.');
    await cargarTodo();
  } catch (error: any) {
    toast.error(error?.message || 'Error al aceptar advertencia.');
  }
};

const intentarConsolidar = async () => {
  try {
    await datosMareaService.consolidarLote(loteId.value);
    toast.success('Marea consolidada a tablas definitivas.');
    await cargarTodo();
  } catch (error: any) {
    toast.error(error?.message || 'Error al consolidar el lote.');
  }
};

const confirmarReabrir = async () => {
  try {
    await datosMareaService.reabrirLote(loteId.value, motivoReapertura.value.trim());
    modalReabrir.value = false;
    toast.success('Lote reabierto para corrección.');
    await cargarTodo();
  } catch (error: any) {
    toast.error(error?.message || 'Error al reabrir el lote.');
  }
};

const exportarMarea = async () => {
  exportando.value = true;
  try {
    await datosMareaService.exportarMarea(loteId.value);
    toast.success('Marea exportada. El archivo puede importarse en OBS 2027.');
  } catch (error: any) {
    toast.error(error?.message || 'No se pudo exportar la marea.');
  } finally {
    exportando.value = false;
  }
};

const descargarInformeWord = async () => {
  if (!detalle.value) return;
  try {
    const m = detalle.value.lote.marea;
    await datosMareaService.descargarInformeWord(m.id, `Informe_Marea_${m.anioMarea}-${m.nroMarea}.docx`);
  } catch (error: any) {
    toast.error(error?.message || 'No se pudo generar el informe Word.');
  }
};

const descargarReciboOtolitos = async () => {
  if (!detalle.value) return;
  try {
    const m = detalle.value.lote.marea;
    await datosMareaService.descargarReciboOtolitos(m.id, `Recibo_Otolitos_${m.anioMarea}-${m.nroMarea}.pdf`);
  } catch (error: any) {
    toast.error(error?.message || 'No se pudo generar el recibo de otolitos.');
  }
};

onMounted(() => {
  cargarTodo();
});
</script>
