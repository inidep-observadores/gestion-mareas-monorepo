<template>
  <div class="space-y-6">
    <!-- Ficha del buque -->
    <section id="buque-ficha" class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
      <div class="px-6 py-4 border-b border-border bg-surface-muted flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-black uppercase tracking-tight text-text">Ficha Técnica del Buque</h3>
          <p class="text-xs text-text-muted">Datos relevados a bordo para el informe final.</p>
        </div>
        <Button v-if="esPropietario" size="xs" variant="primary" :onClick="() => abrirFicha()">{{ lote.fichaBuque ? 'Editar ficha' : 'Cargar ficha' }}</Button>
        <Button v-else-if="lote.fichaBuque" size="xs" variant="outline" :onClick="() => abrirFicha()">Ver ficha</Button>
      </div>
      <dl v-if="datosDeFicha.length" class="p-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-3 text-xs">
        <div v-for="d in datosDeFicha" :key="d.campo" class="min-w-0">
          <dt class="font-black uppercase tracking-widest text-text-muted text-[0.65rem]">{{ d.etiqueta }}</dt>
          <dd class="mt-0.5 font-semibold text-text break-words">{{ d.valor }}</dd>
        </div>
      </dl>
      <p v-else class="px-6 py-6 text-center text-xs text-text-muted">{{ lote.fichaBuque ? 'La ficha no tiene datos.' : 'La marea no tiene ficha del buque.' }}</p>
    </section>

    <!-- Instrumental -->
    <section id="buque-equipos" class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
      <div class="px-6 py-4 border-b border-border bg-surface-muted flex items-center justify-between gap-2">
        <h4 class="text-sm font-black uppercase tracking-tight text-text">Instrumental ({{ equipos.length }})</h4>
        <Button v-if="esPropietario" size="xs" variant="soft" :onClick="() => abrir('equipo')">+ Agregar equipo</Button>
      </div>
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-border text-xs">
          <thead class="bg-surface-muted/50 text-text-muted uppercase">
            <tr>
              <th class="px-4 py-2.5 text-left font-bold">Equipo</th>
              <th class="px-4 py-2.5 text-left font-bold">Marca y modelo</th>
              <th class="px-4 py-2.5 text-right font-bold">Cantidad</th>
              <th class="px-4 py-2.5 text-left font-bold">Observaciones</th>
              <th class="px-4 py-2.5 text-right font-bold">Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            <tr v-for="e in equipos" :key="e.id">
              <td class="px-4 py-2.5 font-semibold text-text">{{ nombreEquipo(e.tipo) }}</td>
              <td class="px-4 py-2.5 text-text">{{ [e.marca, e.modelo].filter(Boolean).join(' · ') || '—' }}</td>
              <td class="px-4 py-2.5 text-right font-mono text-text">{{ e.cantidad ?? '—' }}</td>
              <td class="px-4 py-2.5 text-text-muted">{{ e.observaciones || '—' }}</td>
              <td class="px-4 py-2.5 text-right whitespace-nowrap space-x-3">
                <button type="button" class="text-primary font-bold hover:underline" @click="abrir('equipo', e)">{{ esPropietario ? 'Editar' : 'Ver' }}</button>
                <button v-if="esPropietario" type="button" class="text-error font-bold hover:underline" @click="aEliminar = { tabla: 'imp_equipos_buque', id: e.id, etiqueta: `el equipo «${nombreEquipo(e.tipo)}»` }">Eliminar</button>
              </td>
            </tr>
            <tr v-if="equipos.length === 0">
              <td colspan="5" class="px-4 py-6 text-center text-text-muted">Sin equipos registrados.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Informe final de la marea -->
    <section id="buque-informe" v-form-nav class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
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
        <div v-for="t in TEXTOS_INFORME" :key="t.campo">
          <label :for="`informe-${t.campo}`" class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">{{ t.titulo }}</label>
          <textarea :id="`informe-${t.campo}`" v-model="formInforme[t.campo]" :disabled="!esPropietario" rows="4" class="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-text outline-none focus:border-primary transition-all" />
        </div>
      </div>
    </section>

    <!-- Pozos y Cajones -->
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <section id="buque-pozos" class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
        <div class="px-5 py-3.5 border-b border-border bg-surface-muted flex items-center justify-between gap-2">
          <h4 class="text-xs font-black uppercase tracking-widest text-text-muted">Pozos del Buque ({{ pozos.length }})</h4>
          <Button v-if="esPropietario && pozos.length < MAX_POZOS" size="xs" variant="soft" :onClick="() => abrir('pozo')">+ Agregar pozo</Button>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-border text-xs">
            <thead class="bg-surface-muted/50 text-text-muted uppercase">
              <tr>
                <th class="px-4 py-2.5 text-left font-bold">Geometría</th>
                <th class="px-4 py-2.5 text-right font-bold">Cubicaje (m³)</th>
                <th class="px-4 py-2.5 text-right font-bold">Ton.</th>
                <th class="px-4 py-2.5 text-right font-bold">Cajones</th>
                <th class="px-4 py-2.5 text-right font-bold">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="p in pozos" :key="p.id">
                <td class="px-4 py-2.5 font-semibold text-text">{{ p.geometria }}</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ decimal(p.cubicajeM3X100, 2) }}</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ decimal(p.toneladasX10, 1) }}</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ p.cajonesTotales ?? '—' }}</td>
                <td class="px-4 py-2.5 text-right whitespace-nowrap space-x-3">
                  <button type="button" class="text-primary font-bold hover:underline" @click="abrir('pozo', p)">{{ esPropietario ? 'Editar' : 'Ver' }}</button>
                  <button v-if="esPropietario" type="button" class="text-error font-bold hover:underline" @click="aEliminar = { tabla: 'imp_pozos_buque', id: p.id, etiqueta: `el pozo «${p.geometria}»` }">Eliminar</button>
                </td>
              </tr>
              <tr v-if="pozos.length === 0">
                <td colspan="5" class="px-4 py-6 text-center text-text-muted">Sin pozos registrados.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="buque-cajones" class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
        <div class="px-5 py-3.5 border-b border-border bg-surface-muted flex items-center justify-between gap-2">
          <h4 class="text-xs font-black uppercase tracking-widest text-text-muted">Cajones del Buque ({{ cajones.length }})</h4>
          <Button v-if="esPropietario && cajones.length < MAX_CAJONES" size="xs" variant="soft" :onClick="() => abrir('cajon')">+ Agregar cajón</Button>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-border text-xs">
            <thead class="bg-surface-muted/50 text-text-muted uppercase">
              <tr>
                <th class="px-4 py-2.5 text-left font-bold">Cajón</th>
                <th class="px-4 py-2.5 text-right font-bold">Cubicaje (m³)</th>
                <th class="px-4 py-2.5 text-right font-bold">Peso (kg)</th>
                <th class="px-4 py-2.5 text-right font-bold">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="c in cajones" :key="c.id">
                <td class="px-4 py-2.5 font-semibold text-text">{{ c.nombre }}</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ decimal(c.cubicajeM3X10000, 4) }}</td>
                <td class="px-4 py-2.5 text-right font-mono text-text">{{ decimal(c.pesoKgX10, 1) }}</td>
                <td class="px-4 py-2.5 text-right whitespace-nowrap space-x-3">
                  <button type="button" class="text-primary font-bold hover:underline" @click="abrir('cajon', c)">{{ esPropietario ? 'Editar' : 'Ver' }}</button>
                  <button v-if="esPropietario" type="button" class="text-error font-bold hover:underline" @click="aEliminar = { tabla: 'imp_cajones_buque', id: c.id, etiqueta: `el cajón «${c.nombre}»` }">Eliminar</button>
                </td>
              </tr>
              <tr v-if="cajones.length === 0">
                <td colspan="4" class="px-4 py-6 text-center text-text-muted">Sin cajones registrados.</td>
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
              <th class="px-4 py-3 text-left font-bold">Nota</th>
              <th class="px-4 py-3 text-right font-bold" v-if="esPropietario">Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border bg-surface">
            <tr v-for="n in notas" :key="n.id" class="hover:bg-surface-muted/40">
              <td class="px-4 py-3 whitespace-nowrap text-text">{{ fmtFechaUI(n.fecha) }}</td>
              <td class="px-4 py-3 text-text-muted">{{ n.texto }}</td>
              <td class="px-4 py-3 text-right" v-if="esPropietario">
                <button type="button" class="text-primary font-bold hover:underline mr-3" @click="editarNota(n)">Editar</button>
                <button type="button" @click="aEliminar = { tabla: 'imp_notas_bitacora', id: n.id, etiqueta: `la nota del ${fmtFechaUI(n.fecha)}` }" class="text-error font-bold hover:underline">Eliminar</button>
              </td>
            </tr>
            <tr v-if="notas.length === 0">
              <td colspan="3" class="px-4 py-6 text-center text-text-muted">Sin notas de bitácora.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Modal Nota (BaseModal SIGMA + DatePicker + v-form-nav) -->
    <BaseModal :show="modalNotaAbierto" :title="formNota.id ? 'Nota de bitácora' : 'Nueva nota de bitácora'" maxWidth="md" @close="modalNotaAbierto = false">
      <div v-form-nav class="space-y-4">
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Fecha</label>
          <DatePicker v-model="formNota.fecha" :show-time="false" />
        </div>
        <div>
          <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Nota</label>
          <textarea v-model="formNota.texto" rows="4" :maxlength="MAXIMO_NOTA" class="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-text outline-none focus:border-primary" />
          <p class="text-right font-mono text-xs text-text-muted">{{ formNota.texto.length }}/{{ MAXIMO_NOTA }}</p>
        </div>
        <div class="flex justify-end gap-2.5 pt-2 border-t border-border">
          <Button size="sm" variant="outline" :onClick="() => (modalNotaAbierto = false)">Cancelar</Button>
          <button type="button" data-allow-enter @click="guardarNota" class="px-4 py-2 rounded-lg bg-primary text-primary-fg text-sm font-bold shadow-theme-xs hover:opacity-90">
            Guardar nota
          </button>
        </div>
      </div>
    </BaseModal>

    <FormFichaBuque v-if="abierto?.tipo === 'ficha'" :lote="lote" :es-propietario="esPropietario" :campo-inicial="abierto.campo" @cerrar="abierto = null" @actualizado="emit('actualizado')" />
    <FormEquipo v-else-if="abierto?.tipo === 'equipo'" :lote="lote" :equipo="abierto.registro" :es-propietario="esPropietario" :campo-inicial="abierto.campo" @cerrar="abierto = null" @actualizado="emit('actualizado')" />
    <FormPozo v-else-if="abierto?.tipo === 'pozo'" :lote="lote" :pozo="abierto.registro" :es-propietario="esPropietario" :campo-inicial="abierto.campo" @cerrar="abierto = null" @actualizado="emit('actualizado')" />
    <FormCajon v-else-if="abierto?.tipo === 'cajon'" :lote="lote" :cajon="abierto.registro" :es-propietario="esPropietario" :campo-inicial="abierto.campo" @cerrar="abierto = null" @actualizado="emit('actualizado')" />

    <DialogoEliminar :lote-id="lote.id" :registro="aEliminar" @cerrar="aEliminar = null" @eliminado="emit('actualizado')" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import BaseModal from '@/components/common/BaseModal.vue';
import DatePicker from '@/components/common/DatePicker.vue';
import Button from '@/components/ui/Button.vue';
import datosMareaService from '../services/datos-marea.service';
import { MAX_CAJONES, MAX_POZOS, tipoDeEquipo } from '../domain';
import { DECIMALES, gruposDeFicha } from '../obs-ui/ficha';
import { fmtFecha, fmtFechaUI } from '../types/correccion.types';
import FormCajon from './obs/FormCajon.vue';
import FormEquipo from './obs/FormEquipo.vue';
import FormFichaBuque from './obs/FormFichaBuque.vue';
import FormPozo from './obs/FormPozo.vue';
import DialogoEliminar, { type RegistroAEliminar } from './DialogoEliminar.vue';

const props = defineProps<{
  lote: any;
  esPropietario: boolean;
  foco?: { tabla: string; registroId: string | null; campo: string | null } | null;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void; (e: 'foco-usado'): void }>();

const guardando = ref(false);
const modalNotaAbierto = ref(false);
const aEliminar = ref<RegistroAEliminar | null>(null);

type Formulario = 'ficha' | 'equipo' | 'pozo' | 'cajon';
const MAXIMO_NOTA = 1000;
const abierto = ref<{ tipo: Formulario; registro: any; campo: string | null } | null>(null);
const abrir = (tipo: Formulario, registro: any = null, campo: string | null = null) => (abierto.value = { tipo, registro, campo });
const abrirFicha = (campo: string | null = null) => abrir('ficha', null, campo);

const TEXTOS_INFORME = [
  { campo: 'descripcionArtes', titulo: 'Descripción de las artes' },
  { campo: 'operatoria', titulo: 'Operatoria' },
  { campo: 'tratamientoCaptura', titulo: 'Tratamiento de la captura' },
  { campo: 'origenDatos', titulo: 'Origen de los datos' },
  { campo: 'metodologiaEstimacion', titulo: 'Metodología de estimación' },
  { campo: 'metodologiaMuestreo', titulo: 'Metodología de muestreo' },
  { campo: 'planta', titulo: 'Planta de proceso' },
  { campo: 'comentariosFinales', titulo: 'Comentarios finales' },
] as const;
const formInforme = reactive<Record<string, string>>({});

const formNota = reactive({
  id: null as string | null,
  fecha: new Date().toISOString().slice(0, 10) as string | null,
  texto: '',
});

const pozos = computed(() => props.lote.pozosBuque ?? []);
const cajones = computed(() => props.lote.cajonesBuque ?? []);
const notas = computed(() => props.lote.notasBitacora ?? []);
const equipos = computed(() => props.lote.equiposBuque ?? []);
const nombreEquipo = (codigo: string) => tipoDeEquipo(codigo)?.nombre ?? codigo;
const decimal = (v: number | null | undefined, n: number) =>
  v === null || v === undefined ? '—' : (v / 10 ** n).toLocaleString('es-AR', { maximumFractionDigits: n });
const datosDeFicha = computed(() => {
  const f = props.lote.fichaBuque;
  if (!f) return [];
  return gruposDeFicha(props.lote.mareaDatos?.tipoBuque === 'fresquero')
    .flatMap((g) => g.datos)
    .filter((d) => f[d.campo] !== null && f[d.campo] !== undefined && f[d.campo] !== '')
    .map((d) => ({
      campo: d.campo,
      etiqueta: d.etiqueta,
      valor: d.tipo === 'texto' ? f[d.campo] : `${decimal(f[d.campo], DECIMALES[d.tipo])}${d.sufijo ? ` ${d.sufijo}` : ''}`,
    }));
});

watch(
  () => props.lote.informeMarea,
  (inf) => {
    for (const { campo } of TEXTOS_INFORME) formInforme[campo] = inf?.[campo] ?? '';
  },
  { immediate: true },
);

async function guardarInforme() {
  guardando.value = true;
  try {
    await datosMareaService.guardar(props.lote.id, 'imp_informes_marea', { datos: { ...formInforme } });
    toast.success('Informe guardado.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar el informe.');
  } finally {
    guardando.value = false;
  }
}

function abrirNuevaNota() {
  Object.assign(formNota, { id: null, fecha: new Date().toISOString().slice(0, 10), texto: '' });
  modalNotaAbierto.value = true;
}

function editarNota(n: any) {
  Object.assign(formNota, { id: n.id, fecha: n.fecha ? String(n.fecha).slice(0, 10) : null, texto: n.texto });
  modalNotaAbierto.value = true;
}

async function guardarNota() {
  if (!formNota.texto.trim()) {
    toast.error('Escriba la nota.');
    return;
  }
  // Hay una sola nota por día
  if (notas.value.some((n: any) => n.id !== formNota.id && String(n.fecha).slice(0, 10) === formNota.fecha)) {
    toast.error('Ese día ya tiene una nota: edítela.');
    return;
  }
  try {
    await datosMareaService.guardar(props.lote.id, 'imp_notas_bitacora', {
      id: formNota.id,
      datos: { fecha: fmtFecha(formNota.fecha), texto: formNota.texto },
    });
    modalNotaAbierto.value = false;
    toast.success(formNota.id ? 'Nota actualizada.' : 'Nota agregada.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar la nota.');
  }
}

/** Desde un hallazgo de la validación: muestra la sección y, si se puede corregir, abre su formulario. */
async function irA({ tabla, registroId, campo }: NonNullable<typeof props.foco>) {
  emit('foco-usado');
  const SECCIONES: Record<string, string> = {
    imp_fichas_buque: 'ficha', imp_equipos_buque: 'equipos', imp_pozos_buque: 'pozos',
    imp_cajones_buque: 'cajones', imp_informes_marea: 'informe',
  };
  // El peso del cajón y el factor de captura son datos de la marea que se informan en esta pestaña
  const seccion = tabla === 'imp_mareas_datos' ? (campo === 'pesoCajonG' ? 'cajones' : 'pozos') : SECCIONES[tabla];
  await nextTick();
  document.getElementById(`buque-${seccion}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  if (!props.esPropietario) return;
  const registro = (lista: any[]) => lista.find((x) => x.id === registroId);
  if (tabla === 'imp_fichas_buque') abrirFicha(campo);
  else if (tabla === 'imp_equipos_buque' && registro(equipos.value)) abrir('equipo', registro(equipos.value), campo);
  else if (tabla === 'imp_pozos_buque' && registro(pozos.value)) abrir('pozo', registro(pozos.value), campo);
  else if (tabla === 'imp_cajones_buque' && registro(cajones.value)) abrir('cajon', registro(cajones.value), campo);
  else if (campo === 'pesoCajonG') {
    const sinPeso = cajones.value.find((c: any) => !c.pesoKgX10);
    if (sinPeso) abrir('cajon', sinPeso, 'pesoKgX10');
    else if (cajones.value.length < MAX_CAJONES) abrir('cajon');
  }
}

watch(() => props.foco, (foco) => foco && irA(foco));
onMounted(() => props.foco && irA(props.foco));
</script>
