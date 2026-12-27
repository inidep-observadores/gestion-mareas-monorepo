<script setup lang="ts">
// Arte de pesca de un potero (BR-CAL-030), como en OBS 2027: máquinas, poteras y lámparas. Todo es opcional.
import { onMounted } from 'vue';
import { toast } from 'vue-sonner';
import Campo from '../../obs-ui/Campo.vue';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { numero, textoEntero, textoEscalado } from '../../obs-ui/lance';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';

const props = defineProps<{ lote: any; esPropietario: boolean; campoInicial?: string | null }>();
const emit = defineEmits<{ (e: 'cerrar'): void; (e: 'actualizado'): void }>();

const poteras = props.lote.artePoteras ?? null;

const GENERALES = [
  { campo: 'maquinasSimples', etiqueta: 'Máquinas simples', decimales: 0, sufijo: undefined },
  { campo: 'maquinasDobles', etiqueta: 'Máquinas dobles', decimales: 0, sufijo: undefined },
  { campo: 'poterasPorLinea', etiqueta: 'Poteras por línea', decimales: 0, sufijo: undefined },
  { campo: 'distanciaPoterasMX100', etiqueta: 'Distancia entre poteras', decimales: 2, sufijo: 'm' },
] as const;
const UBICACIONES = ['cubierta', 'submarina'] as const;
const NOMBRES = { cubierta: 'Lámparas de cubierta', submarina: 'Lámparas submarinas' };
/** En cada ubicación hay lugar para tres tipos, como en la planilla. */
const ORDENES = [1, 2, 3];
const FILAS = UBICACIONES.flatMap((ubicacion) => ORDENES.map((orden) => ({ ubicacion, orden, clave: `${ubicacion}${orden}` })));

function inicial(): Record<string, string> {
  const valores: Record<string, string> = {};
  for (const g of GENERALES) {
    const v = poteras?.[g.campo] ?? null;
    valores[g.campo] = g.decimales ? textoEscalado(v, g.decimales) : textoEntero(v);
  }
  for (const f of FILAS) {
    const l = (props.lote.lamparasPotera ?? []).find((x: any) => x.ubicacion === f.ubicacion && x.orden === f.orden);
    valores[`${f.clave}cantidad`] = textoEntero(l?.cantidad ?? null);
    valores[`${f.clave}color`] = l?.color ?? '';
    valores[`${f.clave}potencia`] = textoEscalado(l?.potenciaKwX100 ?? null, 2);
  }
  return valores;
}

function leer(f: Record<string, string>) {
  const invalidos: Invalido[] = [];
  const num = (campo: string, decimales = 0) => {
    const v = numero(f[campo] ?? '', decimales);
    if (v !== null && (Number.isNaN(v) || v < 0)) {
      invalidos.push({ campo, mensaje: decimales ? `Número no válido (hasta ${decimales} decimales)` : 'Número entero no válido' });
      return null;
    }
    return v;
  };
  const datos = {
    ...Object.fromEntries(GENERALES.map((g) => [g.campo, num(g.campo, g.decimales)])),
    lamparas: FILAS.map(({ ubicacion, orden, clave }) => ({
      ubicacion,
      orden,
      cantidad: num(`${clave}cantidad`),
      color: f[`${clave}color`]?.trim() || null,
      potenciaKwX100: num(`${clave}potencia`, 2),
    })).filter((l) => l.cantidad !== null || l.color || l.potenciaKwX100 !== null),
  };
  return { datos, invalidos };
}

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado, enfocar } = useFormulario({
  inicial,
  esAlta: () => !poteras,
  foco: () => 'maquinasSimples',
  preparar: (f) => {
    const { datos, invalidos } = leer(f);
    return {
      problemas: invalidos,
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_artes_poteras', { id: poteras?.id, datos });
        toast.success('Poteras y lámparas guardadas.');
        emit('actualizado');
      },
    };
  },
  cerrar: () => emit('cerrar'),
});
const valores = f as unknown as Record<string, string>;

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) setTimeout(() => enfocar(props.campoInicial!));
});
</script>

<template>
  <div ref="raiz">
    <Ventana titulo="Poteras y lámparas" :es-alta="!poteras" :aviso="aviso" :ocupado="ocupado" :solo-lectura="!esPropietario" ancho="max-w-4xl" @guardar="guardar" @cancelar="cancelar">
      <fieldset class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <legend class="eyebrow mb-2">Máquinas y líneas</legend>
        <Campo v-for="g in GENERALES" :key="g.campo" v-model="valores[g.campo]!" :nombre="g.campo" :etiqueta="g.etiqueta" tipo="numero" :decimales="g.decimales" :sufijo="g.sufijo" :maximo="6" :error="errores[g.campo]" @editado="editado(g.campo)" />
      </fieldset>
      <fieldset v-for="u in UBICACIONES" :key="u" class="mt-4">
        <legend class="eyebrow mb-2">{{ NOMBRES[u] }}</legend>
        <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div v-for="n in ORDENES" :key="n" class="grid grid-cols-2 content-start gap-2 rounded-lg bg-surface-muted/60 p-3">
            <p class="col-span-2 text-xs text-text-muted">Tipo {{ n }}</p>
            <Campo v-model="valores[`${u}${n}cantidad`]!" :nombre="`${u}${n}cantidad`" etiqueta="Cantidad" tipo="numero" :maximo="5" :error="errores[`${u}${n}cantidad`]" @editado="editado(`${u}${n}cantidad`)" />
            <Campo v-model="valores[`${u}${n}potencia`]!" :nombre="`${u}${n}potencia`" etiqueta="Potencia" tipo="numero" sufijo="kW" :decimales="2" :maximo="6" :error="errores[`${u}${n}potencia`]" @editado="editado(`${u}${n}potencia`)" />
            <Campo v-model="valores[`${u}${n}color`]!" class="col-span-2" :nombre="`${u}${n}color`" etiqueta="Color o descripción" :maximo="30" @editado="editado(`${u}${n}color`)" />
          </div>
        </div>
      </fieldset>
    </Ventana>
  </div>
</template>
