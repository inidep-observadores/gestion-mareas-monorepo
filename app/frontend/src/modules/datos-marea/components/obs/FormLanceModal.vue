<template>
  <VentanaOBS
    :show="show"
    :titulo="lance ? `Lance ${form.nroLance || lance.nroLance}` : 'Nuevo lance'"
    :es-alta="!lance"
    :ocupado="guardando"
    :readonly="!esPropietario"
    ancho="max-w-7xl"
    @guardar="intentarGuardar"
    @cancelar="emit('cerrar')"
  >
    <div class="grid grid-cols-1 lg:grid-cols-[1fr_18rem] gap-5">
      <!-- Columna principal -->
      <div class="min-w-0 space-y-4">
        <!-- MODO ARRASTRE -->
        <template v-if="!palangre">
          <fieldset class="space-y-3">
            <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
              Lance
            </legend>
            <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Fecha</label>
                <DatePicker v-model="form.fecha" :disabled="!esPropietario" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Fecha fin</label>
                <DatePicker v-model="form.fechaFin" :disabled="!esPropietario" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Nº lance</label>
                <input
                  v-model.number="form.nroLance"
                  :disabled="!esPropietario"
                  type="number"
                  class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Hora ini</label>
                <TimePicker v-model="form.horaIniStr" :disabled="!esPropietario" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Hora fin</label>
                <TimePicker v-model="form.horaFinStr" :disabled="!esPropietario" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Tiempo</label>
                <SelectInput
                  :model-value="form.estadoTiempoCodigo ?? ''"
                  @update:model-value="(v) => (form.estadoTiempoCodigo = v === '' || v == null ? null : Number(v))"
                  :options="opcionesTiempo"
                  :disabled="!esPropietario"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Mar (Beaufort)</label>
                <SelectInput
                  :model-value="form.estadoMarCodigo ?? ''"
                  @update:model-value="(v) => (form.estadoMarCodigo = v === '' || v == null ? null : Number(v))"
                  :options="opcionesMar"
                  :disabled="!esPropietario"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <CampoCoordenada v-model="form.latIniTxt" nombre="latIni" etiqueta="Latitud inicial" hemisferio="S" :deshabilitado="!esPropietario" />
              <CampoCoordenada v-model="form.lonIniTxt" nombre="lonIni" etiqueta="Longitud inicial" hemisferio="O" :deshabilitado="!esPropietario" />
              <CampoCoordenada v-model="form.latFinTxt" nombre="latFin" etiqueta="Latitud final" hemisferio="S" :deshabilitado="!esPropietario" />
              <CampoCoordenada v-model="form.lonFinTxt" nombre="lonFin" etiqueta="Longitud final" hemisferio="O" :deshabilitado="!esPropietario" />
            </div>
          </fieldset>

          <fieldset class="space-y-3">
            <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
              Profundidad, viento, temperatura y presión
            </legend>
            <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-start">
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Prof. ini (m)</label>
                <input v-model.number="form.profIni" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Prof. fin (m)</label>
                <input v-model.number="form.profFin" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Dir. viento (°)</label>
                <input v-model.number="form.vientoDireccion" :disabled="!esPropietario" type="number" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Viento (kn)</label>
                <input v-model.number="form.vientoVelocidadKn" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">T. aire (°C)</label>
                <input v-model.number="form.temperaturaAire" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">T. sup. (°C)</label>
                <input v-model.number="form.temperaturaSuperficie" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">T. fondo (°C)</label>
                <input v-model.number="form.temperaturaFondo" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Presión (hPa)</label>
                <input v-model.number="form.presionHpa" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
            </div>

            <div class="flex flex-wrap items-end gap-3">
              <div class="w-48">
                <label class="block text-[11px] font-bold text-text-muted mb-1">Total pozo / bolsa (kg)</label>
                <input v-model.number="form.capturaTotalKg" :disabled="!esPropietario" type="number" step="0.01" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono font-bold text-right text-text outline-none focus:border-primary" />
              </div>
              <button
                v-if="sumaDelDetalleTxt && esPropietario"
                type="button"
                @click="usarSumaDelDetalle"
                class="px-3 py-2 rounded-lg border border-border bg-surface-muted hover:bg-surface text-xs font-bold text-text transition-colors"
                title="Pone como total del lance la suma de las capturas por especie (BR-CAP-006)"
              >
                ↖ Usar la suma del detalle ({{ sumaDelDetalleTxt }} kg)
              </button>
            </div>
          </fieldset>

          <fieldset class="space-y-3">
            <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
              Arrastre
            </legend>
            <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 items-end">
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Velocidad (kn)</label>
                <input v-model.number="formArrastre.velocidadKn" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Rumbo (°)</label>
                <input v-model.number="form.rumboGrados" :disabled="!esPropietario" type="number" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div class="col-span-2">
                <label class="block text-[11px] font-bold text-text-muted mb-1">Red</label>
                <SelectInput
                  :model-value="formArrastre.redId ?? ''"
                  @update:model-value="alCambiarRed"
                  :options="opcionesRedes"
                  :disabled="!esPropietario"
                />
              </div>
              <div v-if="arteDelLance === ARTE_TANGONES">
                <label class="block text-[11px] font-bold text-text-muted mb-1">Nº de redes</label>
                <SelectInput
                  :model-value="formArrastre.numeroRedes ?? ''"
                  @update:model-value="(v) => (formArrastre.numeroRedes = v === '' || v == null ? null : Number(v))"
                  :options="opcionesNumRedes"
                  :disabled="!esPropietario"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Cable (m)</label>
                <input v-model.number="formArrastre.cableFiladoM" :disabled="!esPropietario" type="number" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Abert. vert. (m)</label>
                <input v-model.number="formArrastre.aberturaVerticalM" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Entre alas (m)</label>
                <input v-model.number="formArrastre.distanciaAlasM" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Entre portones (m)</label>
                <input v-model.number="formArrastre.distanciaPortonesM" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Prof. arte (m)</label>
                <input v-model.number="formArrastre.profundidadArteM" :disabled="!esPropietario" type="number" step="0.1" class="w-full px-2.5 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <label class="inline-flex items-center gap-2 text-xs font-semibold text-text pb-2 cursor-pointer">
                <input v-model="formArrastre.espantapajaros" :disabled="!esPropietario" type="checkbox" class="w-4 h-4 rounded border-border text-primary focus:ring-primary" />
                <span>Espantapájaros</span>
              </label>
            </div>
            <p class="text-xs text-text-muted" v-if="fichaRedTxt">{{ fichaRedTxt }}</p>
          </fieldset>
        </template>

        <!-- MODO PALANGRE -->
        <template v-else>
          <fieldset class="space-y-3">
            <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted border-b border-border/60 pb-1 w-full">
              Filado y virado (Palangre)
            </legend>
            <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Nº lance</label>
                <input v-model.number="form.nroLance" :disabled="!esPropietario" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Fecha filado</label>
                <DatePicker v-model="form.fecha" :disabled="!esPropietario" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Hora ini filado</label>
                <TimePicker v-model="form.horaIniStr" :disabled="!esPropietario" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Fecha virado</label>
                <DatePicker v-model="formPalangre.fechaVirado" :disabled="!esPropietario" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Hora ini virado</label>
                <TimePicker v-model="formPalangre.horaIniViradoStr" :disabled="!esPropietario" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Hora fin virado</label>
                <TimePicker v-model="form.horaFinStr" :disabled="!esPropietario" />
              </div>
              <CampoCoordenada v-model="form.latIniTxt" nombre="latIniPal" etiqueta="Latitud inicial" hemisferio="S" :deshabilitado="!esPropietario" />
              <CampoCoordenada v-model="form.lonIniTxt" nombre="lonIniPal" etiqueta="Longitud inicial" hemisferio="O" :deshabilitado="!esPropietario" />
              <CampoCoordenada v-model="form.latFinTxt" nombre="latFinPal" etiqueta="Latitud final" hemisferio="S" :deshabilitado="!esPropietario" />
              <CampoCoordenada v-model="form.lonFinTxt" nombre="lonFinPal" etiqueta="Longitud final" hemisferio="O" :deshabilitado="!esPropietario" />
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Tramos</label>
                <input v-model.number="formPalangre.cantidadTramos" :disabled="!esPropietario" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-text-muted mb-1">Anzuelos totales</label>
                <input v-model.number="formPalangre.anzuelosTotales" :disabled="!esPropietario" type="number" class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary" />
              </div>
            </div>
          </fieldset>
        </template>

        <!-- Bloque Captura por especie -->
        <fieldset class="space-y-2">
          <div class="flex items-center justify-between border-b border-border/60 pb-1">
            <legend class="text-[10px] font-black uppercase tracking-widest text-text-muted">Captura</legend>
            <label
              class="inline-flex items-center gap-2 text-xs font-semibold text-text cursor-pointer"
              title="Desmarcar si los datos salen de los registros del buque (BR-LAN-017)"
            >
              <input v-model="form.presenciado" :disabled="!esPropietario" type="checkbox" class="w-4 h-4 rounded border-border text-primary focus:ring-primary" />
              <span>Presenciado</span>
            </label>
          </div>

          <GrillaCaptura
            ref="grillaCapturaRef"
            :lote-id="lote.id"
            :lance-id="lanceIdTemporal"
            :capturas="capturasActuales"
            :captura-total-g="capturaTotalG"
            :especies="catalogos.especies"
            :frecuentes="frecuentes"
            :palangre="palangre"
            :es-propietario="esPropietario"
            @actualizado="emit('actualizado')"
          />
        </fieldset>

        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Comentarios</label>
          <input
            v-model="form.comentarios"
            :disabled="!esPropietario"
            type="text"
            class="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary"
          />
        </div>
      </div>

      <!-- Panel lateral sticky: Cálculos, minimapa y validación en vivo -->
      <aside class="bg-surface-muted/50 border border-border rounded-xl p-4 flex flex-col gap-3 self-start lg:sticky lg:top-0 max-h-[75vh]">
        <p class="text-[10px] font-black uppercase tracking-widest text-text-muted">Cálculos</p>
        <dl class="space-y-1.5 text-xs">
          <div class="flex justify-between gap-2">
            <dt class="text-text-muted">Duración</dt>
            <dd class="font-mono font-bold text-text">{{ calculosLateral.duracion }}</dd>
          </div>
          <div v-if="!palangre" class="flex justify-between gap-2">
            <dt class="text-text-muted">Dist. (vel × t)</dt>
            <dd class="font-mono font-bold text-text">{{ calculosLateral.distVel }}</dd>
          </div>
          <div class="flex justify-between gap-2">
            <dt class="text-text-muted">Dist. posiciones</dt>
            <dd class="font-mono font-bold text-text">{{ calculosLateral.distPos }}</dd>
          </div>
          <div v-if="!palangre" class="flex justify-between gap-2">
            <dt class="text-text-muted">Vel. implícita</dt>
            <dd class="font-mono font-bold text-text">{{ calculosLateral.velPos }}</dd>
          </div>
          <div class="flex justify-between gap-2">
            <dt class="text-text-muted">Rumbo pos.</dt>
            <dd class="font-mono font-bold text-text">{{ calculosLateral.rumbo }}</dd>
          </div>
        </dl>

        <div class="h-44 w-full shrink-0">
          <MapaLances :lances="[lanceParaMinimapa]" :elegido="lanceParaMinimapa.id" mini />
        </div>

        <div class="border-t border-border pt-3 min-h-0 flex-1 overflow-y-auto space-y-1.5">
          <p class="text-[10px] font-black uppercase tracking-widest text-text-muted">
            Validación ({{ hallazgos.length }})
          </p>
          <p v-if="!hallazgos.length" class="text-xs text-success font-medium">
            Sin errores ni advertencias.
          </p>
          <div
            v-for="(h, idx) in hallazgos"
            :key="idx"
            :class="[
              'text-[11px] rounded-lg px-2.5 py-1.5 border leading-snug',
              h.nivel === 'error'
                ? 'bg-error/10 border-error/30 text-error font-semibold'
                : 'bg-warning/10 border-warning/30 text-warning',
            ]"
          >
            {{ h.mensaje }}
          </div>
        </div>
      </aside>
    </div>

    <ConfirmationDialog
      :show="confirmAdvertenciasAbierto"
      title="Datos incoherentes"
      :message="mensajeAdvertencias"
      confirmText="Guardar igual"
      cancelText="Revisar"
      @close="confirmAdvertenciasAbierto = false"
      @confirm="confirmarGuardarConAdvertencias"
    />
  </VentanaOBS>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import DatePicker from '@/components/common/DatePicker.vue';
import SelectInput from '@/components/common/SelectInput.vue';
import TimePicker from '@/components/common/TimePicker.vue';
import { ARTE_TANGONES } from '../../domain/artes';
import { validarArrastre } from '../../domain/arrastre';
import { calcularCapturas, type DatoCaptura } from '../../domain/captura';
import { duracionMinutos, proponerFechaFin, validarLance, type DatosLance } from '../../domain/lance';
import { validarFechaEnEtapa } from '../../domain/marea';
import { distanciaMillas, rumbo } from '../../domain/posicion';
import { validarNumeroRedes, validarRedDelLance } from '../../domain/red';
import { diezMilesimasATexto, textoADiezMilesimas } from '../../lib/coordenada';
import datosMareaService from '../../services/datos-marea.service';
import { fmtFecha, fmtHora, parseHora } from '../../types/correccion.types';
import CampoCoordenada from '../campos/CampoCoordenada.vue';
import GrillaCaptura from '../GrillaCaptura.vue';
import MapaLances from './MapaLances.vue';
import VentanaOBS from './VentanaOBS.vue';

const props = defineProps<{
  show: boolean;
  lote: any;
  catalogos: any;
  lance: any | null;
  palangre: boolean;
  esPropietario: boolean;
}>();

const emit = defineEmits<{
  (e: 'cerrar', guardado?: boolean): void;
  (e: 'actualizado'): void;
}>();

const guardando = ref(false);
const confirmAdvertenciasAbierto = ref(false);
const grillaCapturaRef = ref<InstanceType<typeof GrillaCaptura> | null>(null);

const opcionesTiempo = computed(() => [
  { value: '', label: '—' },
  ...(props.catalogos.estadosTiempo ?? []).map((t: any) => ({ value: t.codigo, label: t.descripcion })),
]);

const opcionesMar = computed(() => [
  { value: '', label: '—' },
  ...(props.catalogos.estadosMar ?? []).map((m: any) => ({ value: m.codigo, label: `${m.codigo} - ${m.descripcion}` })),
]);

const opcionesRedes = computed(() => [
  { value: '', label: '— Sin red —' },
  ...(props.lote.redes ?? []).map((r: any) => ({ value: r.id, label: r.nombre })),
]);

const opcionesNumRedes = [
  { value: '', label: '—' },
  { value: 1, label: '1 red' },
  { value: 2, label: '2 redes' },
];

const form = reactive({
  nroLance: 1,
  presenciado: true,
  fecha: '',
  horaIniStr: '',
  fechaFin: '',
  horaFinStr: '',
  latIniTxt: '',
  lonIniTxt: '',
  latFinTxt: '',
  lonFinTxt: '',
  profIni: null as number | null,
  profFin: null as number | null,
  rumboGrados: null as number | null,
  capturaTotalKg: null as number | null,
  estadoTiempoCodigo: null as number | null,
  estadoMarCodigo: null as number | null,
  vientoDireccion: null as number | null,
  vientoVelocidadKn: null as number | null,
  temperaturaAire: null as number | null,
  temperaturaSuperficie: null as number | null,
  temperaturaFondo: null as number | null,
  presionHpa: null as number | null,
  comentarios: '',
});

const formArrastre = reactive({
  redId: null as string | null,
  numeroRedes: null as number | null,
  velocidadKn: null as number | null,
  cableFiladoM: null as number | null,
  aberturaVerticalM: null as number | null,
  distanciaAlasM: null as number | null,
  distanciaPortonesM: null as number | null,
  profundidadArteM: null as number | null,
  espantapajaros: false,
});

const formPalangre = reactive({
  cantidadTramos: null as number | null,
  anzuelosTotales: null as number | null,
  fechaVirado: '',
  horaIniViradoStr: '',
});

const coordATexto = (g: number | null, mX100: number | null) =>
  g !== null && g !== undefined && mX100 !== null && mX100 !== undefined ? diezMilesimasATexto(g * 10000 + mX100) : '';

const textoACoord = (txt: string) => {
  const dm = textoADiezMilesimas(txt);
  if (dm === null) return { grados: null, minutosX100: null };
  return { grados: Math.floor(dm / 10000), minutosX100: dm % 10000 };
};

watch(
  () => [props.show, props.lance],
  () => {
    if (!props.show) return;
    const l = props.lance;
    const ultimo = (props.lote.lances ?? []).at(-1);
    const arr = (l ? props.lote.lancesArrastre?.find((a: any) => a.lanceId === l.id) : null) ??
      (ultimo ? props.lote.lancesArrastre?.find((a: any) => a.lanceId === ultimo.id) : null);
    const pal = l ? props.lote.lancesPalangre?.find((p: any) => p.lanceId === l.id) : null;

    form.nroLance = l ? l.nroLance : ((ultimo?.nroLance ?? 0) + 1);
    form.presenciado = l ? l.presenciado : true;
    form.fecha = fmtFecha(l?.fecha ?? ultimo?.fechaFin ?? ultimo?.fecha ?? '');
    form.horaIniStr = fmtHora(l?.horaIni);
    form.fechaFin = fmtFecha(l ? (l.fechaFin ?? '') : form.fecha);
    form.horaFinStr = fmtHora(l?.horaFin);
    form.latIniTxt = coordATexto(l?.gradosLatIni, l?.minutosLatIniX100);
    form.lonIniTxt = coordATexto(l?.gradosLonIni, l?.minutosLonIniX100);
    form.latFinTxt = coordATexto(l?.gradosLatFin, l?.minutosLatFinX100);
    form.lonFinTxt = coordATexto(l?.gradosLonFin, l?.minutosLonFinX100);
    form.profIni = l?.profundidadIniX10 != null ? l.profundidadIniX10 / 10 : null;
    form.profFin = l?.profundidadFinX10 != null ? l.profundidadFinX10 / 10 : null;
    form.rumboGrados = l?.rumboGrados ?? null;
    form.capturaTotalKg = l?.capturaTotalG != null ? l.capturaTotalG / 1000 : null;
    form.estadoTiempoCodigo = l?.estadoTiempoCodigo ?? null;
    form.estadoMarCodigo = l?.estadoMarCodigo ?? null;
    form.vientoDireccion = l?.vientoDireccion ?? null;
    form.vientoVelocidadKn = l?.vientoVelocidadX10 != null ? l.vientoVelocidadX10 / 10 : null;
    form.temperaturaAire = l?.temperaturaAireX10 != null ? l.temperaturaAireX10 / 10 : null;
    form.temperaturaSuperficie = l?.temperaturaSuperficieX10 != null ? l.temperaturaSuperficieX10 / 10 : null;
    form.temperaturaFondo = l?.temperaturaFondoX10 != null ? l.temperaturaFondoX10 / 10 : null;
    form.presionHpa = l?.presionX10 != null ? l.presionX10 / 10 : null;
    form.comentarios = l?.comentarios ?? '';

    const red = (props.lote.redes ?? []).find((r: any) => r.id === arr?.redId);
    formArrastre.redId = arr?.redId ?? null;
    formArrastre.numeroRedes = arr?.numeroRedes ?? null;
    formArrastre.velocidadKn = arr?.velocidadX10 != null ? arr.velocidadX10 / 10 : null;
    formArrastre.cableFiladoM = arr?.cableFiladoM ?? null;
    formArrastre.aberturaVerticalM = l
      ? (arr?.aberturaVerticalX10 != null ? arr.aberturaVerticalX10 / 10 : null)
      : (red?.aberturaVerticalX10 != null ? red.aberturaVerticalX10 / 10 : null);
    formArrastre.distanciaAlasM = l
      ? (arr?.distanciaAlasX10 != null ? arr.distanciaAlasX10 / 10 : null)
      : (red?.distanciaAlasX10 != null ? red.distanciaAlasX10 / 10 : null);
    formArrastre.distanciaPortonesM = l
      ? (arr?.distanciaPortonesX10 != null ? arr.distanciaPortonesX10 / 10 : null)
      : (red?.distanciaPortonesX10 != null ? red.distanciaPortonesX10 / 10 : null);
    formArrastre.profundidadArteM = arr?.profundidadArteX10 != null ? arr.profundidadArteX10 / 10 : null;
    formArrastre.espantapajaros = arr?.espantapajaros ?? false;

    formPalangre.cantidadTramos = pal?.cantidadTramos ?? null;
    formPalangre.anzuelosTotales = pal?.anzuelosTotales ?? null;
    formPalangre.fechaVirado = fmtFecha(pal?.fechaVirado ?? '');
    formPalangre.horaIniViradoStr = fmtHora(pal?.horaIniVirado);
  },
  { immediate: true },
);

// BR-LAN-004: si horaFin < horaIni, propone fechaFin del día siguiente automáticamente
watch(
  () => [form.fecha, form.horaIniStr, form.horaFinStr],
  () => {
    const fIso = fmtFecha(form.fecha);
    const hIni = parseHora(form.horaIniStr);
    const hFin = parseHora(form.horaFinStr);
    if (!props.lance && fIso && hIni != null && hFin != null) {
      form.fechaFin = proponerFechaFin(fIso, hIni, hFin);
    }
  },
);

function alCambiarRed(redId: any) {
  formArrastre.redId = redId || null;
  const red = (props.lote.redes ?? []).find((r: any) => r.id === formArrastre.redId);
  if (red) {
    formArrastre.aberturaVerticalM = red.aberturaVerticalX10 != null ? red.aberturaVerticalX10 / 10 : null;
    formArrastre.distanciaAlasM = red.distanciaAlasX10 != null ? red.distanciaAlasX10 / 10 : null;
    formArrastre.distanciaPortonesM = red.distanciaPortonesX10 != null ? red.distanciaPortonesX10 / 10 : null;
  }
}

const redSeleccionada = computed(() => (props.lote.redes ?? []).find((r: any) => r.id === formArrastre.redId) ?? null);
const arteDelLance = computed(() => redSeleccionada.value?.arteId ?? props.lote.artes?.[0]?.arteId ?? null);

const fichaRedTxt = computed(() => {
  const r = redSeleccionada.value;
  if (!r) return '';
  const partes: string[] = [];
  if (r.mallaCopoMm) partes.push(`Malla copo ${r.mallaCopoMm} mm`);
  if (r.tipo) partes.push(`Tipo ${r.tipo}`);
  return partes.join(' · ');
});

const lanceIdTemporal = computed(() => props.lance?.id ?? 'nuevo-lance');
const capturasActuales = computed(() =>
  props.lance ? (props.lote.capturas ?? []).filter((c: any) => c.lanceId === props.lance.id) : [],
);

const frecuentes = computed<string[]>(() => {
  const conteo = new Map<string, number>();
  for (const c of props.lote.capturas ?? []) {
    if (c.especieId) conteo.set(c.especieId, (conteo.get(c.especieId) ?? 0) + 1);
  }
  return Array.from(conteo.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id]) => id);
});

const capturaTotalG = computed(() =>
  form.capturaTotalKg !== null && !Number.isNaN(form.capturaTotalKg) ? Math.round(form.capturaTotalKg * 1000) : null,
);

const sumaDelDetalleTxt = computed(() => {
  const filas = capturasActuales.value;
  if (!filas.length) return null;
  const datos: DatoCaptura[] = filas.map((c: any) => ({
    especieId: c.especieId ?? '',
    tipoDatoCaptura: c.tipoDatoCaptura ?? 0,
    datoCapturaX100: c.datoCapturaX100 ?? 0,
    tipoDatoDescarte: c.tipoDatoDescarte ?? 0,
    datoDescarteX100: c.datoDescarteX100 ?? 0,
    piezas: c.piezas ?? null,
  }));
  const res = calcularCapturas(datos, capturaTotalG.value);
  const sumaG = res.capturaG ?? 0;
  if (sumaG <= 0) return null;
  if (capturaTotalG.value != null && Math.abs(sumaG - capturaTotalG.value) < 500) return null;
  return (sumaG / 1000).toFixed(2).replace('.', ',');
});

function usarSumaDelDetalle() {
  if (!sumaDelDetalleTxt.value) return;
  form.capturaTotalKg = Number(sumaDelDetalleTxt.value.replace(',', '.'));
}

const lanceParaMinimapa = computed(() => {
  const li = textoACoord(form.latIniTxt);
  const loi = textoACoord(form.lonIniTxt);
  const lf = textoACoord(form.latFinTxt);
  const lof = textoACoord(form.lonFinTxt);
  return {
    id: props.lance?.id ?? 'preview',
    nroLance: form.nroLance,
    fecha: fmtFecha(form.fecha),
    horaIni: parseHora(form.horaIniStr),
    fechaFin: fmtFecha(form.fechaFin) || null,
    horaFin: parseHora(form.horaFinStr),
    gradosLatIni: li.grados,
    minutosLatIniX100: li.minutosX100,
    gradosLonIni: loi.grados,
    minutosLonIniX100: loi.minutosX100,
    gradosLatFin: lf.grados,
    minutosLatFinX100: lf.minutosX100,
    gradosLonFin: lof.grados,
    minutosLonFinX100: lof.minutosX100,
  };
});

const datosLanceDominio = computed<DatosLance>(() => {
  const l = lanceParaMinimapa.value;
  return {
    nroLance: Number(form.nroLance) || 0,
    arteId: arteDelLance.value,
    fecha: fmtFecha(form.fecha) || '',
    horaIni: parseHora(form.horaIniStr),
    fechaFin: fmtFecha(form.fechaFin) || null,
    horaFin: parseHora(form.horaFinStr),
    gradosLatIni: l.gradosLatIni,
    minutosLatIniX100: l.minutosLatIniX100,
    gradosLonIni: l.gradosLonIni,
    minutosLonIniX100: l.minutosLonIniX100,
    gradosLatFin: l.gradosLatFin,
    minutosLatFinX100: l.minutosLatFinX100,
    gradosLonFin: l.gradosLonFin,
    minutosLonFinX100: l.minutosLonFinX100,
    profundidadIniX10: form.profIni != null ? Math.round(form.profIni * 10) : null,
    profundidadFinX10: form.profFin != null ? Math.round(form.profFin * 10) : null,
    rumboGrados: form.rumboGrados,
    capturaTotalG: capturaTotalG.value,
    presenciado: form.presenciado,
  };
});

const calculosLateral = computed(() => {
  const d = datosLanceDominio.value;
  const dur = duracionMinutos(d);
  const posIni =
    d.gradosLatIni != null && d.minutosLatIniX100 != null && d.gradosLonIni != null && d.minutosLonIniX100 != null
      ? { latitud: { grados: d.gradosLatIni, minutosX100: d.minutosLatIniX100 }, longitud: { grados: d.gradosLonIni, minutosX100: d.minutosLonIniX100 } }
      : null;
  const posFin =
    d.gradosLatFin != null && d.minutosLatFinX100 != null && d.gradosLonFin != null && d.minutosLonFinX100 != null
      ? { latitud: { grados: d.gradosLatFin, minutosX100: d.minutosLatFinX100 }, longitud: { grados: d.gradosLonFin, minutosX100: d.minutosLonFinX100 } }
      : null;
  const distPos = posIni && posFin ? distanciaMillas(posIni, posFin) : null;
  const rmb = posIni && posFin ? rumbo(posIni, posFin) : null;
  const distVel = dur != null && formArrastre.velocidadKn != null ? (formArrastre.velocidadKn * dur) / 60 : null;
  const velPos = distPos != null && dur != null && dur > 0 ? distPos / (dur / 60) : null;

  return {
    duracion: dur == null ? '—' : `${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')} h`,
    distVel: distVel == null ? '—' : `${distVel.toFixed(2).replace('.', ',')} mn`,
    distPos: distPos == null ? '—' : `${distPos.toFixed(2).replace('.', ',')} mn`,
    velPos: velPos == null ? '—' : `${velPos.toFixed(1).replace('.', ',')} kn`,
    rumbo: rmb == null ? '—' : `${rmb}°`,
  };
});

const hallazgos = computed(() => {
  const d = datosLanceDominio.value;
  const otrosNumeros = (props.lote.lances ?? [])
    .filter((x: any) => x.id !== props.lance?.id)
    .map((x: any) => Number(x.nroLance));
  const etapa = d.fecha
    ? (props.lote.etapas ?? []).find((e: any) =>
        !validarFechaEnEtapa(d.fecha, {
          fechaZarpada: fmtFecha(e.fechaZarpada) || '',
          fechaArribo: fmtFecha(e.fechaArribo) || null,
        } as any).length,
      )
    : undefined;
  const artesMarea = (props.lote.artes ?? []).map((a: any) => a.arteId);

  const lista = [
    ...(d.fecha && !etapa
      ? [{ nivel: 'error' as const, mensaje: 'La fecha no cae dentro de ninguna etapa de la marea.' }]
      : []),
    ...validarLance(d, { otrosNumeros, artesMarea, arriboEtapa: etapa ? fmtFecha(etapa.fechaArribo) : null }),
  ];

  if (!props.palangre) {
    lista.push(
      ...validarArrastre(d, {
        velocidadX10: formArrastre.velocidadKn != null ? Math.round(formArrastre.velocidadKn * 10) : null,
        cableFiladoM: formArrastre.cableFiladoM,
        profundidadArteX10: formArrastre.profundidadArteM != null ? Math.round(formArrastre.profundidadArteM * 10) : null,
      }),
      ...validarRedDelLance({ arteId: arteDelLance.value, redId: formArrastre.redId }, props.lote.redes ?? []),
      ...validarNumeroRedes(arteDelLance.value, formArrastre.numeroRedes),
    );
  }

  return lista.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'error' ? -1 : 1));
});

const mensajeAdvertencias = computed(() => {
  const advs = hallazgos.value.filter((h) => h.nivel === 'advertencia');
  return `${advs.map((a) => `• ${a.mensaje}`).join('\n')}\n\n¿Guardar igual? El lance quedará señalado.`;
});

function intentarGuardar() {
  const errores = hallazgos.value.filter((h) => h.nivel === 'error');
  if (errores.length > 0) {
    toast.error(errores[0].mensaje);
    return;
  }
  const advs = hallazgos.value.filter((h) => h.nivel === 'advertencia');
  if (advs.length > 0) {
    confirmAdvertenciasAbierto.value = true;
    return;
  }
  void ejecutarGuardado();
}

async function confirmarGuardarConAdvertencias() {
  confirmAdvertenciasAbierto.value = false;
  await ejecutarGuardado();
}

async function ejecutarGuardado() {
  guardando.value = true;
  const esc = (v: number | null) => (v !== null && !Number.isNaN(v) ? Math.round(v * 10) : null);
  const li = textoACoord(form.latIniTxt);
  const loi = textoACoord(form.lonIniTxt);
  const lf = textoACoord(form.latFinTxt);
  const lof = textoACoord(form.lonFinTxt);

  const payloadLance = {
    nroLance: Number(form.nroLance),
    arteId: arteDelLance.value,
    presenciado: form.presenciado,
    fecha: fmtFecha(form.fecha) || null,
    horaIni: parseHora(form.horaIniStr),
    fechaFin: fmtFecha(form.fechaFin) || null,
    horaFin: parseHora(form.horaFinStr),
    gradosLatIni: li.grados,
    minutosLatIniX100: li.minutosX100,
    gradosLonIni: loi.grados,
    minutosLonIniX100: loi.minutosX100,
    gradosLatFin: lf.grados,
    minutosLatFinX100: lf.minutosX100,
    gradosLonFin: lof.grados,
    minutosLonFinX100: lof.minutosX100,
    profundidadIniX10: esc(form.profIni),
    profundidadFinX10: esc(form.profFin),
    rumboGrados: form.rumboGrados,
    capturaTotalG: capturaTotalG.value,
    estadoTiempoCodigo: form.estadoTiempoCodigo,
    estadoMarCodigo: form.estadoMarCodigo,
    vientoDireccion: form.vientoDireccion,
    vientoVelocidadX10: esc(form.vientoVelocidadKn),
    temperaturaAireX10: esc(form.temperaturaAire),
    temperaturaSuperficieX10: esc(form.temperaturaSuperficie),
    temperaturaFondoX10: esc(form.temperaturaFondo),
    presionX10: esc(form.presionHpa),
    comentarios: form.comentarios || null,
  };

  const payloadArrastre = {
    redId: formArrastre.redId,
    numeroRedes: formArrastre.numeroRedes,
    velocidadX10: esc(formArrastre.velocidadKn),
    cableFiladoM: formArrastre.cableFiladoM,
    aberturaVerticalX10: esc(formArrastre.aberturaVerticalM),
    distanciaAlasX10: esc(formArrastre.distanciaAlasM),
    distanciaPortonesX10: esc(formArrastre.distanciaPortonesM),
    profundidadArteX10: esc(formArrastre.profundidadArteM),
    espantapajaros: formArrastre.espantapajaros,
  };

  const payloadPalangre = {
    cantidadTramos: formPalangre.cantidadTramos,
    anzuelosTotales: formPalangre.anzuelosTotales,
    fechaVirado: fmtFecha(formPalangre.fechaVirado) || null,
    horaIniVirado: parseHora(formPalangre.horaIniViradoStr),
  };

  try {
    if (props.lance) {
      await datosMareaService.actualizarRegistro(props.lote.id, 'imp_lances', props.lance.id, payloadLance);
      if (!props.palangre) {
        await datosMareaService.actualizarRegistro(props.lote.id, 'imp_lances_arrastre', props.lance.id, payloadArrastre);
      } else {
        await datosMareaService.actualizarRegistro(props.lote.id, 'imp_lances_palangre', props.lance.id, payloadPalangre);
      }
      await grillaCapturaRef.value?.guardarCambios();
      toast.success('Lance actualizado.');
    } else {
      const creado = await datosMareaService.crearRegistro(props.lote.id, 'imp_lances', {
        ...payloadLance,
        arrastre: !props.palangre ? payloadArrastre : undefined,
        palangre: props.palangre ? payloadPalangre : undefined,
      });
      if (creado?.id) {
        await grillaCapturaRef.value?.guardarCambios(creado.id);
      }
      toast.success('Lance creado.');
    }
    emit('actualizado');
    emit('cerrar', true);
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar el lance.');
  } finally {
    guardando.value = false;
  }
}
</script>
