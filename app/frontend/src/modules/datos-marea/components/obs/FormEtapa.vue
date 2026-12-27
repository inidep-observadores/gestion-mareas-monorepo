<template>
  <div ref="raiz">
    <Ventana :titulo="`Etapa ${f.numero} · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'}`" :es-alta="!etapa" :ocupado="ocupado" :solo-lectura="!esPropietario" ancho="max-w-3xl" @guardar="guardar" @cancelar="cancelar">
      <fieldset class="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        <legend class="eyebrow mb-2">Viaje</legend>
        <Campo v-model="f.numero" nombre="numero" etiqueta="Número de etapa" tipo="numero" :maximo="3" :error="errores.numero" @editado="editado('numero')" />
        <CampoFecha v-model="f.fechaZarpada" nombre="fechaZarpada" etiqueta="Zarpada" :error="errores.fechaZarpada" @editado="editado('fechaZarpada')" />
        <CampoFecha v-model="f.fechaArribo" nombre="fechaArribo" etiqueta="Arribo" :error="errores.fechaArribo" @editado="editado('fechaArribo')" />
        <div class="grid min-w-0 grid-cols-1 gap-3 sm:col-span-3 sm:grid-cols-2">
          <CampoCatalogo v-model="f.puertoZarpadaId" nombre="puertoZarpadaId" etiqueta="Puerto de zarpada" :opciones="puertos" :error="errores.puertoZarpadaId" @editado="editado('puertoZarpadaId')" />
          <CampoCatalogo v-model="f.puertoArriboId" nombre="puertoArriboId" etiqueta="Puerto de arribo" :opciones="puertos" :error="errores.puertoArriboId" @editado="editado('puertoArriboId')" />
        </div>
        <div class="sm:col-span-3">
          <CampoCatalogo v-model="f.especieObjetivoId" nombre="especieObjetivoId" etiqueta="Especie objetivo" :opciones="especies" :error="errores.especieObjetivoId" @editado="editado('especieObjetivoId')" />
        </div>
      </fieldset>

      <fieldset class="mt-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        <legend class="eyebrow mb-2">Tripulación de mando</legend>
        <Campo v-model="f.capitan" nombre="capitan" etiqueta="Capitán" :maximo="60" @editado="editado('capitan')" />
        <Campo v-model="f.oficialPesca" nombre="oficialPesca" etiqueta="Oficial de pesca" :maximo="60" @editado="editado('oficialPesca')" />
        <Campo v-model="f.oficialCubierta" nombre="oficialCubierta" etiqueta="Oficial de cubierta" :maximo="60" @editado="editado('oficialCubierta')" />
      </fieldset>

      <fieldset class="mt-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        <legend class="eyebrow mb-2">Consumo y maniobra</legend>
        <Campo v-model="f.combustibleL" nombre="combustibleL" etiqueta="Combustible consumido" tipo="numero" sufijo="litros" :maximo="8" :error="errores.combustibleL" @editado="editado('combustibleL')" />
        <CampoOpciones v-if="fresquero" v-model="f.tipoManiobra" nombre="tipoManiobra" etiqueta="Tipo de maniobra" :opciones="opcionesManiobra" @editado="editado('tipoManiobra')" />
      </fieldset>

      <fieldset class="mt-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        <legend class="eyebrow mb-2">Marea del buque</legend>
        <Campo v-model="f.numeroMareaBuque" nombre="numeroMareaBuque" etiqueta="Número" tipo="numero" :maximo="5" :error="errores.numeroMareaBuque" @editado="editado('numeroMareaBuque')" />
        <Campo v-model="f.anioMareaBuque" nombre="anioMareaBuque" etiqueta="Año" tipo="numero" :maximo="4" :error="errores.anioMareaBuque" @editado="editado('anioMareaBuque')" />
      </fieldset>

      <div class="mt-5">
        <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Comentarios" tipo="area" :maximo="500" @editado="editado('comentarios')" />
      </div>
    </Ventana>
  </div>
</template>

<script setup lang="ts">
// Etapa de la marea, con la misma disposición y validaciones que en OBS 2027.
import { computed, onMounted } from 'vue';
import { toast } from 'vue-sonner';
import { NOMBRE_MANIOBRA, TIPOS_MANIOBRA, validarEtapas } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import CampoCatalogo from '../../obs-ui/CampoCatalogo.vue';
import CampoFecha from '../../obs-ui/CampoFecha.vue';
import CampoOpciones from '../../obs-ui/CampoOpciones.vue';
import { opcionesEspecies } from '../../obs-ui/especies';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { irAlCampo } from '../../obs-ui/ir';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';
import { fmtFecha } from '../../types/correccion.types';

const props = defineProps<{ lote: any; catalogos: any; etapa: any | null; esPropietario: boolean; campoInicial?: string | null }>();
const emit = defineEmits<{ cerrar: []; actualizado: [] }>();

const fresquero = props.lote.mareaDatos?.tipoBuque === 'fresquero';
const etapas: any[] = (props.lote.etapas ?? []).map((e: any) => ({ ...e, fechaZarpada: fmtFecha(e.fechaZarpada), fechaArribo: fmtFecha(e.fechaArribo) || null }));
const actual = props.etapa ? etapas.find((e) => e.id === props.etapa.id) : null;

function inicial() {
  // Una etapa nueva sigue a la última: zarpa donde arribó la anterior, con la misma tripulación de mando
  const previa = [...etapas].sort((a, b) => a.numero - b.numero).at(-1);
  const base = actual ?? {
    numero: Math.max(0, ...etapas.map((x) => x.numero)) + 1,
    fechaZarpada: previa ? (previa.fechaArribo ?? '') : fmtFecha(props.lote.mareaDatos?.fechaInicio),
    puertoZarpadaId: previa?.puertoArriboId,
    especieObjetivoId: previa?.especieObjetivoId,
    capitan: previa?.capitan,
    oficialPesca: previa?.oficialPesca,
    oficialCubierta: previa?.oficialCubierta,
    tipoManiobra: previa?.tipoManiobra,
    anioMareaBuque: previa?.anioMareaBuque,
  };
  const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  return {
    numero: texto(base.numero),
    fechaZarpada: texto(base.fechaZarpada),
    fechaArribo: texto(base.fechaArribo),
    puertoZarpadaId: (base.puertoZarpadaId ?? null) as string | null,
    puertoArriboId: (base.puertoArriboId ?? null) as string | null,
    especieObjetivoId: (base.especieObjetivoId ?? null) as string | null,
    capitan: texto(base.capitan),
    oficialPesca: texto(base.oficialPesca),
    oficialCubierta: texto(base.oficialCubierta),
    combustibleL: texto(base.combustibleL),
    tipoManiobra: (base.tipoManiobra ?? null) as string | null,
    anioMareaBuque: texto(base.anioMareaBuque),
    numeroMareaBuque: texto(base.numeroMareaBuque),
    comentarios: texto(base.comentarios),
  };
}

const puertos = computed(() => (props.catalogos.puertos ?? []).map((p: any) => ({ id: p.id, texto: p.nombre })));
const especies = computed(() => opcionesEspecies(props.catalogos.especies ?? []));
const opcionesManiobra = [{ valor: null as string | null, texto: '—' }, ...TIPOS_MANIOBRA.map((t) => ({ valor: t as string | null, texto: NOMBRE_MANIOBRA[t] }))];

const CATALOGOS = { puertoZarpadaId: 'el puerto de zarpada', puertoArriboId: 'el puerto de arribo', especieObjetivoId: 'la especie objetivo' } as const;
const ENTEROS = ['combustibleL', 'numeroMareaBuque', 'anioMareaBuque'] as const;

const { f, errores, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !actual,
  foco: () => 'fechaZarpada',
  preparar: (f) => {
    const problemas: Invalido[] = [];
    const texto = (v: string) => v.trim() || null;
    const entero = (campo: (typeof ENTEROS)[number]) => {
      if (!f[campo].trim()) return null;
      const v = Number(f[campo]);
      if (!Number.isInteger(v) || v < 0) problemas.push({ campo, mensaje: 'Número entero no válido' });
      return v;
    };
    const numeroEtapa = Number(f.numero);
    if (!(numeroEtapa > 0) || !Number.isInteger(numeroEtapa)) problemas.push({ campo: 'numero', mensaje: 'El número de etapa debe ser mayor que 0' });
    const datos = {
      numero: numeroEtapa,
      fechaZarpada: f.fechaZarpada || null,
      fechaArribo: f.fechaArribo || null,
      puertoZarpadaId: f.puertoZarpadaId || null,
      puertoArriboId: f.puertoArriboId || null,
      especieObjetivoId: f.especieObjetivoId || null,
      capitan: texto(f.capitan),
      oficialPesca: texto(f.oficialPesca),
      oficialCubierta: texto(f.oficialCubierta),
      combustibleL: entero('combustibleL'),
      // El dato no se toca si el buque no es fresquero
      tipoManiobra: fresquero ? f.tipoManiobra : (actual?.tipoManiobra ?? null),
      anioMareaBuque: entero('anioMareaBuque'),
      numeroMareaBuque: entero('numeroMareaBuque'),
      comentarios: texto(f.comentarios),
    };
    if (datos.anioMareaBuque !== null && !(datos.anioMareaBuque >= 1900 && datos.anioMareaBuque <= 2999))
      problemas.push({ campo: 'anioMareaBuque', mensaje: 'El año de la marea del buque debe tener 4 dígitos' });
    for (const [campo, nombre] of Object.entries(CATALOGOS)) {
      if (f[campo as keyof typeof CATALOGOS] === '') problemas.push({ campo, mensaje: `Elija ${nombre} de la lista` });
    }
    const marea = props.lote.mareaDatos ?? {};
    const otras = etapas.filter((x) => x.id !== actual?.id);
    for (const h of validarEtapas(
      { ...marea, fechaInicio: fmtFecha(marea.fechaInicio), fechaFin: fmtFecha(marea.fechaFin) || null },
      [...otras, { ...datos, fechaZarpada: f.fechaZarpada }],
    )) {
      if (h.nivel === 'error') problemas.push({ campo: h.campo ?? 'fechaZarpada', mensaje: h.mensaje });
    }
    return {
      problemas,
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_etapas_observadas', { id: actual?.id, datos });
        toast.success(actual ? 'Etapa actualizada.' : 'Etapa agregada.');
        emit('actualizado');
      },
    };
  },
  cerrar: () => emit('cerrar'),
});

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) irAlCampo(props.campoInicial);
});
</script>
