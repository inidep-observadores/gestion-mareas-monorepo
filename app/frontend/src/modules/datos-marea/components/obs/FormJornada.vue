<script setup lang="ts">
// Calamar: un día de la marea sin lance, como en OBS 2027. «Completar días» recorre los que faltan.
import { computed, onMounted } from 'vue';
import { toast } from 'vue-sonner';
import { NOTAS_JORNADA, validarFechaEnEtapa, validarJornada } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import CampoCoordenada from '../../obs-ui/CampoCoordenada.vue';
import CampoFecha from '../../obs-ui/CampoFecha.vue';
import CampoOpciones from '../../obs-ui/CampoOpciones.vue';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import { leerCoordenada, numero, textoCoordenada, textoEscalado } from '../../obs-ui/lance';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';
import { fmtFecha } from '../../types/correccion.types';

const props = defineProps<{
  lote: any;
  jornada: any | null;
  /** Días entre la zarpada y el arribo sin lance ni jornada, en orden. */
  faltantes: string[];
  esPropietario: boolean;
  campoInicial?: string | null;
}>();
const emit = defineEmits<{ (e: 'cerrar'): void; (e: 'actualizado'): void }>();

const etapas = (props.lote.etapas ?? []).map((e: any) => ({ ...e, fechaZarpada: fmtFecha(e.fechaZarpada), fechaArribo: fmtFecha(e.fechaArribo) || null }));
const fechasDeLances: string[] = (props.lote.lances ?? []).map((l: any) => fmtFecha(l.fecha));
const jornada = props.jornada ? { ...props.jornada, fecha: fmtFecha(props.jornada.fecha) } : null;
let cargadas: string[] = (props.lote.jornadasSinPesca ?? []).filter((j: any) => j.id !== jornada?.id).map((j: any) => fmtFecha(j.fecha));
let pendientes = [...props.faltantes];
let ultimaNota = '';

/** La nota que corresponde al día: la zarpada y el arribo salen de las etapas. */
function notaDe(fecha: string): string {
  if (etapas.some((e: any) => e.fechaZarpada === fecha)) return 'zarpada';
  if (etapas.some((e: any) => e.fechaArribo === fecha)) return 'arribo';
  return ultimaNota && !['zarpada', 'arribo'].includes(ultimaNota) ? ultimaNota : 'navegando';
}

const opciones = NOTAS_JORNADA.map((n) => ({ valor: n.codigo as string, texto: n.texto as string }));

function inicial() {
  const j = jornada;
  const fecha: string = j?.fecha ?? pendientes[0] ?? '';
  return {
    fecha,
    nota: (j?.nota ?? (fecha ? notaDe(fecha) : 'navegando')) as string,
    lat: textoCoordenada(j?.gradosLat ?? null, j?.minutosLatX100 ?? null),
    lon: textoCoordenada(j?.gradosLon ?? null, j?.minutosLonX100 ?? null),
    temperaturaSuperficieX10: textoEscalado(j?.temperaturaSuperficieX10, 1),
    comentarios: (j?.comentarios ?? '') as string,
  };
}
type Valores = ReturnType<typeof inicial>;

function leer(f: Valores) {
  const invalidos: Invalido[] = [];
  const coord = (campo: 'lat' | 'lon') => {
    const v = leerCoordenada(f[campo]);
    if (v === 'incompleta') {
      invalidos.push({ campo, mensaje: 'Coordenada incompleta' });
      return null;
    }
    return v;
  };
  const lat = coord('lat');
  const lon = coord('lon');
  let temperatura = numero(f.temperaturaSuperficieX10, 1);
  if (temperatura !== null && Number.isNaN(temperatura)) {
    invalidos.push({ campo: 'temperaturaSuperficieX10', mensaje: 'Número no válido (hasta 1 decimal)' });
    temperatura = null;
  }
  return {
    invalidos,
    datos: {
      fecha: f.fecha,
      nota: f.nota,
      gradosLat: lat?.grados ?? null,
      minutosLatX100: lat?.minutosX100 ?? null,
      gradosLon: lon?.grados ?? null,
      minutosLonX100: lon?.minutosX100 ?? null,
      temperaturaSuperficieX10: temperatura,
      comentarios: f.comentarios.trim() || null,
    },
  };
}

function problemasDe(d: ReturnType<typeof leer>['datos']): Invalido[] {
  if (!d.fecha) return [{ campo: 'fecha', mensaje: 'Falta la fecha' }];
  if (!etapas.some((e: any) => !validarFechaEnEtapa(d.fecha, e).length)) return [{ campo: 'fecha', mensaje: 'La fecha no cae dentro de ninguna etapa de la marea' }];
  if (cargadas.includes(d.fecha)) return [{ campo: 'fecha', mensaje: 'Ese día ya está cargado' }];
  return validarJornada(d, fechasDeLances).map((h) => ({ campo: h.campo ?? 'fecha', mensaje: h.mensaje }));
}

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado, enfocar } = useFormulario({
  inicial,
  esAlta: () => !jornada,
  foco: () => (jornada || pendientes.length ? 'nota' : 'fecha'),
  preparar: (f) => {
    const { datos, invalidos } = leer(f);
    return {
      problemas: [...invalidos, ...problemasDe(datos)],
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_jornadas_sin_pesca', { id: jornada?.id, datos });
        if (!jornada) {
          pendientes = pendientes.filter((d) => d !== datos.fecha);
          cargadas = [...cargadas, datos.fecha];
          ultimaNota = datos.nota;
        }
        toast.success('Día guardado.');
        emit('actualizado');
      },
    };
  },
  continuo: 'Día guardado.',
  cerrar: () => emit('cerrar'),
});

const titulo = computed(() => 'Día sin pesca');

/** Al elegir otra fecha en un alta, la nota de la zarpada o el arribo la sigue. */
function cambio(campo: string) {
  editado(campo);
  if (campo === 'fecha' && !jornada && f.fecha) f.nota = notaDe(f.fecha);
}

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) setTimeout(() => enfocar(props.campoInicial!));
});
</script>

<template>
  <div ref="raiz">
    <Ventana :titulo="titulo" :es-alta="!jornada" :aviso="aviso" :ocupado="ocupado" :solo-lectura="!esPropietario" ancho="max-w-2xl" @guardar="guardar" @cancelar="cancelar">
      <div class="space-y-3">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <CampoFecha v-model="f.fecha" nombre="fecha" etiqueta="Fecha" :error="errores.fecha" @editado="cambio('fecha')" />
          <CampoOpciones v-model="f.nota" nombre="nota" etiqueta="Qué hizo el buque" :opciones="opciones" :error="errores.nota" @editado="cambio('nota')" />
        </div>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <CampoCoordenada v-model="f.lat" nombre="lat" etiqueta="Latitud" hemisferio="S" :error="errores.lat" @editado="cambio('lat')" />
          <CampoCoordenada v-model="f.lon" nombre="lon" etiqueta="Longitud" hemisferio="O" :error="errores.lon" @editado="cambio('lon')" />
          <Campo v-model="f.temperaturaSuperficieX10" nombre="temperaturaSuperficieX10" etiqueta="T. superficie" tipo="numero" sufijo="°C" :maximo="5" :decimales="1" :error="errores.temperaturaSuperficieX10" @editado="cambio('temperaturaSuperficieX10')" />
        </div>
        <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Comentarios" tipo="area" :maximo="500" @editado="cambio('comentarios')" />
      </div>
    </Ventana>
  </div>
</template>
