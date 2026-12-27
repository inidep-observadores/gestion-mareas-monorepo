<template>
  <div ref="raiz">
    <Ventana :titulo="`Cajón · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'}`" :es-alta="!cajon" :ocupado="ocupado" :aviso="guardadoAviso"
      :solo-lectura="!esPropietario" @guardar="guardar" @cancelar="cancelar">
      <p class="text-text-muted mb-3 text-sm">Cajones medidos en el buque (hasta {{ MAX_CAJONES }}): cubicaje y peso del contenido, sin el envase.</p>
      <div class="grid grid-cols-3 gap-3">
        <Campo v-model="f.nombre" nombre="nombre" etiqueta="Cajón" :maximo="40" :error="errores.nombre" @editado="editado('nombre')" />
        <Campo v-model="f.cubicaje" nombre="cubicaje" etiqueta="Cubicaje" tipo="numero" :decimales="4" sufijo="m³" :maximo="9" :error="errores.cubicaje" @editado="editado('cubicaje')" />
        <Campo v-model="f.peso" nombre="peso" etiqueta="Peso" tipo="numero" :decimales="1" sufijo="kg" :maximo="9" :error="errores.peso" @editado="editado('peso')" />
      </div>
    </Ventana>
  </div>
</template>

<script setup lang="ts">
// Cajón medido en la marea (BR-CAJ), igual que en OBS 2027.
import { onMounted, ref } from 'vue';
import { toast } from 'vue-sonner';
import { MAX_CAJONES, validarCajon } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { irAlCampo } from '../../obs-ui/ir';
import { numero, textoEscalado } from '../../obs-ui/lance';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';

const props = defineProps<{ lote: any; cajon: any | null; esPropietario: boolean; campoInicial?: string | null }>();
const emit = defineEmits<{ cerrar: []; actualizado: [] }>();

const c = props.cajon;
const cantidad = ref((props.lote.cajonesBuque ?? []).length - (c ? 1 : 0));
const CAMPOS: Record<string, string> = { nombre: 'nombre', cubicajeM3X10000: 'cubicaje', pesoKgX10: 'peso' };

function inicial() {
  return {
    // El alta propone el siguiente número
    nombre: (c?.nombre ?? String(cantidad.value + 1)) as string,
    cubicaje: textoEscalado(c?.cubicajeM3X10000 ?? null, 4),
    peso: textoEscalado(c?.pesoKgX10 ?? null, 1),
  };
}

const n = (t: string, d: number) => {
  const v = numero(t, d);
  return v === null || Number.isNaN(v) ? null : v;
};

const { f, errores, aviso: guardadoAviso, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !c,
  foco: () => 'nombre',
  continuo: 'Cajón guardado.',
  preparar: (f) => {
    const datos = { nombre: f.nombre.trim(), cubicajeM3X10000: n(f.cubicaje, 4), pesoKgX10: n(f.peso, 1) };
    const problemas: Invalido[] = [
      ...([['cubicaje', 4], ['peso', 1]] as const)
        .filter(([k, dec]) => Number.isNaN(numero(f[k], dec)))
        .map(([k]) => ({ campo: k, mensaje: 'Número no válido' })),
      ...validarCajon(datos, cantidad.value)
        .filter((h) => h.nivel === 'error')
        .map((h) => ({ campo: CAMPOS[h.campo ?? ''] ?? 'nombre', mensaje: h.mensaje })),
    ];
    return {
      problemas,
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_cajones_buque', { id: c?.id, datos });
        if (!c) cantidad.value++;
        toast.success(c ? 'Cajón actualizado.' : 'Cajón agregado.');
        emit('actualizado');
      },
    };
  },
  cerrar: () => emit('cerrar'),
});

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) irAlCampo(CAMPOS[props.campoInicial] ?? props.campoInicial);
});
</script>
