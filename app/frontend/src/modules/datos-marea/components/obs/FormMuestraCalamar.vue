<template>
  <Ventana :titulo="titulo" :es-alta="!muestra" :ocupado="ocupado" :aviso="aviso" :solo-lectura="!esPropietario" ancho="max-w-7xl" @guardar="guardar" @cancelar="cancelar">
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]" data-muestra-biologica>
        <div class="min-w-0 space-y-3">
          <fieldset class="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 lg:grid-cols-[14rem_14rem_11rem_minmax(0,1fr)]">
            <legend class="eyebrow mb-1">Toma</legend>
            <CampoOpciones v-model="cabecera.lanceId" nombre="lanceId" etiqueta="Lance" :opciones="opcionesLance" :error="errores.lanceId" @editado="cambioLance" />
            <div @focusout="alDejarEspecie">
              <CampoOpciones v-model="cabecera.especieId" nombre="especieId" etiqueta="Especie" :opciones="opcionesEspecie" :error="errores.especieId" />
            </div>
            <CampoFecha v-model="cabecera.fechaToma" nombre="fechaToma" etiqueta="Fecha de la toma" :error="errores.fechaToma" @editado="fechaTocada = !!cabecera.fechaToma" />
            <Campo v-model="cabecera.horaToma" nombre="horaToma" etiqueta="Hora" tipo="hora" :maximo="5" :error="errores.horaToma" />
            <Campo v-model="cabecera.peso" nombre="pesoBalanza" etiqueta="Peso en balanza" tipo="numero" sufijo="kg" :maximo="7" :decimales="3" :error="errores.pesoBalanza" />
            <div class="flex flex-col justify-end gap-1.5 text-sm">
              <label class="flex items-center gap-2" title="La hoja de muestra no la trae: márquelo si la va a registrar">
                <input v-model="registraReplecion" type="checkbox" class="size-4" data-campo="registraReplecion" :disabled="hayReplecion" />
                <span>Registra repleción estomacal</span>
              </label>
              <label class="flex items-center gap-2" title="No pedir glándulas nidamentales ni hectocotilo">
                <input v-model="cabecera.sinMedidasSexuales" type="checkbox" class="size-4" data-campo="sinMedidasSexuales" />
                <span>Sin medidas sexuales</span>
              </label>
              <label class="flex items-center gap-2" title="No pedir el peso de cada ejemplar: se anota el total en «Peso en balanza»">
                <input v-model="sinPesoIndividual" type="checkbox" class="size-4" data-campo="sinPesoIndividual" :disabled="hayPesos || !!e.peso.trim()" />
                <span>Sin peso individual</span>
              </label>
            </div>
          </fieldset>

          <fieldset v-if="poteras" class="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
            <legend class="eyebrow mb-1">Profundidades del lance</legend>
            <Campo v-model="cabecera.fondo" nombre="fondo" etiqueta="Del fondo" tipo="numero" sufijo="m" :maximo="6" :decimales="1" :error="errores.fondo" />
            <Campo v-model="cabecera.lineas" nombre="lineas" etiqueta="De las líneas" tipo="numero" sufijo="m" :maximo="6" :decimales="1" :error="errores.lineas" />
          </fieldset>

          <div data-ficha-ejemplar>
            <p class="eyebrow mb-1" data-nro-ejemplar>
              Ejemplar {{ nroActual }}<template v-if="corrigiendo !== null"> · corrigiendo (Esc vuelve al nuevo)</template>
            </p>
            <div class="border-border max-h-[22rem] overflow-auto rounded-lg border">
              <table class="data-table w-full table-fixed max-sm:min-w-[36rem]">
                <thead class="bg-surface sticky top-0 z-10">
                  <tr>
                    <th class="w-12">Nº</th>
                    <th v-for="c in columnas" :key="c" :title="ETIQUETAS[c]">{{ TITULOS[c] }}</th>
                    <th class="w-10" /><th class="w-12"><span class="sr-only">Quitar</span></th>
                  </tr>
                </thead>
                <tbody data-ejemplares>
                  <tr v-for="i in lista.length + 1" :key="i" :data-ejemplar="i - 1" class="cursor-text"
                    :aria-selected="i - 1 === marcada" :class="{ '[&>td]:bg-primary/20 [&>td]:font-semibold': i - 1 === marcada }"
                    @click="cargarParaCorregir(i - 1, (($event.target as HTMLElement).closest('td')?.dataset.col as CampoEjemplar) || 'largo')">
                    <td class="text-text-muted font-mono">{{ i }}</td>
                    <td v-for="c in columnas" :key="c" :data-col="c" class="font-mono" :class="{ 'py-0.5!': i - 1 === (corrigiendo ?? lista.length) }">
                      <template v-if="i - 1 === (corrigiendo ?? lista.length)">
                        <input v-if="visibles.includes(c)" :value="e[c]" class="input input-dense input-num scroll-mt-12 scroll-mb-4 w-full" :class="{ 'input-error': errores[c] }"
                          :data-campo="c" :aria-label="`${ETIQUETAS[c]}, ejemplar ${i}`" :aria-invalid="!!errores[c]" inputmode="decimal" :maxlength="c === 'peso' ? 6 : 3" autocomplete="off"
                          @click.stop @focus="entrarEnCelda($event, c)" @blur="salirDeCelda" @mousedown="resguardo = false" @beforeinput="antesDeEscribir($event, c)"
                          @input="escribirCelda($event, c)" @keydown="teclaDeCelda($event, c)" />
                        <span v-else class="text-text-muted">—</span>
                      </template>
                      <template v-else>{{ lista[i - 1] ? celda(lista[i - 1]!, c) : '' }}</template>
                    </td>
                    <td class="text-warning" :title="avisos[i - 1] || undefined" :data-aviso="i <= lista.length || undefined">{{ avisos[i - 1] ? '⚠' : '' }}</td>
                    <td class="py-0!">
                      <button v-if="i <= lista.length" type="button" class="text-text-muted hover:text-error grid size-7 place-items-center rounded-md" tabindex="-1" :title="`Quitar el ejemplar ${i} (Ctrl+Supr el elegido)`"
                        :aria-label="`Quitar el ejemplar ${i}`" data-quitar @click.stop="quitar(i - 1)"><Trash2 class="size-4" aria-hidden="true" /></button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="errorDeRenglon" class="text-error mt-1 text-xs" role="alert">{{ errorDeRenglon }}</p>
            <p class="text-text-muted mt-1 text-xs">
              Sexo: 1 macho, 2 hembra, 3 indeterminado (sin estadío).<template v-if="sexo !== '3'"> Estadío de 1 a {{ maximoEstadio }}.</template>
              <template v-if="registraReplecion"> Repleción: {{ repleciones.map((r) => `${r.codigo} ${r.texto.toLowerCase()}`).join(', ') }}.</template>
              <template v-if="conHectocotilo"> Hectocotilización: <span class="text-text font-mono" data-pct>{{ pct }}</span>.</template>
             
              Enter en el último dato guarda el renglón y pasa al siguiente. Esc deshace lo escrito en la celda.
            </p>
          </div>

          <div class="flex items-center gap-2 text-sm">
            <button type="button" class="btn-secondary btn-dense" data-agregar-ejemplar @click="nuevoEjemplar">Agregar ejemplar (Ins)</button>
            <span class="text-text-muted ml-auto text-xs">Flechas o clic: ir a otro renglón</span>
          </div>

          <Campo v-model="cabecera.comentarios" nombre="comentarios" etiqueta="Comentarios" :maximo="500" />
        </div>

        <aside class="bg-surface-muted flex flex-col self-start rounded-lg p-4 text-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-11rem)]" aria-label="Resumen y validación">
          <p class="eyebrow mb-3">Resumen</p>
          <dl class="grid grid-cols-2 gap-2" data-resumen-muestra>
            <div class="col-span-2"><dt class="field-label">Ejemplares</dt><dd class="font-mono">{{ lista.length }} de {{ EJEMPLARES_POR_MUESTRA }}</dd></div>
            <div class="col-span-2"><dt class="field-label">Por sexo</dt>
              <dd class="font-mono">{{ resumen.machos }} M · {{ resumen.hembras }} H<template v-if="resumen.indeterminados"> · {{ resumen.indeterminados }} I</template></dd>
            </div>
            <div class="col-span-2"><dt class="field-label">Largos de manto</dt><dd class="font-mono">{{ resumen.rango }}</dd></div>
            <div class="col-span-2"><dt class="field-label">Suma de los pesos</dt><dd class="font-mono">{{ resumen.peso }} kg</dd></div>
          </dl>
          <template v-if="resumen.pesoG">
            <p v-if="sumaEnUso" class="text-success mt-1.5 flex items-center gap-1.5 text-xs" data-suma-en-uso>
              <Check class="size-3.5" aria-hidden="true" />Es el peso de la muestra
            </p>
            <button v-else type="button" class="btn-secondary btn-dense mt-1.5 gap-1.5 self-start text-xs" data-usar-suma @click="usarSuma">
              <CornerLeftUp class="size-3.5" aria-hidden="true" />Usar como peso de la muestra
            </button>
          </template>
          <label class="mt-3 flex items-center gap-2 text-xs">
            <input v-model="controlLargoPeso" type="checkbox" class="size-4" data-campo="controlLargoPeso" />
            <span>Controlar largo-peso</span>
          </label>
          <div class="border-border mt-3 flex min-h-0 flex-1 flex-col border-t pt-3">
            <PanelValidacion :hallazgos="hallazgos" registro="la muestra" @ir="irA" />
          </div>
        </aside>
      </div>
    </Ventana>
</template>

<script setup lang="ts">
// Muestra biológica de calamar de un arrastrero, como en OBS 2027: los datos de la toma y, en una grilla, un renglón por
// ejemplar. Cada renglón se valida al salir de él (Enter en su último dato, flechas, clic) y con un error el cursor no se
// mueve. A la base se guarda recién con «Aceptar».
import {
  EJEMPLARES_POR_MUESTRA, esCalamar, estadioMaximo, fechaDeLaToma, frecuenciasDeEjemplares, hectocotilizacionPct, replecionesDe, validarEjemplar,
  validarEjemplarCalamar, validarEsfuerzoPotera, validarMuestraCalamar, validarToma, type Hallazgo
} from '../../domain'
import { Check, CornerLeftUp, Trash2 } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'
import { watch } from 'vue'
import { toast } from 'vue-sonner'
import Campo from '../../obs-ui/Campo.vue'
import CampoFecha from '../../obs-ui/CampoFecha.vue'
import CampoOpciones from '../../obs-ui/CampoOpciones.vue'
import { catalogos, usarCatalogos } from '../../obs-ui/catalogos'
import { confirmar, dialogo } from '../../obs-ui/dialogos'
import { fecha as textoFecha } from '../../obs-ui/formato'
import { campoDeLaVentana } from '../../obs-ui/ir'
import { hora, numero, textoEntero, textoEscalado, textoHora, textoKg } from '../../obs-ui/lance'
import { ejemplaresDeMuestra, lancesDe, paraGuardar } from '../../obs-ui/lote-muestras'
import PanelValidacion from '../../obs-ui/PanelValidacion.vue'
import { sonarError } from '../../obs-ui/sonido'
import type { EjemplarEntrada } from '../../obs-ui/tipos'
import Ventana from '../../obs-ui/Ventana.vue'
import { relacionesDeControl, useControlLargoPeso } from '../../obs-ui/largoPeso'
import datosMareaService from '../../services/datos-marea.service'
import { fmtFecha } from '../../types/correccion.types'

const props = defineProps<{
  lote: any
  catalogos: any
  /** La fila del lote; sin ella, es un alta */
  muestra: any | null
  lanceInicialId?: string | null
  especieId?: string | null
  esPropietario: boolean
  campoInicial?: string | null
  registroInicial?: string | null
}>()
const emit = defineEmits<{ cerrar: []; actualizado: []; otraEspecie: [lanceId: string, especieId: string] }>()

usarCatalogos(props.catalogos)
const lances = lancesDe(props.lote)
const ejemplaresGuardados: EjemplarEntrada[] = props.muestra ? ejemplaresDeMuestra(props.lote, props.muestra.id) : []

const ILLEX = '5702150101'
const calamares = catalogos.value.especies.filter((e) => esCalamar(e.codigoInidep))
const opcionesLance = [
  { valor: '', texto: '—' },
  ...lances.map((l) => ({ valor: l.id, texto: `Lance ${l.nroLance} · ${textoFecha(l.fecha)}`, clave: String(l.nroLance) }))
]
const lanceDe = (id: string) => lances.find((l) => l.id === id)

const inicial = props.muestra
const lanceInicial: string = inicial?.lanceId ?? props.lanceInicialId ?? ''
/** Calamar de poteras: la hoja de la muestra trae también las profundidades, que son del lance. */
const poteras = props.lote.mareaDatos?.tipoArte === 'poteras'
const profundidadesDe = (id: string) => ({
  fondo: textoEscalado((lanceDe(id) as any)?.profundidadIniX10, 1),
  lineas: textoEscalado((lanceDe(id) as any)?.potera?.profundidadLineaX10, 1)
})
const profundidad = (texto: string) => numero(texto, 1)
/** La fecha de la toma sale de la hora (pasada la medianoche es del día siguiente), hasta que se la escriba. */
const fechaPropuesta = (id: string, texto = '') => {
  const l = lanceDe(id)
  const t = hora(texto)
  return !l ? '' : t === null || Number.isNaN(t) ? l.fecha : fechaDeLaToma(l, t)
}
const fechaTocada = ref(!!props.muestra?.fechaToma)
const cabecera = reactive({
  lanceId: lanceInicial,
  especieId: inicial?.especieId ?? props.especieId ?? calamares.find((e) => e.codigoInidep === ILLEX)?.id ?? calamares[0]?.id ?? '',
  fechaToma: (fmtFecha(inicial?.fechaToma) || fechaPropuesta(lanceInicial)) as string,
  horaToma: textoHora(inicial?.horaToma ?? null),
  peso: textoEscalado(inicial?.pesoMuestraG, 3),
  sinMedidasSexuales: inicial?.sinMedidasSexuales ?? false,
  comentarios: (inicial?.comentarios ?? '') as string,
  ...profundidadesDe(lanceInicial)
})
/** Las profundidades como están en el lance: solo se escriben si se cambian. */
let profundidadesGuardadas = JSON.stringify(profundidadesDe(lanceInicial))
const codigoEspecie = computed(() => calamares.find((e) => e.id === cabecera.especieId)?.codigoInidep)
const controlLargoPeso = useControlLargoPeso(() => props.lote, () => emit('actualizado'))
const relaciones = computed(() => (controlLargoPeso.value ? relacionesDeControl(props.lote, cabecera.especieId) : []))
let cabeceraGuardada = JSON.stringify(cabecera)
const lista = shallowRef<EjemplarEntrada[]>([...ejemplaresGuardados])
const listaGuardada = JSON.stringify(lista.value)
const hayCambios = () => JSON.stringify(cabecera) !== cabeceraGuardada || JSON.stringify(lista.value) !== listaGuardada

// ── En un arrastrero, mientras no haya ejemplares se puede volver a otra especie de la captura ──
const puedeCambiarDeEspecie = !poteras && !props.muestra
const opcionesEspecie = computed(() => {
  const capturadas = puedeCambiarDeEspecie && !lista.value.length ? (lanceDe(cabecera.lanceId)?.capturas ?? []) : []
  const otras = catalogos.value.especies.filter((e) => !esCalamar(e.codigoInidep) && capturadas.some((c) => c.especieId === e.id))
  return [...calamares, ...otras].map((e: any) => ({ valor: e.id, texto: e.nombreCientifico ? `${e.nombreVulgar} (${e.nombreCientifico})` : e.nombreVulgar }))
})
/** Se cambia al salir del campo, no al elegir: tecleando el nombre, la primera letra ya elige una especie. */
async function alDejarEspecie(ev: FocusEvent) {
  const id = cabecera.especieId
  if (!puedeCambiarDeEspecie || calamares.some((e) => e.id === id)) return
  if ((ev.currentTarget as HTMLElement).contains(ev.relatedTarget as Node | null)) return
  if ((sinConfirmar() || cabecera.peso || cabecera.comentarios) && !(await descartar('Hay datos sin guardar. ¿Descartarlos?'))) {
    cabecera.especieId = calamares.find((e) => e.codigoInidep === ILLEX)?.id ?? ''
    return
  }
  emit('otraEspecie', cabecera.lanceId, id)
}

// ── El ejemplar que se está cargando ─────────────────────────────────────────
const CAMPOS = ['largo', 'peso', 'sexo', 'estadio', 'replecion', 'nidamental', 'hectoTotal', 'hectoSin'] as const
type CampoEjemplar = (typeof CAMPOS)[number]
const vacio = () => Object.fromEntries(CAMPOS.map((c) => [c, ''])) as Record<CampoEjemplar, string>
const e = reactive(vacio())
/** Posición en la lista del que se corrige; null: uno nuevo. */
const corrigiendo = ref<number | null>(null)
const nroActual = computed(() => (corrigiendo.value ?? lista.value.length) + 1)

/** La hoja de papel no trae repleción: solo se pide si se marca, o si la muestra ya la tiene (que no quede escondida). */
const hayReplecion = computed(() => lista.value.some((x) => x.replecionGastrica != null))
const registraReplecion = ref(hayReplecion.value)

/**
 * En un arrastrero se puede muestrear sin pesar cada ejemplar (tipo 3 del protocolo). No se guarda: una muestra con
 * ejemplares y sin ningún peso abre marcada, y con algún peso cargado no se puede marcar (que no quede escondido).
 */
const hayPesos = computed(() => lista.value.some((x) => x.pesoTotalGX10 != null))
const sinPesoIndividual = ref(lista.value.length > 0 && !hayPesos.value)

const sexo = computed(() => e.sexo.trim())
const conNidamental = computed(() => !cabecera.sinMedidasSexuales && sexo.value === '2')
const conHectocotilo = computed(() => !cabecera.sinMedidasSexuales && sexo.value === '1')
const visibles = computed<CampoEjemplar[]>(() => [
  'largo',
  ...(sinPesoIndividual.value ? [] : (['peso'] as const)),
  'sexo',
  // Al indeterminado no se le pide estadío
  ...(sexo.value === '3' ? [] : (['estadio'] as const)),
  ...(registraReplecion.value ? (['replecion'] as const) : []),
  ...(conNidamental.value ? (['nidamental'] as const) : []),
  ...(conHectocotilo.value ? (['hectoTotal', 'hectoSin'] as const) : [])
])
const maximoEstadio = computed(() => estadioMaximo(codigoEspecie.value, sexo.value === '1' ? 1 : sexo.value === '2' ? 2 : null))
const repleciones = computed(() => replecionesDe(codigoEspecie.value))

/** De lo escrito al ejemplar; los campos que no corresponden al sexo no se llevan. */
function leerEjemplar(): { ejemplar: EjemplarEntrada; invalidos: Hallazgo[] } {
  const invalidos: Hallazgo[] = []
  const num = (campo: CampoEjemplar, decimales = 0) => {
    if (!visibles.value.includes(campo)) return null
    const v = numero(e[campo], decimales)
    if (v !== null && (Number.isNaN(v) || v <= 0 && campo !== 'replecion')) {
      invalidos.push({ codigo: 'BR-GEN-010', nivel: 'error', mensaje: `Ejemplar ${nroActual.value}: hay un número que no es válido`, campo })
      return null
    }
    return v
  }
  const anterior = corrigiendo.value === null ? null : lista.value[corrigiendo.value]!
  return {
    invalidos,
    ejemplar: {
      // Lo que esta pantalla no pide (cargado por importación) se conserva
      largoEstandarMm: null, pesoGonadaGX10: null, pesoHigadoGX10: null, pesoEvisceradoGX10: null, comentarios: null, contenido: [],
      ...anterior,
      largoTotalMm: num('largo'),
      pesoTotalGX10: num('peso', 1),
      sexo: num('sexo'),
      estadio: num('estadio'),
      replecionGastrica: num('replecion'),
      nidamentalMm: num('nidamental'),
      hectocotiloTotalMm: num('hectoTotal'),
      hectocotiloSinVentosasMm: num('hectoSin')
    }
  }
}

/** Dónde se marca cada hallazgo de un ejemplar. */
const CAMPO_DE: Record<string, CampoEjemplar> = {
  largoTotalMm: 'largo', pesoTotalGX10: 'peso', sexo: 'sexo', estadio: 'estadio', replecionGastrica: 'replecion', nidamentalMm: 'nidamental',
  hectocotiloTotalMm: 'hectoTotal', hectocotiloSinVentosasMm: 'hectoSin'
}
const revisarEjemplar = (x: EjemplarEntrada, n: number): Hallazgo[] => [
  ...validarEjemplarCalamar({ ...x, nroEjemplar: n }, { sinMedidasSexuales: cabecera.sinMedidasSexuales }),
  ...validarEjemplar({ ...x, nroEjemplar: n }, { codigoEspecie: codigoEspecie.value, relaciones: relaciones.value })
]

const errores = ref<Partial<Record<string, string>>>({})
const aviso = ref('')

function enfocar(campo: string) {
  void nextTick(() => {
    const el = campoDeLaVentana(campo)
    el?.focus()
    if (el instanceof HTMLInputElement && el.type === 'text') el.select()
  })
}
const ventana = () => [...document.querySelectorAll('form[role=dialog]')].at(-1)
/** Deja a la vista la fila de un ejemplar, desplazando la lista (y el formulario, si la lista queda abajo). */
const mostrarFila = (i: number) => void nextTick(() => ventana()?.querySelector(`[data-ejemplar="${i}"]`)?.scrollIntoView({ block: 'nearest' }))

// ── Guardado ─────────────────────────────────────────────────────────────────
function problemasDeCabecera(): { campo: string; mensaje: string }[] {
  const h: { campo: string; mensaje: string }[] = []
  if (!cabecera.lanceId) h.push({ campo: 'lanceId', mensaje: 'Elija el lance de la muestra' })
  if (!cabecera.especieId) h.push({ campo: 'especieId', mensaje: 'Elija la especie' })
  if (!cabecera.fechaToma) h.push({ campo: 'fechaToma', mensaje: 'Falta la fecha de la toma' })
  const t = hora(cabecera.horaToma)
  if (t === null || Number.isNaN(t)) h.push({ campo: 'horaToma', mensaje: 'Falta la hora de la toma (HH:MM)' })
  const p = numero(cabecera.peso, 3)
  if (p !== null && !(p > 0)) h.push({ campo: 'pesoBalanza', mensaje: 'El peso de la muestra no es válido' })
  const l = lanceDe(cabecera.lanceId)
  if (l && t !== null && !Number.isNaN(t))
    for (const x of validarToma(l, cabecera.fechaToma, t, poteras)) if (x.nivel === 'error') h.push({ campo: 'horaToma', mensaje: x.mensaje })
  if (poteras) {
    for (const campo of ['fondo', 'lineas'] as const) {
      const v = profundidad(cabecera[campo])
      if (v !== null && !(v >= 0)) h.push({ campo, mensaje: 'La profundidad no es válida' })
    }
  }
  return h
}
function mostrarProblemas(h: { campo: string; mensaje: string }[]): boolean {
  errores.value = Object.fromEntries(h.map((x) => [x.campo, x.mensaje]))
  if (h[0]) {
    sonarError()
    aviso.value = ''
    enfocar(h[0].campo)
  }
  return !!h.length
}

/** La muestra como la guarda SIGMA: las tallas y los estadíos salen de los ejemplares (BR-MUE-013). */
function datos(ejemplares: EjemplarEntrada[]) {
  const medicion = {
    unidadTalla: 'mm' as const, modoMedicion: (props.muestra?.modoMedicion ?? 0) as 0 | 1, intervaloX10: (props.muestra?.intervaloX10 ?? 100) as number,
    discriminaSexo: true, conEstadio: true
  }
  const r = frecuenciasDeEjemplares(ejemplares, medicion)
  return {
    ...medicion,
    especieId: cabecera.especieId, origen: 0, pesoMuestraG: numero(cabecera.peso, 3), cargaPorEjemplares: true,
    hayIndeterminados: r.hayIndeterminados, comentarios: cabecera.comentarios.trim() || null,
    fechaToma: cabecera.fechaToma, horaToma: hora(cabecera.horaToma), sinMedidasSexuales: cabecera.sinMedidasSexuales,
    frecuencias: r.frecuencias, frecuenciasEstadio: r.estadios,
    ejemplares: paraGuardar(ejemplares)
  }
}

function limpiarEjemplar() {
  Object.assign(e, vacio())
  corrigiendo.value = null
}

/** Valida el renglón en el que se está y lo pasa a la muestra; false si tiene un error. Deja activo el renglón nuevo. */
function confirmarRenglon(): boolean {
  if (mostrarProblemas(problemasDeCabecera())) return false
  const { ejemplar, invalidos } = leerEjemplar()
  const n = nroActual.value
  const graves = [...invalidos, ...revisarEjemplar(ejemplar, n)].filter((h) => h.nivel === 'error')
  if (mostrarProblemas(graves.map((h) => ({ campo: CAMPO_DE[h.campo ?? ''] ?? h.campo ?? 'largo', mensaje: h.mensaje })))) return false
  const corregido = corrigiendo.value !== null
  lista.value = corregido ? lista.value.with(corrigiendo.value!, ejemplar) : [...lista.value, ejemplar]
  limpiarEjemplar()
  aviso.value = `Ejemplar ${n} ${corregido ? 'corregido' : 'agregado'}.`
  return true
}
/** Confirma lo escrito y queda en el renglón nuevo. */
function agregar() {
  if (!confirmarRenglon()) return
  enfocar('largo')
  mostrarFila(lista.value.length)
}

/** El ejemplar elegido, como estaba al cargarlo: para saber si tiene cambios sin confirmar. */
let original = ''
/** Hay algo escrito en la ficha que todavía no pasó a la lista. */
const sinConfirmar = () => (corrigiendo.value === null ? CAMPOS.some((c) => e[c].trim()) : JSON.stringify(e) !== original)
/** Antes de dejar un renglón, lo que tenga escrito pasa a la lista; false si tiene un error. */
const cerrarRenglon = () => !sinConfirmar() || confirmarRenglon()
/** Pone en los campos el renglón `i` (el que sigue al último es el nuevo, en blanco). */
function cargarRenglon(i: number) {
  if (i < 0 || i >= lista.value.length) {
    limpiarEjemplar()
  } else {
    const x = lista.value[i]!
    Object.assign(e, {
      largo: textoEntero(x.largoTotalMm), peso: textoEscalado(x.pesoTotalGX10, 1), sexo: textoEntero(x.sexo), estadio: textoEntero(x.estadio),
      replecion: textoEntero(x.replecionGastrica), nidamental: textoEntero(x.nidamentalMm), hectoTotal: textoEntero(x.hectocotiloTotalMm),
      hectoSin: textoEntero(x.hectocotiloSinVentosasMm)
    })
    corrigiendo.value = i
    original = JSON.stringify(e)
  }
  errores.value = {}
  aviso.value = ''
}
/**
 * Se llegó al renglón con Enter, desde el anterior: quien teclea mirando el papel puede creer que está en uno nuevo.
 * Antes de cambiar un dato ya cargado se pregunta; con las flechas o el ratón se llega a propósito y no.
 */
const resguardo = ref(false)
/** Va al renglón `i` (negativo o pasado el último: el nuevo), con el cursor en `campo` si le corresponde. */
function cargarParaCorregir(i: number, campo: CampoEjemplar = 'largo') {
  const destino = i < 0 || i > lista.value.length ? lista.value.length : i
  if (destino !== (corrigiendo.value ?? lista.value.length)) {
    if (!cerrarRenglon()) return
    cargarRenglon(i < 0 ? lista.value.length : destino)
  }
  resguardo.value = false
  void nextTick(() => {
    enfocar(visibles.value.includes(campo) ? campo : 'largo')
    mostrarFila(corrigiendo.value ?? lista.value.length)
  })
}
/** Enter: al dato siguiente y, desde el último, al renglón siguiente. */
function avanzarEnRenglon(campo: CampoEjemplar) {
  const proximo = visibles.value[visibles.value.indexOf(campo) + 1]
  if (proximo) return enfocar(proximo)
  const i = corrigiendo.value
  if (i === null) return agregar()
  if (!cerrarRenglon()) return
  cargarRenglon(i + 1)
  // Al renglón nuevo no hay nada que cuidar
  resguardo.value = i + 1 < lista.value.length
  enfocar('largo')
  mostrarFila(i + 1)
}
function teclaDeCelda(ev: KeyboardEvent, campo: CampoEjemplar) {
  if (ev.ctrlKey || ev.altKey || ev.metaKey) return
  const fila = corrigiendo.value ?? lista.value.length
  const horizontal = ev.key === 'ArrowLeft' || ev.key === 'ArrowRight'
  if (horizontal) {
    // Dentro del texto la flecha mueve el cursor; recién en el extremo cambia de celda
    const el = ev.target as HTMLInputElement
    const todo = el.selectionStart === 0 && el.selectionEnd === el.value.length
    const borde = ev.key === 'ArrowLeft' ? el.selectionStart === 0 && el.selectionEnd === 0 : el.selectionStart === el.value.length
    if (!todo && !borde) return ev.stopPropagation()
  }
  if (ev.key !== 'Enter' && ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown' && !horizontal) return
  ev.preventDefault()
  ev.stopPropagation()
  if (ev.key === 'Enter') return avanzarEnRenglon(campo)
  resguardo.value = false
  if (horizontal) {
    const vecino = visibles.value[visibles.value.indexOf(campo) + (ev.key === 'ArrowLeft' ? -1 : 1)]
    if (vecino) enfocar(vecino)
    return
  }
  const destino = fila + (ev.key === 'ArrowUp' ? -1 : 1)
  if (destino >= 0 && destino <= lista.value.length) cargarParaCorregir(destino, campo)
}
/** La celda en la que está el cursor y lo que tenía al entrar: es a lo que vuelve con Esc. */
let entrada: { celda: EventTarget; valor: string } | null = null
function entrarEnCelda(ev: FocusEvent, campo: CampoEjemplar) {
  const celda = ev.target as HTMLInputElement
  celda.select()
  // Volver a la ventana desde otro programa no es entrar de nuevo
  if (entrada?.celda !== celda) entrada = { celda, valor: e[campo] }
}
function salirDeCelda(ev: FocusEvent) {
  if (document.activeElement !== ev.target) entrada = null
}
/** Esc con la celda cambiada y sin haber salido de ella: deshace solo eso. */
function restaurarCelda(celda: EventTarget | null): boolean {
  const campo = (celda as HTMLElement | null)?.dataset.campo as CampoEjemplar
  if (!entrada || entrada.celda !== celda || e[campo] === entrada.valor) return false
  e[campo] = entrada.valor
  delete errores.value[campo]
  void nextTick(() => (celda as HTMLInputElement).select())
  return true
}
/** Lo tecleado sobre un renglón al que se llegó con Enter no se escribe sin preguntar. */
async function antesDeEscribir(ev: Event, campo: CampoEjemplar) {
  if (!resguardo.value) return
  ev.preventDefault()
  sonarError()
  const i = corrigiendo.value!
  const modificar = await confirmar(`El ejemplar ${i + 1} ya tiene datos. Para cargar uno nuevo, vaya al renglón en blanco.`, {
    titulo: 'Sobrescribir', porDefecto: 'cancelar', aceptar: 'Modificar este', cancelar: 'Ir al renglón nuevo'
  })
  if (modificar) {
    resguardo.value = false
    enfocar(campo)
  } else cargarParaCorregir(-1)
}
function escribirCelda(ev: Event, campo: CampoEjemplar) {
  const el = ev.target as HTMLInputElement
  // Solo cifras; el peso admite un decimal
  const limpio = campo === 'peso' ? (/^\d*(?:[.,]\d?)?/.exec(el.value.replace(/[^\d.,]/g, ''))?.[0] ?? '') : el.value.replace(/\D/g, '')
  if (limpio !== el.value) el.value = limpio
  e[campo] = limpio
  delete errores.value[campo]
  aviso.value = ''
}
/** El mensaje del primer dato del renglón que está mal. */
const errorDeRenglon = computed(() => CAMPOS.map((c) => errores.value[c]).find(Boolean))

/** Las columnas de la grilla: la repleción solo si se registra. */
const columnas = computed(() => CAMPOS.filter((c) => c !== 'replecion' || registraReplecion.value))
const TITULOS: Record<CampoEjemplar, string> = {
  largo: 'LM mm', peso: 'Peso g', sexo: 'Sexo', estadio: 'Est.', replecion: 'Repl.', nidamental: 'Nidam.', hectoTotal: 'Hecto.', hectoSin: 'Sin vent.'
}
/** Lo que se ve en un renglón que no se está cargando; «—», lo que a su sexo no se le pide. */
function celda(x: EjemplarEntrada, c: CampoEjemplar): string {
  const v = {
    largo: x.largoTotalMm, peso: textoEscalado(x.pesoTotalGX10, 1), sexo: x.sexo, estadio: x.estadio, replecion: x.replecionGastrica,
    nidamental: x.nidamentalMm, hectoTotal: x.hectocotiloTotalMm, hectoSin: x.hectocotiloSinVentosasMm
  }[c]
  if (v != null && v !== '') return String(v)
  const noCorresponde = (c === 'estadio' && x.sexo === 3) || (c === 'nidamental' && x.sexo !== 2) || (c.startsWith('hecto') && x.sexo !== 1)
  return noCorresponde ? '—' : ''
}

/** El botón «Agregar ejemplar»: confirma lo escrito o deja la ficha lista para el siguiente. */
function nuevoEjemplar() {
  if (sinConfirmar()) return agregar()
  cargarParaCorregir(-1)
}

async function quitar(i = corrigiendo.value) {
  if (i === null || !props.esPropietario) return
  if (lista.value.length === 1) {
    aviso.value = ''
    sonarError()
    errores.value = { largo: 'La muestra no puede quedar sin ejemplares: para quitarla, elimine la muestra' }
    return
  }
  if (await confirmar(`¿Quitar el ejemplar ${i + 1}? Los siguientes se renumeran.`, { porDefecto: 'cancelar' })) {
    lista.value = lista.value.toSpliced(i, 1)
    if (corrigiendo.value === i) limpiarEjemplar()
    else if (corrigiendo.value !== null && corrigiendo.value > i) corrigiendo.value--
  }
  enfocar('largo')
}

const ocupado = ref(false)
/** Aceptar: recién acá va todo a la base. */
async function guardar() {
  if (ocupado.value || !props.esPropietario) return
  if (sinConfirmar()) {
    agregar()
    return
  }
  if (!lista.value.length) {
    if (!mostrarProblemas(problemasDeCabecera())) mostrarProblemas([{ campo: 'largo', mensaje: 'Cargue al menos un ejemplar' }])
    return
  }
  if (mostrarProblemas(problemasDeCabecera())) return
  if (!hayCambios()) return emit('cerrar')
  ocupado.value = true
  try {
    await datosMareaService.guardar(props.lote.id, 'imp_muestras', { id: props.muestra?.id, contenedorId: cabecera.lanceId, datos: datos(lista.value) })
    const { fondo, lineas } = cabecera
    if (poteras && JSON.stringify({ fondo, lineas }) !== profundidadesGuardadas) {
      await datosMareaService.guardar(props.lote.id, 'imp_lances', {
        id: cabecera.lanceId,
        datos: { profundidadIniX10: profundidad(fondo), potera: { profundidadLineaX10: profundidad(lineas) } }
      })
    }
    toast.success(props.muestra ? 'Muestra actualizada.' : 'Muestra creada.')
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
  if (ocupado.value) return
  if (props.esPropietario && (sinConfirmar() || hayCambios())) {
    if (!(await descartar(`Hay datos sin guardar. ¿Descartarlos? ${props.muestra ? 'La muestra queda como estaba.' : 'La muestra no se va a guardar.'}`))) return
  }
  emit('cerrar')
}
const descartar = (mensaje: string) => confirmar(mensaje, { porDefecto: 'cancelar', aceptar: 'Descartar', cancelar: 'Seguir cargando' })
/** Esc en la grilla, corrigiendo o con el renglón nuevo a medio cargar: se abandona sin cerrar la ventana. */
async function dejarCorreccion() {
  if (sinConfirmar() && !(await descartar(`El ejemplar ${nroActual.value} tiene cambios sin guardar. ¿Descartarlos?`)))
    return enfocar('largo')
  limpiarEjemplar()
  errores.value = {}
  cargarParaCorregir(-1)
}

/** En la ventana (dibujada en <body>) y antes que ella, para que Esc deshaga lo escrito sin cerrarla. */
function teclas(ev: KeyboardEvent) {
  if (dialogo.value || !(ev.target as HTMLElement).closest?.('[data-muestra-biologica]')) return
  const enEjemplares = !!(ev.target as HTMLElement).closest('[data-ficha-ejemplar], [data-ejemplares]')
  if (ev.key === 'Escape' && restaurarCelda(ev.target)) {
    ev.preventDefault()
    ev.stopPropagation()
  } else if (ev.key === 'Escape' && (corrigiendo.value !== null || sinConfirmar()) && enEjemplares) {
    ev.preventDefault()
    ev.stopPropagation()
    void dejarCorreccion()
  } else if (ev.key === 'Insert') {
    ev.preventDefault()
    nuevoEjemplar()
  } else if (ev.key === 'PageUp' || ev.key === 'PageDown') {
    ev.preventDefault()
    if (lista.value.length) cargarParaCorregir(Math.max(0, (corrigiendo.value ?? lista.value.length) + (ev.key === 'PageUp' ? -1 : 1)))
  } else if (ev.key === 'Delete' && ev.ctrlKey) {
    ev.preventDefault()
    void quitar()
  }
}
// ── Validación y resumen ─────────────────────────────────────────────────────
const hallazgos = computed(() => {
  const escrito = CAMPOS.some((c) => e[c].trim()) ? leerEjemplar() : null
  const todos = [
    ...(escrito ? [...escrito.invalidos, ...revisarEjemplar(escrito.ejemplar, nroActual.value)] : []),
    ...lista.value.flatMap((x, i) => (i === corrigiendo.value ? [] : revisarEjemplar(x, i + 1))),
    ...(lista.value.length ? validarMuestraCalamar(lista.value, numero(cabecera.peso, 3)) : [])
  ]
  return todos.map((h) => ({ nivel: h.nivel, mensaje: h.mensaje, campo: h.mensaje }))
})
/** Desde la validación se va al ejemplar nombrado. */
function irA(mensaje: string) {
  const n = /^Ejemplar (\d+)/.exec(mensaje)?.[1]
  if (n) cargarParaCorregir(Number(n) - 1)
}
/** Por fila, lo que hay que revisar de ese ejemplar: se muestra al pasar el ratón sobre el aviso. */
const avisos = computed(() => lista.value.map((x, i) => revisarEjemplar(x, i + 1).map((h) => h.mensaje).join('\n')))
const resumen = computed(() => {
  const l = lista.value
  const largos = l.flatMap((x) => (x.largoTotalMm == null ? [] : [x.largoTotalMm]))
  return {
    machos: l.filter((x) => x.sexo === 1).length,
    hembras: l.filter((x) => x.sexo === 2).length,
    indeterminados: l.filter((x) => x.sexo === 3).length,
    rango: largos.length ? `${Math.min(...largos)}–${Math.max(...largos)} mm` : '—',
    pesoG: sumaG.value,
    peso: textoKg(sumaG.value)
  }
})
const sumaG = computed(() => Math.round(lista.value.reduce((s, x) => s + (x.pesoTotalGX10 ?? 0), 0) / 10))
/** La suma ya está puesta como peso de la muestra. */
const sumaEnUso = computed(() => numero(cabecera.peso, 3) === sumaG.value)
function usarSuma() {
  cabecera.peso = textoEscalado(sumaG.value, 3)
}
const pct = computed(() => {
  const v = hectocotilizacionPct(leerEjemplar().ejemplar)
  return v === null ? '—' : `${v} %`
})

/** Fila marcada: la que se corrige. */
const marcada = computed(() => corrigiendo.value)
/** Desde la validación de la marea: el ejemplar y el dato señalados, o el dato de la toma. */
function irAlInicio() {
  const i = ejemplaresGuardados.findIndex((x) => x.id === props.registroInicial)
  if (i >= 0) return cargarParaCorregir(i, CAMPO_DE[props.campoInicial ?? ''] ?? 'largo')
  const campo = props.campoInicial === 'pesoMuestraG' ? 'pesoBalanza' : props.campoInicial
  enfocar(campo && campoDeLaVentana(campo) ? campo : props.muestra ? 'largo' : cabecera.lanceId ? 'horaToma' : 'lanceId')
}
onMounted(() => {
  window.addEventListener('keydown', teclas, true)
  setTimeout(irAlInicio)
})
onBeforeUnmount(() => window.removeEventListener('keydown', teclas, true))

function cambioLance() {
  if (!fechaTocada.value) cabecera.fechaToma = fechaPropuesta(cabecera.lanceId, cabecera.horaToma)
  Object.assign(cabecera, profundidadesDe(cabecera.lanceId))
  profundidadesGuardadas = JSON.stringify(profundidadesDe(cabecera.lanceId))
}
function cambioHora() {
  if (!fechaTocada.value) cabecera.fechaToma = fechaPropuesta(cabecera.lanceId, cabecera.horaToma)
}
watch(() => cabecera.horaToma, cambioHora)

const titulo = computed(() => {
  const l = lanceDe(cabecera.lanceId)
  return `Muestra biológica${l ? ` · Lance ${l.nroLance}` : ''}`
})
const ETIQUETAS: Record<CampoEjemplar, string> = {
  largo: 'Largo de manto', peso: 'Peso', sexo: 'Sexo', estadio: 'Estadío', replecion: 'Repleción', nidamental: 'Nidamental',
  hectoTotal: 'Hectocotilo total', hectoSin: 'Sin ventosas'
}
</script>
