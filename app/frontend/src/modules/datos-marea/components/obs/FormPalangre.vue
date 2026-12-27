<script setup lang="ts">
// Palangre de la marea (BR-PLG): lo que no cambia de un lance a otro, como en OBS 2027.
import { onMounted } from 'vue';
import { toast } from 'vue-sonner';
import { validarPalangreMarea } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { numero, textoEntero, textoEscalado } from '../../obs-ui/lance';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';

const props = defineProps<{
  lote: any;
  palangre: any | null;
  esPropietario: boolean;
  campoInicial?: string | null;
}>();

/** `guardado` es el nombre del palangre, que no se repite en la marea (BR-PLG-001). */
const emit = defineEmits<{
  (e: 'cerrar', guardado?: string): void;
  (e: 'actualizado'): void;
}>();

const p = props.palangre;
const cantidadLances = (props.lote.lancesPalangre ?? []).filter((l: any) => p && l.palangreId === p.id).length;
let guardado: string | undefined;

function inicial() {
  return {
    nombre: (p?.nombre ?? '') as string,
    modalidad: (p?.modalidad ?? '') as string,
    materialLineaMadre: (p?.materialLineaMadre ?? '') as string,
    largoTramoM: textoEntero(p?.largoTramoM),
    anzuelosPorTramo: textoEntero(p?.anzuelosPorTramo),
    largoBrazoladaMX10: textoEscalado(p?.largoBrazoladaMX10, 1),
    separacionBrazoladasMX10: textoEscalado(p?.separacionBrazoladasMX10, 1),
    tipoAnzuelo: (p?.tipoAnzuelo ?? '') as string,
    // Milímetros guardados, centímetros a la vista
    largoAnzueloMm: textoEscalado(p?.largoAnzueloMm, 1),
    anchoAnzueloMm: textoEscalado(p?.anchoAnzueloMm, 1),
    comentarios: (p?.comentarios ?? '') as string,
  };
}
type Valores = ReturnType<typeof inicial>;

function leer(f: Valores) {
  const invalidos: Invalido[] = [];
  const num = (campo: keyof Valores, decimales = 0) => {
    const v = numero(f[campo], decimales);
    if (v !== null && (Number.isNaN(v) || v < 0)) {
      invalidos.push({ campo, mensaje: decimales ? 'Número no válido (hasta 1 decimal)' : 'Número entero no válido' });
      return null;
    }
    return v;
  };
  const texto = (t: string) => t.trim() || null;
  return {
    invalidos,
    datos: {
      nombre: f.nombre.trim(),
      modalidad: texto(f.modalidad),
      materialLineaMadre: texto(f.materialLineaMadre),
      largoTramoM: num('largoTramoM'),
      anzuelosPorTramo: num('anzuelosPorTramo'),
      largoBrazoladaMX10: num('largoBrazoladaMX10', 1),
      separacionBrazoladasMX10: num('separacionBrazoladasMX10', 1),
      tipoAnzuelo: texto(f.tipoAnzuelo),
      largoAnzueloMm: num('largoAnzueloMm', 1),
      anchoAnzueloMm: num('anchoAnzueloMm', 1),
      comentarios: texto(f.comentarios),
    },
  };
}

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado, enfocar } = useFormulario({
  inicial,
  esAlta: () => !p,
  foco: () => 'nombre',
  preparar: (f) => {
    const { datos, invalidos } = leer(f);
    const otros = (props.lote.palangres ?? []).filter((x: any) => x.id !== p?.id).map((x: any) => x.nombre);
    return {
      problemas: [...invalidos, ...validarPalangreMarea(datos, otros).map((h) => ({ campo: h.campo ?? 'nombre', mensaje: h.mensaje }))],
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_palangres', { id: p?.id, datos });
        guardado = datos.nombre;
        toast.success(p ? 'Palangre actualizado.' : 'Palangre agregado.');
        emit('actualizado');
      },
    };
  },
  cerrar: () => emit('cerrar', guardado),
});

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) setTimeout(() => enfocar(props.campoInicial!));
});
</script>

<template>
  <div ref="raiz">
    <Ventana
      :titulo="p ? `Palangre «${f.nombre}»` : 'Nuevo palangre'"
      :es-alta="!palangre"
      :aviso="aviso"
      :ocupado="ocupado"
      :solo-lectura="!esPropietario"
      ancho="max-w-3xl"
      @guardar="guardar"
      @cancelar="cancelar"
    >
      <p v-if="cantidadLances" class="mb-3 text-sm text-warning" role="note">
        {{ cantidadLances > 1 ? 'Lo usan' : 'Lo usa' }} {{ cantidadLances }} lance{{ cantidadLances > 1 ? 's' : '' }}: los cambios valen
        para todos (lo calado en cada uno no se recalcula). Si el aparejo cambió durante la marea, cárguelo como un palangre nuevo.
      </p>
      <fieldset class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <legend class="eyebrow mb-2">Palangre</legend>
        <Campo v-model="f.nombre" class="col-span-2" nombre="nombre" etiqueta="Nombre" :maximo="60" :error="errores.nombre" ayuda="Como lo distingue el buque" @editado="editado('nombre')" />
        <Campo v-model="f.modalidad" class="col-span-2" nombre="modalidad" etiqueta="Tipo de palangre" :maximo="30" @editado="editado('modalidad')" />
      </fieldset>
      <fieldset class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <legend class="eyebrow mb-2">Línea madre y brazoladas</legend>
        <Campo v-model="f.materialLineaMadre" class="col-span-2" nombre="materialLineaMadre" etiqueta="Material de la línea madre" :maximo="30" @editado="editado('materialLineaMadre')" />
        <Campo v-model="f.largoTramoM" nombre="largoTramoM" etiqueta="Largo del tramo" tipo="numero" sufijo="m" :maximo="6" :error="errores.largoTramoM" ayuda="Opcional: calcula el largo calado" @editado="editado('largoTramoM')" />
        <Campo v-model="f.anzuelosPorTramo" nombre="anzuelosPorTramo" etiqueta="Anzuelos por tramo" tipo="numero" :maximo="5" :error="errores.anzuelosPorTramo" ayuda="Opcional: calcula el total" @editado="editado('anzuelosPorTramo')" />
        <Campo v-model="f.largoBrazoladaMX10" nombre="largoBrazoladaMX10" etiqueta="Largo de brazolada" tipo="numero" sufijo="m" :maximo="5" :decimales="1" :error="errores.largoBrazoladaMX10" @editado="editado('largoBrazoladaMX10')" />
        <Campo v-model="f.separacionBrazoladasMX10" nombre="separacionBrazoladasMX10" etiqueta="Separación" tipo="numero" sufijo="m" :maximo="5" :decimales="1" :error="errores.separacionBrazoladasMX10" @editado="editado('separacionBrazoladasMX10')" />
      </fieldset>
      <fieldset class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <legend class="eyebrow mb-2">Anzuelo</legend>
        <Campo v-model="f.tipoAnzuelo" class="col-span-2" nombre="tipoAnzuelo" etiqueta="Tipo de anzuelo" :maximo="30" @editado="editado('tipoAnzuelo')" />
        <Campo v-model="f.largoAnzueloMm" nombre="largoAnzueloMm" etiqueta="Largo" tipo="numero" sufijo="cm" :maximo="5" :decimales="1" :error="errores.largoAnzueloMm" @editado="editado('largoAnzueloMm')" />
        <Campo v-model="f.anchoAnzueloMm" nombre="anchoAnzueloMm" etiqueta="Ancho" tipo="numero" sufijo="cm" :maximo="5" :decimales="1" :error="errores.anchoAnzueloMm" @editado="editado('anchoAnzueloMm')" />
      </fieldset>
      <div class="mt-4">
        <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Observaciones" tipo="area" :maximo="500" @editado="editado('comentarios')" />
      </div>
    </Ventana>
  </div>
</template>
