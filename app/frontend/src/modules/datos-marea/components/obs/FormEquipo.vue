<template>
  <div ref="raiz">
    <Ventana :titulo="`Equipo · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'}`" :es-alta="!equipo" :ocupado="ocupado" :aviso="guardadoAviso"
      :solo-lectura="!esPropietario" @guardar="guardar" @cancelar="cancelar">
      <div class="grid grid-cols-3 gap-3">
        <CampoOpciones v-model="f.tipo" class="col-span-2" nombre="tipo" etiqueta="Tipo de equipo" :error="errores.tipo" :opciones="TIPOS" @update:model-value="editado('tipo')" />
        <CampoSpin v-model="f.cantidad" nombre="cantidad" etiqueta="Cantidad" :minimo="1" :error="errores.cantidad" @editado="editado('cantidad')" />
        <Campo v-model="f.marca" class="col-span-3" nombre="marca" etiqueta="Marca" :maximo="60" :error="errores.marca" @editado="editado('marca')" />
        <Campo v-model="f.modelo" class="col-span-3" nombre="modelo" etiqueta="Modelo" :maximo="60" :error="errores.modelo" @editado="editado('modelo')" />
        <Campo v-model="f.observaciones" class="col-span-3" nombre="observaciones" etiqueta="Observaciones" :maximo="200" @editado="editado('observaciones')" />
      </div>
      <p v-if="repetido" class="text-warning mt-3 text-sm" role="note">{{ repetido }}</p>
    </Ventana>
  </div>
</template>

<script setup lang="ts">
// Equipo del instrumental del buque (BR-INS), como en OBS 2027.
import { computed, onMounted } from 'vue';
import { toast } from 'vue-sonner';
import { NOMBRE_GRUPO_EQUIPO, TIPOS_EQUIPO, validarEquipo, type TipoEquipo } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import CampoOpciones from '../../obs-ui/CampoOpciones.vue';
import CampoSpin from '../../obs-ui/CampoSpin.vue';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { irAlCampo } from '../../obs-ui/ir';
import { numero, textoEntero } from '../../obs-ui/lance';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';

const props = defineProps<{ lote: any; equipo: any | null; esPropietario: boolean; campoInicial?: string | null }>();
const emit = defineEmits<{ cerrar: []; actualizado: [] }>();

const e = props.equipo;
const TIPOS = TIPOS_EQUIPO.map((t) => ({ valor: t.codigo as string | null, texto: `${t.nombre} · ${NOMBRE_GRUPO_EQUIPO[t.grupo]}` }));

function inicial() {
  return {
    tipo: (e?.tipo ?? null) as string | null,
    marca: (e?.marca ?? '') as string,
    modelo: (e?.modelo ?? '') as string,
    cantidad: textoEntero(e ? e.cantidad : 1),
    observaciones: (e?.observaciones ?? '') as string,
  };
}

const datosDe = (f: ReturnType<typeof inicial>) => ({
  tipo: (f.tipo ?? '') as TipoEquipo,
  marca: f.marca.trim() || null,
  modelo: f.modelo.trim() || null,
  cantidad: numero(f.cantidad, 0),
  observaciones: f.observaciones.trim() || null,
});

// Los que se guardan en el alta continua llegan con el lote actualizado
const otros = () => (props.lote.equiposBuque ?? []).filter((x: any) => x.id !== e?.id);

const { f, errores, aviso: guardadoAviso, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !e,
  foco: () => 'tipo',
  continuo: 'Equipo guardado.',
  preparar: (f) => {
    const datos = datosDe(f);
    const problemas: Invalido[] = validarEquipo(datos, otros())
      .filter((h) => h.nivel === 'error')
      .map((h) => ({ campo: h.campo ?? 'tipo', mensaje: h.mensaje }));
    if (Number.isNaN(numero(f.cantidad, 0))) problemas.unshift({ campo: 'cantidad', mensaje: 'Número entero no válido' });
    return {
      problemas,
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_equipos_buque', { id: e?.id, datos });
        toast.success(e ? 'Equipo actualizado.' : 'Equipo agregado.');
        emit('actualizado');
      },
    };
  },
  cerrar: () => emit('cerrar'),
});

/** BR-INS-003: avisa, pero deja guardar, un equipo repetido. */
const repetido = computed(() => validarEquipo(datosDe(f), otros()).find((h) => h.nivel === 'advertencia')?.mensaje);

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) irAlCampo(props.campoInicial);
});
</script>
