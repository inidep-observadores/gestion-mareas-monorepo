<script setup lang="ts">
// Muestreo de un block de producción, como en OBS 2027: cuántos calamares hay de cada largo de manto (cm).
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue';
import { toast } from 'vue-sonner';
import { nombreDeBlock, validarTallasBlock } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import CampoOpciones from '../../obs-ui/CampoOpciones.vue';
import { clasificacionesDe, illexDe } from '../../obs-ui/calamar';
import { confirmar } from '../../obs-ui/dialogos';
import { fecha } from '../../obs-ui/formato';
import GrillaTallas from '../../obs-ui/GrillaTallas.vue';
import { numero, textoEscalado, textoKg } from '../../obs-ui/lance';
import { filaVacia, type FilaTalla } from '../../obs-ui/muestra';
import { lancesDe } from '../../obs-ui/produccion';
import { sonarError } from '../../obs-ui/sonido';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';

const props = defineProps<{ lote: any; catalogos: any; muestra: any | null; lanceId?: string | null; esPropietario: boolean }>();
const emit = defineEmits<{ (e: 'cerrar'): void; (e: 'actualizado'): void; (e: 'biologica'): void }>();

const lances = lancesDe(props.lote).sort((a: any, b: any) => a.nroLance - b.nroLance);
const clasificaciones = clasificacionesDe(props.lote, props.catalogos);

/** Las tallas de la planilla de blocks, en cm. */
const [MINIMA, MAXIMA] = [10, 40]
const conMuestreo = clasificaciones.filter((c) => c.producto !== 'REJO')
const clave = (mareaProductoId: string, categoria: string | null | undefined) => `${mareaProductoId}|${categoria ?? ''}`
const opcionesClasificacion = [
  { valor: '', texto: '—' },
  ...conMuestreo.map((c) => ({ valor: clave(c.mareaProductoId, c.categoria), texto: `${nombreDeBlock(c.producto, c.categoria)} · ${textoKg(c.pesoBlockG)} kg` }))
]
const opcionesLance = [{ valor: '', texto: '—' }, ...lances.map((l: any) => ({ valor: l.id, texto: `Lance ${l.nroLance} · ${fecha(l.fecha)}`, clave: String(l.nroLance) }))]
const elegida = (k: string) => conMuestreo.find((c) => clave(c.mareaProductoId, c.categoria) === k)

const m = props.muestra
const lance = ref(m?.lanceId ?? props.lanceId ?? '')
const clasificacion = ref(m?.mareaProductoId ? clave(m.mareaProductoId, m.categoria) : '')
const peso = ref(textoEscalado(m?.pesoMuestraG, 3))
/** Las filas de un muestreo guardado: de la primera talla a la última, con los huecos vacíos para poder completarlos. */
function filasGuardadas(): FilaTalla[] {
  const guardadas = (props.lote.detallesTalla ?? []).filter((f: any) => m && f.muestraId === m.id)
  const porTalla = new Map<number, number>(guardadas.map((f: any) => [f.tallaX10 / 10, f.indeterminados]))
  if (!porTalla.size) return [filaVacia()]
  const desde = Math.min(...porTalla.keys())
  return Array.from({ length: Math.max(...porTalla.keys()) - desde + 1 }, (_, i) => ({
    ...filaVacia(String(desde + i)), indeterminados: porTalla.has(desde + i) ? String(porTalla.get(desde + i)) : ''
  }))
}
const filas = ref(filasGuardadas())
const columnas = [{ clave: 'indeterminados' as const, titulo: 'Ejemplares' }]
const grilla = useTemplateRef<InstanceType<typeof GrillaTallas>>('grilla')
/** Errores de las celdas de la grilla, con la clave `fila-columna`. */
const erroresTalla = ref<Record<string, string>>({})
const errores = ref<Partial<Record<'lance' | 'clasificacion' | 'peso' | 'tallas', string>>>({})

/** Lo escrito en la grilla: ejemplares por talla y las celdas que no se pueden guardar. */
const lectura = computed(() => {
  const conteos = new Map<number, number>()
  const mal: Record<string, string> = {}
  filas.value.forEach((f, i) => {
    const cantidad = f.indeterminados.trim()
    const n = cantidad ? Number(cantidad) : 0
    const t = Number(f.talla.trim())
    if (!Number.isInteger(n) || n < 0) mal[`${i}-indeterminados`] = 'La cantidad de ejemplares es un número entero'
    if (!f.talla.trim()) {
      if (cantidad) mal[`${i}-talla`] = 'Falta la talla de esa cantidad'
    } else if (!Number.isInteger(t) || t < MINIMA || t > MAXIMA) mal[`${i}-talla`] = `Las tallas van de ${MINIMA} a ${MAXIMA} cm, sin decimales`
    else if (conteos.has(t)) mal[`${i}-talla`] = `La talla de ${t} cm está repetida`
    else conteos.set(t, n)
  })
  return { conteos: [...conteos].filter(([, n]) => n > 0).sort((a, b) => a[0] - b[0]), mal }
})
const estado = () => JSON.stringify([lance.value, clasificacion.value, peso.value, filas.value.map((f) => [f.talla, f.indeterminados])])
const inicial = estado()

const total = computed(() => lectura.value.conteos.reduce((s, [, n]) => s + n, 0))
const avisos = computed(() => validarTallasBlock(elegida(clasificacion.value)?.categoria ?? '', lectura.value.conteos.map(([t]) => t)))

const raiz = useTemplateRef<HTMLElement>('raiz')
const enfocar = (campo: string) => nextTick(() => raiz.value?.querySelector<HTMLElement>(`[data-campo="${campo}"]`)?.focus())
onMounted(() => (m ? void grilla.value?.entrar() : void enfocar(lance.value ? 'clasificacion' : 'lanceBlock')))

function cambioClasificacion() {
  const c = elegida(clasificacion.value)
  if (c && !m) peso.value = textoEscalado(c.pesoBlockG, 3)
  delete errores.value.clasificacion
}
function editadoTallas() {
  delete errores.value.tallas
  erroresTalla.value = {}
}
/** Los blocks ya muestreados del mismo lance y clasificación: puede ser otro block, pero se dice para no cargarlo dos veces. */
const cargados = computed(() =>
  m ? [] : (props.lote.muestras ?? []).filter((x: any) => x.origen === 2 && x.lanceId === lance.value && clave(x.mareaProductoId, x.categoria) === clasificacion.value),
)
const descartar = () => confirmar('Hay datos sin guardar. ¿Descartarlos?', { porDefecto: 'cancelar', aceptar: 'Descartar', cancelar: 'Seguir cargando' })
async function cambiarTipo() {
  if (!total.value || (await descartar())) emit('biologica')
}
const ocupado = ref(false)
async function guardar() {
  if (ocupado.value) return
  const c = elegida(clasificacion.value)
  const p = numero(peso.value, 3)
  erroresTalla.value = lectura.value.mal
  const mal = Object.keys(erroresTalla.value)[0]
  errores.value = {
    ...(lance.value ? {} : { lance: 'Elija el lance' }),
    ...(c ? {} : { clasificacion: 'Elija la clasificación del block' }),
    ...(p !== null && p > 0 ? {} : { peso: 'Falta el peso del block' }),
    ...(mal ? { tallas: erroresTalla.value[mal] } : total.value ? {} : { tallas: 'Anote al menos un ejemplar' })
  }
  const primero = Object.keys(errores.value)[0]
  if (primero) sonarError()
  if (primero === 'tallas') {
    const [fila, columna] = mal?.split('-') ?? []
    return void (fila ? grilla.value?.enfocar(Number(fila), columna!) : grilla.value?.entrar())
  }
  if (primero) return void enfocar(primero === 'lance' ? 'lanceBlock' : primero === 'peso' ? 'pesoBlock' : primero)
  const datos = {
    especieId: illexDe(props.catalogos), origen: 2,
    pesoMuestraG: p, mareaProductoId: c!.mareaProductoId, categoria: c!.categoria, unidadTalla: 'cm', modoMedicion: 0, intervaloX10: 10,
    discriminaSexo: false, hayIndeterminados: true, conEstadio: false, cargaPorEjemplares: false, frecuenciasEstadio: [],
    frecuencias: lectura.value.conteos.map(([t, n]) => ({
      tallaX10: t * 10, machos: 0, hembras: 0, indeterminados: n,
      langostinoMachosMaduros: 0, langostinoHembrasMaduras: 0, langostinoHembrasImpregnadas: 0
    }))
  }
  ocupado.value = true
  try {
    await datosMareaService.guardar(props.lote.id, 'imp_muestras', { id: m?.id, contenedorId: lance.value, datos })
    toast.success(m ? 'Muestra actualizada.' : 'Muestra creada.')
    emit('actualizado')
    emit('cerrar')
  } catch (error: any) {
    // El formulario queda abierto con lo cargado
    sonarError()
    toast.error(error.message || 'No se pudo guardar la muestra.')
  } finally {
    ocupado.value = false
  }
}
async function cancelar() {
  // En un alta, elegir lance o clasificación sin anotar nada no es algo que se pierda
  if (estado() !== inicial && (m || total.value) && !(await descartar())) return
  emit('cerrar')
}
</script>

<template>
  <div ref="raiz">
    <Ventana titulo="Muestreo de block" :es-alta="!muestra" ancho="max-w-2xl" :ocupado="ocupado" :solo-lectura="!esPropietario" @guardar="guardar" @cancelar="cancelar">
      <div class="space-y-3">
        <button v-if="!muestra" type="button" class="btn-ghost btn-dense" @click="cambiarTipo">Cargar una muestra biológica</button>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-[13rem_minmax(0,1fr)_9rem]">
          <CampoOpciones v-model="lance" nombre="lanceBlock" etiqueta="Lance" :opciones="opcionesLance" :error="errores.lance"
            @editado="delete errores.lance" />
          <CampoOpciones v-model="clasificacion" nombre="clasificacion" etiqueta="Clasificación" :opciones="opcionesClasificacion"
            :error="errores.clasificacion" @editado="cambioClasificacion" />
          <Campo v-model="peso" nombre="pesoBlock" etiqueta="Peso del block" tipo="numero" sufijo="kg" :maximo="7" :decimales="3" :error="errores.peso"
            @editado="delete errores.peso" />
        </div>
        <p v-if="cargados.length" class="text-sm text-text-muted" role="status" data-ya-cargado>
          Este lance ya tiene {{ cargados.length === 1 ? 'un block muestreado' : `${cargados.length} blocks muestreados` }} de esta clasificación.
          Si este es otro block, siga con la carga.
        </p>
        <GrillaTallas ref="grilla" v-model="filas" :columnas="columnas" :intervalo-x10="10" :maxima-x10="MAXIMA * 10" unidad="cm" sin-total
          :errores="erroresTalla" @editado="editadoTallas" />
        <p class="text-text-muted text-xs">
          Escriba la primera talla (desde {{ MINIMA }} cm) y la cantidad de ejemplares. Enter pasa a la talla siguiente, hasta {{ MAXIMA }} cm.
        </p>
        <p v-if="errores.tallas" class="text-error text-sm" role="alert" data-error-tallas>{{ errores.tallas }}</p>
        <p v-for="a in avisos" :key="a.codigo" class="text-warning text-sm" role="status">{{ a.mensaje }}</p>
      </div>
    </Ventana>
  </div>
</template>
