<template>
  <div ref="raiz">
    <Ventana :titulo="`Red «${f.nombre}» · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'}`" :es-alta="!red" :ocupado="ocupado" :solo-lectura="!esPropietario"
      ancho="max-w-4xl" @guardar="guardar" @cancelar="cancelar">
      <p v-if="cantidadLances" class="text-warning mb-3 text-sm" role="note">
        {{ cantidadLances > 1 ? 'La usan' : 'La usa' }} {{ cantidadLances }} lance{{ cantidadLances > 1 ? 's' : '' }}: los cambios valen para todos. Si la red cambió
        durante la marea (otro copo, otra relinga), cárguela como una red nueva.
      </p>
      <fieldset class="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
        <legend class="eyebrow mb-2">Red</legend>
        <Campo v-model="f.nombre" class="col-span-2" nombre="nombre" etiqueta="Nombre" :maximo="60" :error="errores.nombre"
          ayuda="Como la llama el buque: Uruguaya, Pedrera…" @editado="editado('nombre')" />
        <CampoOpciones v-model="f.arteId" class="col-span-2" nombre="arteId" etiqueta="Arte de pesca" :error="errores.arteId"
          :opciones="artes.map((a) => ({ valor: a.id, texto: a.nombre }))" @editado="editado('arteId')" />
      </fieldset>

      <fieldset class="mt-4 grid min-w-0 grid-cols-4 gap-x-2 gap-y-2 sm:gap-x-3">
        <legend class="eyebrow mb-2">Mallas por sección</legend>
        <span />
        <span v-for="t in ['Malla', 'Diámetro del hilo', 'Número de mallas']" :key="t" class="field-label">{{ t }}</span>
        <template v-for="m in MALLAS" :key="m.malla">
          <span class="self-end pb-2 text-sm">{{ m.seccion }}</span>
          <Campo v-model="v[m.malla]!" :nombre="m.malla" :etiqueta="`${m.seccion}: malla`" sin-rotulo tipo="numero" sufijo="mm" :maximo="4"
            :error="errores[m.malla]" @editado="editado(m.malla)" />
          <Campo v-model="v[m.hilo]!" :decimales="1" :nombre="m.hilo" :etiqueta="`${m.seccion}: diámetro del hilo`" sin-rotulo tipo="numero" sufijo="mm" :maximo="4"
            :error="errores[m.hilo]" @editado="editado(m.hilo)" />
          <Campo v-model="v[m.mallas]!" :nombre="m.mallas" :etiqueta="`${m.seccion}: número de mallas`" sin-rotulo tipo="numero" :maximo="6"
            :error="errores[m.mallas]" @editado="editado(m.mallas)" />
        </template>
      </fieldset>

      <fieldset class="mt-4 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
        <legend class="eyebrow mb-2">Portones</legend>
        <Campo v-for="d in PORTONES" :key="d.clave" v-model="v[d.clave]!" :class="d.ancho === 2 ? 'col-span-2' : ''" :nombre="d.clave"
          :etiqueta="d.etiqueta" :tipo="d.tipo === 'texto' ? 'texto' : 'numero'" :decimales="decimalesDe(d.clave)" :sufijo="d.sufijo"
          :maximo="d.tipo === 'texto' ? 60 : 6" :error="errores[d.clave]" :aviso="avisos[d.clave]" @editado="editado(d.clave)" />
      </fieldset>

      <fieldset class="mt-4 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
        <legend class="eyebrow mb-2">Red</legend>
        <CampoOpciones v-model="f.tipoRed" class="col-span-2" nombre="tipoRed" etiqueta="Tipo de red" :error="errores.tipoRed"
          :opciones="TIPOS_RED.map((t) => ({ valor: t as TipoRed | null, texto: NOMBRE_TIPO_RED[t] }))" @editado="editado('tipoRed')" />
        <div class="col-span-2" />
        <Campo v-for="d in RED" :key="d.clave" v-model="v[d.clave]!" :class="d.ancho === 2 ? 'col-span-2' : ''" :nombre="d.clave"
          :etiqueta="d.etiqueta" :tipo="d.tipo === 'texto' ? 'texto' : 'numero'" :decimales="decimalesDe(d.clave)" :sufijo="d.sufijo"
          :maximo="d.tipo === 'texto' ? 80 : 6" :error="errores[d.clave]" :ayuda="d.clave === 'aberturaVerticalX10' ? 'Se propone en cada lance; si el buque la mide, se cambia ahí' : undefined"
          @editado="editado(d.clave)" />
      </fieldset>

      <fieldset class="mt-4 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
        <legend class="eyebrow mb-2">Copo</legend>
        <Campo v-for="d in COPO" :key="d.clave" v-model="v[d.clave]!" :class="d.ancho === 2 ? 'col-span-2' : ''" :nombre="d.clave"
          :etiqueta="d.etiqueta" :tipo="d.tipo === 'texto' ? 'texto' : 'numero'" :decimales="decimalesDe(d.clave)" :sufijo="d.sufijo"
          :maximo="d.tipo === 'texto' ? 60 : 6" :error="errores[d.clave]" @editado="editado(d.clave)" />
      </fieldset>

      <fieldset class="mt-4 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
        <legend class="eyebrow mb-2">Elementos adicionales</legend>
        <label class="flex items-end gap-2 pb-2">
          <input v-model="f.sobrecopo" type="checkbox" class="size-4" data-campo="sobrecopo" @change="cambiarSobrecopo" />
          <span>Sobrecopo</span>
        </label>
        <Campo v-model="v.mallaSobrecopoMm" nombre="mallaSobrecopoMm" etiqueta="Malla sobrecopo" tipo="numero" sufijo="mm" :maximo="4"
          :deshabilitado="!f.sobrecopo" :error="errores.mallaSobrecopoMm" @editado="editado('mallaSobrecopoMm')" />
        <label class="flex items-end gap-2 pb-2">
          <input v-model="f.calcetin" type="checkbox" class="size-4" data-campo="calcetin" @change="cambiarCalcetin" />
          <span>Calcetín</span>
        </label>
        <Campo v-model="v.mallaCalcetinMm" nombre="mallaCalcetinMm" etiqueta="Malla calcetín" tipo="numero" sufijo="mm" :maximo="4"
          :deshabilitado="!f.calcetin" :error="errores.mallaCalcetinMm" @editado="editado('mallaCalcetinMm')" />
        <label class="flex items-end gap-2 pb-2">
          <input v-model="f.parpalla" type="checkbox" class="size-4" data-campo="parpalla" @change="editado('parpalla')" />
          <span>Parpalla</span>
        </label>
        <div class="hidden col-span-3 sm:block" />
        <label class="flex items-end gap-2 pb-2">
          <input v-model="f.selectividad" type="checkbox" class="size-4" data-campo="selectividad" @change="cambiarSelectividad" />
          <span>Dispositivo de selectividad</span>
        </label>
        <Campo v-model="v.nombreDispositivo" class="col-span-2 sm:col-span-3" nombre="nombreDispositivo" etiqueta="Nombre del dispositivo" :maximo="60"
          :deshabilitado="!f.selectividad" :error="errores.nombreDispositivo" @editado="editado('nombreDispositivo')" />
      </fieldset>

      <div class="mt-4">
        <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Observaciones" tipo="area" :maximo="500"
          ayuda="Lo que no tiene campo propio" @editado="editado('comentarios')" />
      </div>
    </Ventana>
  </div>
</template>

<script setup lang="ts">
// Red de arrastre de la marea (BR-RED), con la misma disposición y validaciones que en OBS 2027. Los lances la
// eligen y toman de acá las mallas, las distancias y la abertura vertical propuesta.
import { computed, onMounted } from 'vue';
import { toast } from 'vue-sonner';
import { NOMBRE_TIPO_RED, TIPOS_RED, validarRed, type TipoRed } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import CampoOpciones from '../../obs-ui/CampoOpciones.vue';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { irAlCampo } from '../../obs-ui/ir';
import { numero, textoEntero, textoEscalado } from '../../obs-ui/lance';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';

const props = defineProps<{ lote: any; catalogos: any; red: any | null; esPropietario: boolean; campoInicial?: string | null }>();
const emit = defineEmits<{ cerrar: []; actualizado: [] }>();

const r = props.red;
const artesMarea: string[] = (props.lote.artes ?? []).map((a: any) => a.arteId);
const artes: any[] = (props.catalogos.artes ?? []).filter((a: any) => artesMarea.includes(a.id));
const cantidadLances = r ? (props.lote.lancesArrastre ?? []).filter((a: any) => a.redId === r.id).length : 0;

type Clave = string;
/** Campo del formulario: número entero, decimal (los `…X10` llevan 1 decimal) o texto. */
interface Dato { clave: Clave; etiqueta: string; sufijo?: string; ancho?: 1 | 2; tipo?: 'texto' }

/** Mallas por sección: mallero (mm), diámetro del hilo (mm) y número de mallas. */
const MALLAS: { seccion: string; malla: Clave; hilo: Clave; mallas: Clave }[] = [
  { seccion: 'Alas', malla: 'mallaAlasMm', hilo: 'hiloAlasX10', mallas: 'mallasAlas' },
  { seccion: 'Pieza cuadrada', malla: 'mallaCuadradaMm', hilo: 'hiloCuadradaX10', mallas: 'mallasCuadrada' },
  { seccion: 'Cuerpo', malla: 'mallaCuerpoMm', hilo: 'hiloCuerpoX10', mallas: 'mallasCuerpo' },
  { seccion: 'Antebolsa', malla: 'mallaAntebolsaMm', hilo: 'hiloAntebolsaX10', mallas: 'mallasAntebolsa' },
  { seccion: 'Copo (bolsa)', malla: 'mallaCopoMm', hilo: 'hiloCopoX10', mallas: 'mallasCopo' }
]
const PORTONES: Dato[] = [
  { clave: 'portonesTipo', etiqueta: 'Tipo', tipo: 'texto', ancho: 2 },
  { clave: 'portonesPesoKg', etiqueta: 'Peso', sufijo: 'kg' },
  { clave: 'portonesAreaX10', etiqueta: 'Área', sufijo: 'm²' },
  { clave: 'distanciaPortonesX10', etiqueta: 'Entre portones', sufijo: 'm' }
]
const RED: Dato[] = [
  { clave: 'cantidadPanos', etiqueta: 'Cantidad de paños' },
  { clave: 'tipoPano', etiqueta: 'Tipo de paño', tipo: 'texto', ancho: 2 },
  { clave: 'relingaSuperiorX10', etiqueta: 'Relinga superior', sufijo: 'm' },
  { clave: 'relingaInferiorX10', etiqueta: 'Relinga inferior', sufijo: 'm' },
  { clave: 'pesoRelingaInferiorKg', etiqueta: 'Peso relinga inferior', sufijo: 'kg' },
  { clave: 'proteccionRelingaInferior', etiqueta: 'Protección de la relinga inferior', tipo: 'texto', ancho: 2 },
  { clave: 'aberturaVerticalX10', etiqueta: 'Abertura vertical', sufijo: 'm' },
  { clave: 'distanciaAlasX10', etiqueta: 'Entre alas', sufijo: 'm' },
  { clave: 'largoTotalX10', etiqueta: 'Largo total', sufijo: 'm' },
  { clave: 'longitudBridasX10', etiqueta: 'Largo de bridas', sufijo: 'm' },
  { clave: 'longitudPatentesX10', etiqueta: 'Largo de patentes', sufijo: 'm' },
  { clave: 'cantidadFlotadores', etiqueta: 'Flotadores' },
  { clave: 'diametroFlotadoresMm', etiqueta: 'Diámetro de flotadores', sufijo: 'mm' },
  { clave: 'flotacionKg', etiqueta: 'Flotación', sufijo: 'kg' }
]
const COPO: Dato[] = [
  { clave: 'longitudCopoX10', etiqueta: 'Largo del copo', sufijo: 'm' },
  { clave: 'materialCopo', etiqueta: 'Material de confección', tipo: 'texto', ancho: 2 },
  { clave: 'cantidadEstrobos', etiqueta: 'Estrobos' },
  { clave: 'distanciaEstrobosX10', etiqueta: 'Entre estrobos', sufijo: 'm' }
]
const todos: Dato[] = [
  ...MALLAS.flatMap((m) => [m.malla, m.hilo, m.mallas].map((clave) => ({ clave, etiqueta: '' }))),
  { clave: 'mallaSobrecopoMm', etiqueta: '' }, { clave: 'mallaCalcetinMm', etiqueta: '' }, { clave: 'nombreDispositivo', etiqueta: '', tipo: 'texto' },
  ...PORTONES, ...RED, ...COPO
]
const TEXTOS = todos.filter((d) => d.tipo === 'texto').map((d) => d.clave)
const NUMEROS = todos.filter((d) => d.tipo !== 'texto').map((d) => d.clave)
const decimalesDe = (clave: string) => (clave.endsWith('X10') ? 1 : 0)

function inicial() {
  const valores: Record<string, string> = {};
  for (const c of TEXTOS) valores[c] = r?.[c] ?? '';
  for (const c of NUMEROS) valores[c] = decimalesDe(c) ? textoEscalado(r?.[c], 1) : textoEntero(r?.[c]);
  return {
    ...valores,
    nombre: (r?.nombre ?? '') as string,
    arteId: (r?.arteId ?? artes[0]?.id ?? null) as string | null,
    tipoRed: (r?.tipoRed ?? null) as TipoRed | null,
    sobrecopo: (r?.sobrecopo ?? false) as boolean,
    calcetin: (r?.calcetin ?? false) as boolean,
    parpalla: (r?.parpalla ?? false) as boolean,
    selectividad: (r?.selectividad ?? false) as boolean,
    comentarios: (r?.comentarios ?? '') as string,
  };
}
type Valores = ReturnType<typeof inicial>;
/** Los textos de los campos de la lista, para enlazarlos con `v-model`. */
const texto = (f: Valores) => f as unknown as Record<Clave, string>;

function leer(f: Valores) {
  const invalidos: Invalido[] = [];
  const valores: Record<string, string | number | null> = {};
  for (const c of TEXTOS) valores[c] = texto(f)[c]?.trim() || null;
  for (const c of NUMEROS) {
    const decimales = decimalesDe(c);
    const v = numero(texto(f)[c] ?? '', decimales);
    if (v !== null && (Number.isNaN(v) || v < 0)) {
      invalidos.push({ campo: c, mensaje: decimales ? 'Número no válido (hasta 1 decimal)' : 'Número entero no válido' });
      valores[c] = null;
    } else valores[c] = v;
  }
  return {
    invalidos,
    datos: {
      ...valores,
      nombre: f.nombre.trim(),
      arteId: f.arteId,
      tipoRed: f.tipoRed,
      sobrecopo: f.sobrecopo,
      calcetin: f.calcetin,
      parpalla: f.parpalla,
      selectividad: f.selectividad,
      comentarios: f.comentarios.trim() || null,
    },
  };
}

const revisar = (d: ReturnType<typeof leer>['datos']) =>
  validarRed(d, { otrosNombres: (props.lote.redes ?? []).filter((x: any) => x.id !== r?.id).map((x: any) => x.nombre ?? ''), artesMarea });

const { f, errores, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !r,
  foco: () => 'nombre',
  preparar: (f) => {
    const { datos, invalidos } = leer(f);
    return {
      problemas: [
        ...invalidos,
        ...revisar(datos)
          .filter((h) => h.nivel === 'error')
          .map((h) => ({ campo: h.campo ?? 'nombre', mensaje: h.mensaje })),
      ],
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_redes', { id: r?.id, datos });
        toast.success(r ? 'Red actualizada.' : 'Red agregada.');
        emit('actualizado');
      },
    };
  },
  cerrar: () => emit('cerrar'),
});
const v = computed(() => texto(f));

const avisos = computed(() => {
  const porCampo: Record<string, string> = {};
  for (const h of revisar(leer(f).datos)) if (h.nivel === 'advertencia' && h.campo) porCampo[h.campo] ??= h.mensaje;
  return porCampo;
});

function cambiarSobrecopo() {
  if (!f.sobrecopo) texto(f).mallaSobrecopoMm = '';
  editado('sobrecopo');
}
function cambiarCalcetin() {
  if (!f.calcetin) texto(f).mallaCalcetinMm = '';
  editado('calcetin');
}
function cambiarSelectividad() {
  if (!f.selectividad) texto(f).nombreDispositivo = '';
  editado('selectividad');
}

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) irAlCampo(props.campoInicial);
});
</script>
