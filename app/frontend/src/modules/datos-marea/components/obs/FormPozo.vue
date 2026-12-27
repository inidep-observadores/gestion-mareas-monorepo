<template>
  <div ref="raiz">
    <Ventana :titulo="`Pozo · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'}`" :es-alta="!pozo" :ocupado="ocupado" :aviso="guardadoAviso"
      :solo-lectura="!esPropietario" @guardar="guardar" @cancelar="cancelar">
      <p class="text-text-muted mb-3 text-sm">Cada sección de la bodega (pozo, corralito, compartimento) con su cubicaje y las toneladas que admite. Se pueden cargar hasta {{ MAX_POZOS }}.</p>
      <div class="grid grid-cols-3 gap-3">
        <Campo v-model="f.geometria" class="col-span-3" nombre="geometria" etiqueta="Geometría" :maximo="60" :error="errores.geometria" @editado="editado('geometria')" />
        <p class="text-text-muted col-span-3 -mt-1 text-sm">Nombre que identifica la sección, por ejemplo <em>Corralito Proa</em> o <em>Pozo Babor</em>.</p>
        <p v-if="dibujado" class="text-text-muted col-span-3 text-sm" role="note">
          Este pozo está dibujado en OBS 2027 ({{ piezas }} {{ piezas === 1 ? 'pieza' : 'piezas' }}): el cubicaje y las toneladas salen del dibujo y no se editan acá.
        </p>
        <Campo v-model="f.cubicaje" nombre="cubicaje" etiqueta="Cubicaje" tipo="numero" :decimales="2" sufijo="m³" :deshabilitado="dibujado" :maximo="9" :error="errores.cubicaje" @editado="editado('cubicaje')" />
        <Campo v-model="f.toneladas" nombre="toneladas" etiqueta="Toneladas" tipo="numero" :decimales="1" sufijo="t" :deshabilitado="dibujado" :maximo="9" :error="errores.toneladas" @editado="editado('toneladas')" />
        <Campo v-if="fresquero" v-model="f.cajones" nombre="cajones" etiqueta="Cajones que equivalen" tipo="numero" :deshabilitado="hayCajonesMedidos" :maximo="6" :error="errores.cajones" @editado="editado('cajones')" />
        <p v-if="fresquero" class="text-text-muted col-span-3 -mt-1 text-sm">
          {{ hayCajonesMedidos ? 'Los cajones que equivalen salen del cubicaje del pozo y del cubicaje promedio de los cajones medidos.' : 'Cargue los cajones medidos con su cubicaje y los cajones que equivalen se calculan solos.' }}
        </p>
      </div>
    </Ventana>
  </div>
</template>

<script setup lang="ts">
// Pozo (o corralito) de la bodega (BR-POZ), como en OBS 2027. El dibujo y el croquis se hacen solo en OBS.
import { computed, onMounted, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { cajonesQueEquivalen, MAX_POZOS, validarPozo } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { irAlCampo } from '../../obs-ui/ir';
import { numero, textoEntero, textoEscalado } from '../../obs-ui/lance';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';

const props = defineProps<{ lote: any; pozo: any | null; esPropietario: boolean; campoInicial?: string | null }>();
const emit = defineEmits<{ cerrar: []; actualizado: [] }>();

const p = props.pozo;
const fresquero = props.lote.mareaDatos?.tipoBuque === 'fresquero';
const piezas: number = p ? (props.lote.piezasPozo ?? []).filter((x: any) => x.pozoId === p.id).length : 0;
const dibujado = piezas > 0;
const cantidad = ref((props.lote.pozosBuque ?? []).length - (p ? 1 : 0));
const CAMPOS: Record<string, string> = { geometria: 'geometria', cubicajeM3X100: 'cubicaje', toneladasX10: 'toneladas', cajonesTotales: 'cajones' };

function inicial() {
  return {
    geometria: (p?.geometria ?? '') as string,
    cubicaje: textoEscalado(p?.cubicajeM3X100 ?? null, 2),
    toneladas: textoEscalado(p?.toneladasX10 ?? null, 1),
    cajones: textoEntero(p?.cajonesTotales ?? null),
  };
}

const n = (t: string, d: number) => {
  const v = numero(t, d);
  return v === null || Number.isNaN(v) ? null : v;
};

const { f, errores, aviso: guardadoAviso, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !p,
  foco: () => 'geometria',
  continuo: 'Pozo guardado.',
  preparar: (f) => {
    const datos = {
      geometria: f.geometria.trim(),
      cubicajeM3X100: n(f.cubicaje, 2),
      toneladasX10: n(f.toneladas, 1),
      cajonesTotales: fresquero ? n(f.cajones, 0) : null,
    };
    const numericos = [['cubicaje', 2], ['toneladas', 1], ...(fresquero ? [['cajones', 0] as const] : [])] as const;
    const problemas: Invalido[] = [
      ...numericos.filter(([k, dec]) => Number.isNaN(numero(f[k], dec))).map(([k]) => ({ campo: k, mensaje: 'Número no válido' })),
      ...validarPozo(datos, cantidad.value)
        .filter((h) => h.nivel === 'error')
        .map((h) => ({ campo: CAMPOS[h.campo ?? ''] ?? 'geometria', mensaje: h.mensaje })),
    ];
    return {
      problemas,
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_pozos_buque', { id: p?.id, datos });
        if (!p) cantidad.value++;
        toast.success(p ? 'Pozo actualizado.' : 'Pozo agregado.');
        emit('actualizado');
      },
    };
  },
  cerrar: () => emit('cerrar'),
});

// BR-POZ-006: con cajones medidos, la equivalencia sale de los volúmenes y no se escribe
const equivalencia = computed(() => {
  const m3 = numero(f.cubicaje, 2);
  return fresquero ? cajonesQueEquivalen(m3 === null || Number.isNaN(m3) ? null : m3, props.lote.cajonesBuque ?? []) : null;
});
const hayCajonesMedidos = (props.lote.cajonesBuque ?? []).some((c: any) => c.cubicajeM3X10000);
watch(equivalencia, (v) => {
  if (hayCajonesMedidos) f.cajones = textoEntero(v);
});

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) irAlCampo(CAMPOS[props.campoInicial] ?? props.campoInicial);
});
</script>
