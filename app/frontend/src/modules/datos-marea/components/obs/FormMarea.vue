<template>
  <div ref="raiz">
    <Ventana :titulo="titulo" :es-alta="false" :ocupado="ocupado" :solo-lectura="!esPropietario" ancho="max-w-3xl" @guardar="guardar" @cancelar="cancelar">
      <fieldset class="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        <legend class="eyebrow mb-2">Identificación</legend>
        <Campo :model-value="String(lote.marea?.nroMarea ?? '')" nombre="numeroInidep" etiqueta="Número INIDEP" deshabilitado ayuda="Se cambia en la marea de SIGMA" />
        <Campo :model-value="String(lote.marea?.anioMarea ?? '')" nombre="anioInidep" etiqueta="Año" deshabilitado />
        <Campo :model-value="lote.marea?.buque?.nombreBuque ?? ''" nombre="buqueId" etiqueta="Buque" deshabilitado />
        <Campo v-model="f.observador" class="sm:col-span-2" nombre="observador" etiqueta="Observador" :maximo="80" :error="errores.observador" ayuda="Va en el encabezado del Parte Diario" @editado="editado('observador')" />
        <CampoOpciones v-model="f.tipoBuque" nombre="tipoBuque" etiqueta="Tipo de buque" :error="errores.tipoBuque" :opciones="TIPOS_BUQUE.map((t) => ({ valor: t as string, texto: NOMBRE_TIPO_BUQUE[t] }))" @editado="editado('tipoBuque')" />
      </fieldset>

      <fieldset class="mt-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        <legend class="eyebrow mb-2">Arte de pesca</legend>
        <CampoOpciones v-model="f.tipoArte" nombre="tipoArte" etiqueta="Tipo de marea" :error="errores.tipoArte" :opciones="TIPOS_ARTE.map((t) => ({ valor: t as string, texto: NOMBRE_TIPO_ARTE[t] }))" :deshabilitado="conLances" :ayuda="conLances ? 'La marea ya tiene lances: el tipo no se puede cambiar' : undefined" @editado="cambiarTipo" />
        <div class="sm:col-span-2">
          <span class="field-label">Artes que usa</span>
          <div class="flex flex-col gap-1.5 pt-1">
            <label v-for="(a, i) in artesDe(f.tipoArte)" :key="a.id" class="flex items-center gap-2">
              <input v-model="f.artes" type="checkbox" class="size-4" :value="a.id" :data-campo="i === 0 ? 'artes' : undefined" @change="editado('artes')" />
              <span>{{ a.nombre }}</span>
            </label>
          </div>
          <span v-if="errores.artes" class="mt-1 block text-xs text-error" role="status">{{ errores.artes }}</span>
        </div>
      </fieldset>

      <fieldset class="mt-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        <legend class="eyebrow mb-2">Fechas</legend>
        <CampoFecha v-model="f.fechaInicio" nombre="fechaInicio" etiqueta="Inicio" :error="errores.fechaInicio" @editado="editado('fechaInicio')" />
        <CampoFecha v-model="f.fechaFin" nombre="fechaFin" etiqueta="Fin" :error="errores.fechaFin" @editado="editado('fechaFin')" />
      </fieldset>

      <div class="mt-5">
        <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Comentarios" tipo="area" :maximo="500" @editado="editado('comentarios')" />
      </div>
    </Ventana>
  </div>
</template>

<script setup lang="ts">
// Datos generales de la marea, como en OBS 2027. El número, el año y el buque son los de la marea de SIGMA.
import { computed, onMounted } from 'vue';
import { toast } from 'vue-sonner';
import { TIPOS_ARTE, TIPOS_BUQUE, validarMarea } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import CampoFecha from '../../obs-ui/CampoFecha.vue';
import CampoOpciones from '../../obs-ui/CampoOpciones.vue';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { irAlCampo } from '../../obs-ui/ir';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';
import { fmtFecha } from '../../types/correccion.types';

const props = defineProps<{ lote: any; catalogos: any; esPropietario: boolean; campoInicial?: string | null }>();
const emit = defineEmits<{ cerrar: []; actualizado: [] }>();

const NOMBRE_TIPO_ARTE = { arrastre: 'Arrastre', palangre: 'Palangre', poteras: 'Poteras' };
const NOMBRE_TIPO_BUQUE = { congelador: 'Congelador', fresquero: 'Fresquero' };

const conLances = !!props.lote.lances?.length;
const artesDe = (tipo: string): any[] => (props.catalogos.artes ?? []).filter((a: any) => a.tipoObs === tipo);

function inicial() {
  const m = props.lote.mareaDatos ?? {};
  return {
    observador: (m.observador ?? '') as string,
    tipoArte: (m.tipoArte ?? 'arrastre') as string,
    tipoBuque: (m.tipoBuque ?? '') as string,
    artes: (props.lote.artes ?? []).map((a: any) => a.arteId) as string[],
    fechaInicio: fmtFecha(m.fechaInicio),
    fechaFin: fmtFecha(m.fechaFin),
    comentarios: (m.comentarios ?? '') as string,
  };
}

const { f, errores, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => false,
  foco: () => 'observador',
  preparar: (f) => {
    const datos = {
      observador: f.observador.trim(),
      tipoArte: f.tipoArte,
      tipoBuque: f.tipoBuque,
      artes: [...f.artes],
      fechaInicio: f.fechaInicio || null,
      fechaFin: f.fechaFin || null,
      comentarios: f.comentarios.trim() || null,
    };
    const problemas: Invalido[] = validarMarea(
      {
        ...datos,
        fechaInicio: f.fechaInicio,
        anioInidep: Number(props.lote.marea?.anioMarea),
        numeroInidep: Number(props.lote.marea?.nroMarea),
        buqueId: props.lote.marea?.buqueId ?? props.lote.marea?.buque?.id ?? null,
      },
      {
        artes: (props.catalogos.artes ?? []).filter((a: any) => f.artes.includes(a.id)).map((a: any) => ({ id: a.id, tipo: a.tipoObs })),
        artesUsadas: (props.lote.lances ?? []).flatMap((l: any) => l.arteId ?? []),
        tieneLances: conLances,
        tipoArteGuardado: props.lote.mareaDatos?.tipoArte,
      },
    )
      .filter((h) => h.nivel === 'error')
      .map((h) => ({ campo: h.campo ?? 'observador', mensaje: h.mensaje }));
    return {
      problemas,
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_mareas_datos', { datos });
        toast.success('Datos de la marea actualizados.');
        emit('actualizado');
      },
    };
  },
  cerrar: () => emit('cerrar'),
});

const titulo = computed(() => {
  const m = props.lote.marea;
  return `Marea ${m?.nroMarea ?? '—'}/${m?.anioMarea ?? '—'}${m?.buque?.nombreBuque ? ` · ${m.buque.nombreBuque}` : ''}`;
});

/** BR-MAR-010: al cambiar el tipo, las artes pasan a las del tipo nuevo. */
function cambiarTipo() {
  const delTipo = artesDe(f.tipoArte).map((a) => a.id);
  f.artes = f.artes.filter((id) => delTipo.includes(id));
  if (!f.artes.length) f.artes = delTipo.slice(0, 1);
  editado('tipoArte');
  editado('artes');
}

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) irAlCampo(props.campoInicial);
});
</script>
