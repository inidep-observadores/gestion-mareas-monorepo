<template>
  <div ref="raiz">
    <Ventana :titulo="`Ficha del buque · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'} · ${lote.marea?.buque?.nombreBuque ?? ''}`"
      :es-alta="!ficha" :ocupado="ocupado" :solo-lectura="!esPropietario" ancho="max-w-3xl" @guardar="guardar" @cancelar="cancelar">
      <p class="text-text-muted mb-3 text-sm">Datos del buque tal como se relevaron en esta marea. Todo es opcional.</p>
      <fieldset v-for="(g, i) in GRUPOS" :key="g.titulo" class="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4" :class="i ? 'mt-4' : ''">
        <legend class="eyebrow mb-2">{{ g.titulo }}</legend>
        <template v-for="d in g.datos" :key="d.campo">
          <CampoSpin v-if="d.tipo === 'escala'" v-model="f[d.campo]!" :nombre="d.campo" :etiqueta="d.etiqueta" :minimo="1" :maximo="4" :error="errores[d.campo]" @editado="editado(d.campo)" />
          <Campo v-else v-model="f[d.campo]!" :class="d.ancho === 4 ? 'col-span-2 sm:col-span-4' : d.ancho === 2 ? 'col-span-2' : ''" :nombre="d.campo" :etiqueta="d.etiqueta"
            :tipo="d.campo === 'valObservaciones' ? 'area' : d.tipo === 'texto' ? 'texto' : 'numero'" :decimales="DECIMALES[d.tipo]" :sufijo="d.sufijo"
            :maximo="d.campo === 'valObservaciones' ? 1000 : d.tipo === 'texto' ? 80 : 9" :error="errores[d.campo]" @editado="editado(d.campo)" />
        </template>
      </fieldset>
    </Ventana>
  </div>
</template>

<script setup lang="ts">
// Ficha del buque en la marea (BR-FIC), como en OBS 2027. Va en los informes de fin de marea.
import { onMounted } from 'vue';
import { toast } from 'vue-sonner';
import { validarFichaBuque } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import CampoSpin from '../../obs-ui/CampoSpin.vue';
import { DECIMALES, gruposDeFicha } from '../../obs-ui/ficha';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { irAlCampo } from '../../obs-ui/ir';
import { numero, textoEntero, textoEscalado } from '../../obs-ui/lance';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';

const props = defineProps<{ lote: any; esPropietario: boolean; campoInicial?: string | null }>();
const emit = defineEmits<{ cerrar: []; actualizado: [] }>();

const ficha = props.lote.fichaBuque;
const GRUPOS = gruposDeFicha(props.lote.mareaDatos?.tipoBuque === 'fresquero');
const DATOS = GRUPOS.flatMap((g) => g.datos);

function inicial(): Record<string, string> {
  return Object.fromEntries(
    DATOS.map((d) => {
      const v = ficha?.[d.campo];
      // La matrícula se propone con la del buque si todavía no se cargó la ficha
      if (d.campo === 'matricula' && !ficha) return [d.campo, props.lote.marea?.buque?.matricula ?? ''];
      if (d.tipo === 'texto') return [d.campo, v ?? ''];
      return [d.campo, DECIMALES[d.tipo] === 0 ? textoEntero(v) : textoEscalado(v, DECIMALES[d.tipo])];
    }),
  );
}

function leer(f: Record<string, string>) {
  const invalidos: Invalido[] = [];
  // La cantidad de cajones solo se pide en fresqueros: en el resto va vacía
  const datos: Record<string, string | number | null> = { cantidadCajones: null };
  for (const d of DATOS) {
    const texto = f[d.campo] ?? '';
    if (d.tipo === 'texto') {
      datos[d.campo] = texto.trim() || null;
      continue;
    }
    const v = numero(texto, DECIMALES[d.tipo]);
    if (v !== null && (Number.isNaN(v) || v < 0)) {
      const decimales = DECIMALES[d.tipo];
      invalidos.push({ campo: d.campo, mensaje: d.tipo === 'entero' ? 'Número entero no válido' : `Número no válido (hasta ${decimales} decimal${decimales > 1 ? 'es' : ''})` });
      datos[d.campo] = null;
    } else datos[d.campo] = v;
  }
  return { datos, invalidos };
}

const { f, errores, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !ficha,
  foco: () => 'bandera',
  preparar: (f) => {
    const { datos, invalidos } = leer(f);
    return {
      problemas: [
        ...invalidos,
        ...validarFichaBuque(datos as any)
          .filter((h) => h.nivel === 'error')
          .map((h) => ({ campo: h.campo ?? 'bandera', mensaje: h.mensaje })),
      ],
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_fichas_buque', { datos });
        toast.success('Ficha del buque guardada.');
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
