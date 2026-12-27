<template>
  <div ref="raiz">
    <Ventana :titulo="titulo" :es-alta="!muestra" :aviso="aviso" :ocupado="ocupado" :solo-lectura="!esPropietario" ancho="max-w-6xl" @guardar="guardar" @cancelar="cancelar">
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div class="min-w-0 space-y-4">
          <fieldset class="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 lg:grid-cols-[12rem_minmax(0,1fr)_9rem_9rem]">
            <legend class="eyebrow mb-1">Muestra</legend>
            <CampoOpciones v-model="f.lanceId" nombre="lanceId" etiqueta="Lance" :opciones="opcionesLance" :error="errores.lanceId"
              @editado="editado('lanceId')" />
            <CampoCatalogo v-model="f.especieId" nombre="especieId" etiqueta="Especie" :opciones="especies"
              :error="errores.especieId ?? avisos.especieId" @editado="cambioEspecie" />
            <CampoOpciones v-model="f.origen" nombre="origen" etiqueta="Origen" :opciones="ORIGENES" @editado="editado('origen')" />
            <!-- En el langostino es de solo lectura: lo calculan los pesos de machos y hembras del pie -->
            <Campo v-if="langostino" :model-value="textoEscalado(lectura.datos.pesoMuestraG ?? null, 3)" nombre="peso" etiqueta="Peso de la muestra" tipo="numero" sufijo="kg"
              deshabilitado ayuda="Machos + hembras" :aviso="avisos.peso" />
            <Campo v-else v-model="f.peso" nombre="peso" etiqueta="Peso de la muestra" tipo="numero" sufijo="kg" :maximo="9" :decimales="3"
              :error="errores.peso" :aviso="avisos.peso" @editado="editado('peso')" />
            <template v-if="f.origen === 2">
              <CampoOpciones v-model="f.mareaProductoId" class="col-span-2" nombre="mareaProductoId" etiqueta="Producto" :opciones="productos"
                :error="errores.mareaProductoId" :ayuda="f.especieId && !productos.length ? 'La especie no tiene productos en la marea: cárguelos en Producción' : undefined"
                @editado="cambioProducto" />
              <CampoOpciones v-if="categoriasDelProducto.length" v-model="f.categoria" nombre="categoria" etiqueta="Categoría" :opciones="categoriasDelProducto"
                :error="errores.categoria" @editado="editado('categoria')" />
            </template>
            <Campo v-if="f.origen === 2" v-model="f.pesoBruto" class="lg:col-start-4" nombre="pesoBruto" etiqueta="Peso bruto" tipo="numero" sufijo="kg" :maximo="9" :decimales="3"
              :error="errores.pesoBruto" ayuda="La caja tal cual: fondo, nylon, agua y producto (opcional)" @editado="editado('pesoBruto')" />
            <p v-if="f.lanceId && !capturasDelLance.length" class="text-warning col-span-2 text-xs lg:col-span-4" role="status" data-lance-sin-captura>
              El lance no tiene captura cargada: la especie de la muestra se elige entre las capturadas en el lance.
            </p>
          </fieldset>

          <fieldset class="grid min-w-0 grid-cols-2 items-end gap-x-3 gap-y-2 lg:grid-cols-[11rem_10rem_minmax(12rem,1fr)_auto]">
            <legend class="eyebrow mb-1">Medición</legend>
            <CampoOpciones v-model="f.modoMedicion" nombre="modoMedicion" etiqueta="Largo medido" :opciones="opcionesMedicion"
              @editado="editado('modoMedicion')" />
            <Campo v-model="f.intervalo" nombre="intervalo" etiqueta="Intervalo" tipo="numero" :maximo="4" :decimales="1" :error="errores.intervalo"
              @editado="editado('intervalo')">
              <template #sufijo>
                <span class="segmented w-auto! shrink-0 self-center p-0.5!" role="radiogroup" aria-label="Unidad de las tallas">
                  <button v-for="u in (['cm', 'mm'] as const)" :key="u" type="button" tabindex="-1" role="radio" class="segmented-item h-7! px-1.5! text-xs"
                    :aria-checked="f.unidadTalla === u" @click="cambiarUnidad(u)">
                    {{ u }}
                  </button>
                </span>
              </template>
            </Campo>
            <div class="flex flex-col gap-1 pb-1">
              <label class="flex items-center gap-2">
                <input v-model="f.discriminaSexo" type="checkbox" class="size-4" data-campo="discriminaSexo" :disabled="f.conEstadio" @change="cambioSexo" />
                <span>Separada por sexo</span>
              </label>
              <label v-if="f.discriminaSexo" class="flex items-center gap-2">
                <input v-model="f.hayIndeterminados" type="checkbox" class="size-4" data-campo="hayIndeterminados" @change="editado('tallas')" />
                <span>Con indeterminados</span>
              </label>
            </div>
            <p v-if="langostino && !f.conEstadio" class="text-text-muted pb-2 text-xs">
              Langostino: maduros e impregnadas son parte de los machos y las hembras.
            </p>
            <label v-else class="flex items-center gap-2 self-start pt-6 sm:whitespace-nowrap"
              title="Talla, sexo y estadío de madurez de cada ejemplar: en machos y hembras se anota el estadío de cada uno">
              <input v-model="f.conEstadio" type="checkbox" class="size-4" data-campo="conEstadio" @change="cambioEstadio" />
              <span>Con estadío de madurez</span>
            </label>
            <label class="col-span-2 flex items-center gap-2 lg:col-span-4" data-carga-por-ejemplares-opcion
              title="Para especies poco abundantes, donde cada ejemplar se submuestrea: las tallas, el sexo y los estadíos de la muestra salen de la submuestra">
              <input v-model="f.cargaPorEjemplares" type="checkbox" class="size-4" data-campo="cargaPorEjemplares" :disabled="langostino || f.origen === 1"
                @change="cambioCarga" />
              <span>Se arma con los ejemplares de la submuestra</span>
            </label>
          </fieldset>

          <fieldset class="min-w-0">
            <legend class="eyebrow mb-1">Tallas</legend>
            <p v-if="f.cargaPorEjemplares" class="text-text-muted mb-2 text-xs" data-ayuda-carga-por-ejemplares>
              Las tallas salen de los ejemplares de la submuestra (largo, sexo<template v-if="f.conEstadio"> y estadío</template> de cada uno) y se rehacen cada vez que se guarda.
              Se cargan con el botón Submuestra, a la derecha; la muestra y la submuestra se guardan juntas.
            </p>
            <p v-else-if="estadioMaximo" class="text-text-muted mb-2 text-xs" data-ayuda-estadios>
              En machos y hembras, el estadío de cada ejemplar (1 a {{ estadioMaximo }}), uno tras otro: <span class="font-mono">11232</span> son cinco ejemplares.
            </p>
            <p v-else class="text-text-muted mb-2 text-xs">Escriba la primera talla y sus cantidades: Enter pasa a la talla siguiente, que se propone sola.</p>
            <fieldset v-if="!f.cargaPorEjemplares || f.filas.length" :disabled="f.cargaPorEjemplares" class="min-w-0">
              <GrillaTallas ref="grilla" v-model="f.filas" :columnas="columnas" :intervalo-x10="numero(f.intervalo, 1)" :unidad="f.unidadTalla"
                :errores="errores" :estadios="estadioMaximo" @editado="editado('tallas')" />
            </fieldset>
            <p v-if="errorDeGrilla" class="text-error mt-1 text-xs" role="status">{{ errorDeGrilla }}</p>
          </fieldset>

          <!-- Pie de la planilla de langostino: lo que estaba en la muestra y no se pudo medir (rotos u otro motivo) también cuenta en el peso -->
          <fieldset v-if="langostino" class="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4" data-pie-langostino>
            <legend class="eyebrow mb-1">Pesos y descartados (langostino)</legend>
            <Campo v-model="f.pesoMachos" nombre="pesoMachos" etiqueta="Peso de machos" tipo="numero" sufijo="kg" :maximo="9" :decimales="3"
              :error="errores.pesoMachos" @editado="editado('pesoMachos')" />
            <Campo v-model="f.pesoHembras" nombre="pesoHembras" etiqueta="Peso de hembras" tipo="numero" sufijo="kg" :maximo="9" :decimales="3"
              :error="errores.pesoHembras" @editado="editado('pesoHembras')" />
            <Campo v-model="f.pesoDescartado" nombre="pesoDescartado" etiqueta="Peso de descartados" tipo="numero" sufijo="kg" :maximo="9" :decimales="3"
              :error="errores.pesoDescartado" ayuda="Estaban en la muestra y no se midieron" @editado="editado('pesoDescartado')" />
            <Campo v-model="f.ejemplaresDescartados" nombre="ejemplaresDescartados" etiqueta="Ejemplares descartados" tipo="numero" :maximo="6"
              :error="errores.ejemplaresDescartados" @editado="editado('ejemplaresDescartados')" />
          </fieldset>

          <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Comentarios" tipo="area" :maximo="500" @editado="editado('comentarios')" />
        </div>

        <aside class="bg-surface-muted flex flex-col gap-4 self-start rounded-lg p-4 text-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-11rem)]"
          aria-label="Resumen y validación de la muestra">
          <div>
            <p class="eyebrow mb-3">Resumen</p>
            <dl class="grid grid-cols-2 gap-2">
              <div class="col-span-2"><dt class="field-label">Ejemplares</dt>
                <dd class="font-mono" data-resumen="ejemplares">
                  {{ calculos.resumen.ejemplares }}
                  <span v-if="f.discriminaSexo" class="text-text-muted">({{ calculos.resumen.machos }} M · {{ calculos.resumen.hembras }} H<template v-if="calculos.resumen.indeterminados"> · {{ calculos.resumen.indeterminados }} I</template>)</span>
                </dd>
              </div>
              <div class="col-span-2"><dt class="field-label">Rango</dt><dd class="font-mono">{{ calculos.rango }}</dd></div>
              <div v-if="calculos.juveniles" class="col-span-2">
                <dt class="field-label">Juveniles (menores de {{ calculos.juveniles.limiteCm }} cm)</dt>
                <dd class="font-mono" data-resumen="juveniles">{{ textoJuveniles(calculos.juveniles) }}</dd>
              </div>
              <div v-if="f.origen !== 2" class="col-span-2">
                <dt class="field-label">{{ f.origen === 1 ? 'Descarte' : 'Captura' }} de la especie en el lance</dt>
                <dd class="font-mono">{{ textoKg(calculos.contra) || '—' }} kg</dd>
              </div>
              <div class="col-span-2">
                <dt class="field-label">Peso estimado (largo-peso)</dt>
                <dd class="font-mono" data-peso-estimado>{{ calculos.estimado == null ? '—' : `${kg(calculos.estimado, 3)} kg` }}</dd>
                <template v-if="calculos.estimado != null && !langostino">
                  <p v-if="estimadoEnUso" class="text-success mt-1.5 flex items-center gap-1.5 text-xs" data-estimado-en-uso>
                    <Check class="size-3.5" aria-hidden="true" />Es el peso de la muestra
                  </p>
                  <button v-else type="button" class="btn-secondary btn-dense mt-1.5 gap-1.5 text-xs" data-usar-estimado @click="usarEstimado">
                    <CornerLeftUp class="size-3.5" aria-hidden="true" />Usar como peso de la muestra
                  </button>
                </template>
                <p v-if="calculos.sinRelacion && f.especieId" class="text-text-muted text-xs">La especie no tiene relación largo-peso.</p>
                <p v-else-if="f.modoMedicion === 1" class="text-text-muted text-xs">Solo con el largo {{ largoHabitual(f.especieId).toLowerCase() }}.</p>
              </div>
            </dl>
          </div>
          <HistogramaTallas :frecuencias="lectura.datos.frecuencias" :intervalo-x10="lectura.datos.intervaloX10" :unidad="f.unidadTalla"
            :por-sexo="f.discriminaSexo" :alto="110" />
          <TablaEstadios v-if="calculos.porEstadio" :filas="calculos.porEstadio" />
          <button v-if="puedeSubmuestra" type="button" class="btn-secondary btn-dense w-full gap-2" data-abrir-submuestra data-campo="abrirSubmuestra"
            title="Los ejemplares analizados uno por uno: largo, peso, sexo, estadío y contenido gástrico" @click="abrirSubmuestra">
            <Microscope class="size-4" aria-hidden="true" />
            Submuestra<template v-if="cantidadSubmuestra"> · {{ cantidadSubmuestra }} ejemplares</template>
          </button>
          <div class="border-border flex min-h-0 flex-1 flex-col border-t pt-3">
            <PanelValidacion :hallazgos="hallazgos" registro="la muestra" @ir="irAlCampo" />
          </div>
        </aside>
      </div>
    </Ventana>
    <FormSubmuestra v-if="submuestra" :lote="lote" :catalogos="props.catalogos" :muestra="f.cargaPorEjemplares ? muestraEnCurso : muestra"
      :borrador="f.cargaPorEjemplares" :es-propietario="esPropietario"
      :nro-lance="lanceDe(f.cargaPorEjemplares ? f.lanceId : muestra.lanceId)?.nroLance ?? 0" :ejemplares="submuestra" @cerrar="cerrarSubmuestra"
      @actualizado="emit('actualizado')" />
  </div>
</template>

<script setup lang="ts">
// Muestra de tallas (BR-MUE): lance, especie y cómo se midió, la grilla de tallas por sexo, el histograma en vivo y el
// peso estimado por largo-peso, que se propone y nunca se completa solo (BR-MUE-008). La muestra con estadío anota,
// en vez de la cantidad de machos y hembras de cada talla, el estadío de madurez de cada ejemplar (BR-MUE-010/011).
import { controlProporcion, esCalamar, fechaDeCaptura, frecuenciasDeEjemplares, juvenilesDe, leerEstadios, pesoEstimadoG, resumenEstadios, resumenTallas, validarProporcion, validarSubmuestra, type Hallazgo } from '../../domain'
import { Check, CornerLeftUp, Microscope } from 'lucide-vue-next'
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { toast } from 'vue-sonner'
import Campo from '../../obs-ui/Campo.vue'
import CampoCatalogo from '../../obs-ui/CampoCatalogo.vue'
import CampoOpciones from '../../obs-ui/CampoOpciones.vue'
import { catalogos, usarCatalogos } from '../../obs-ui/catalogos'
import { confirmar } from '../../obs-ui/dialogos'
import { opcionesEspecies } from '../../obs-ui/especies'
import { fecha } from '../../obs-ui/formato'
import { useFormulario, type Invalido } from '../../obs-ui/formulario'
import GrillaTallas from '../../obs-ui/GrillaTallas.vue'
import { irAlCampo as saltarA } from '../../obs-ui/ir'
import { numero, textoEscalado, textoHora as horaDe, textoKg } from '../../obs-ui/lance'
import { combinacionesDe, ejemplaresDeMuestra, lancesDe, paraGuardar } from '../../obs-ui/lote-muestras'
import { contextoDe, esLangostino, estadioMaximoDe, filasDe, filaVacia, largoHabitual, leerFilas, ORIGENES, relacionesDe, revisarMuestra, type Conteo, type FilaTalla, codigoDe, textoJuveniles } from '../../obs-ui/muestra'
import PanelValidacion from '../../obs-ui/PanelValidacion.vue'
import { sonarError } from '../../obs-ui/sonido'
import TablaEstadios from '../../obs-ui/TablaEstadios.vue'
import type { EjemplarEntrada, MuestraEntrada } from '../../obs-ui/tipos'
import Ventana from '../../obs-ui/Ventana.vue'
import datosMareaService from '../../services/datos-marea.service'
import HistogramaTallas from '../HistogramaTallas.vue'
import FormSubmuestra from './FormSubmuestra.vue'

/** Lo que se propone en un alta: el lance y, desde la captura del lance, la especie y el peso. */
export interface PropuestaMuestra {
  lanceId: string | null
  especieId?: string | null
  origen?: 0 | 1 | 2
  pesoMuestraG?: number | null
}

const props = defineProps<{
  lote: any
  catalogos: any
  /** La fila del lote; sin ella, es un alta */
  muestra: any | null
  lanceInicialId?: string | null
  /** Al volver de la muestra de calamar con otra especie */
  especieInicialId?: string | null
  esPropietario: boolean
  campoInicial?: string | null
}>()
const emit = defineEmits<{ cerrar: []; actualizado: []; calamar: [lanceId: string | null, especieId: string] }>()

usarCatalogos(props.catalogos)
const lances = lancesDe(props.lote)
const muestra: any = props.muestra && {
  ...props.muestra,
  frecuencias: (props.lote.detallesTalla ?? []).filter((d: any) => d.muestraId === props.muestra.id).sort((a: any, b: any) => a.tallaX10 - b.tallaX10),
  estadios: (props.lote.detallesEstadio ?? []).filter((d: any) => d.muestraId === props.muestra.id)
}

let propuesta: PropuestaMuestra = { lanceId: props.lanceInicialId ?? null, especieId: props.especieInicialId }
const grilla = useTemplateRef<InstanceType<typeof GrillaTallas>>('grilla')

// ── Cómo se mide cada especie: lo último que se usó se propone en la próxima muestra ──
interface Medicion {
  unidadTalla: 'cm' | 'mm'
  intervalo: string
  modoMedicion: 0 | 1
  discriminaSexo: boolean
  hayIndeterminados: boolean
  conEstadio: boolean
  cargaPorEjemplares: boolean
}
const MEDICION = (especieId: string) => `obs2027.muestra.medicion.${especieId}`
function medicionDe(especieId: string | null): Medicion {
  // El langostino se mide en mm (largo de cefalotórax); el resto, en cm
  const porDefecto: Medicion = {
    unidadTalla: esLangostino(especieId) ? 'mm' : 'cm', intervalo: '1', modoMedicion: 0, discriminaSexo: true, hayIndeterminados: false,
    conEstadio: false, cargaPorEjemplares: false
  }
  if (!especieId) return porDefecto
  try {
    const m = JSON.parse(localStorage.getItem(MEDICION(especieId)) ?? 'null')
    return m && typeof m === 'object' ? { ...porDefecto, ...m } : porDefecto
  } catch {
    return porDefecto
  }
}

/** Una muestra de producción de una especie con un solo producto en la marea lo propone. */
function productoUnico(especieId: string | null, origen: number | undefined): string | null {
  if (origen !== 2) return null
  const propios = combinacionesDe(props.lote, props.catalogos.productos ?? []).filter((c) => c.especieId === especieId && !c.enDesuso)
  return propios.length === 1 ? propios[0]!.id : null
}

function inicial() {
  const m = muestra
  const especieId = m?.especieId ?? propuesta.especieId ?? null
  const medicion: Medicion = m
    ? {
        unidadTalla: m.unidadTalla, intervalo: textoEscalado(m.intervaloX10, 1), modoMedicion: m.modoMedicion, discriminaSexo: m.discriminaSexo,
        hayIndeterminados: m.hayIndeterminados, conEstadio: m.conEstadio, cargaPorEjemplares: m.cargaPorEjemplares
      }
    : medicionDe(especieId)
  const peso = m ? m.pesoMuestraG : (propuesta.pesoMuestraG ?? null)
  return {
    lanceId: m?.lanceId ?? propuesta.lanceId,
    especieId,
    origen: m?.origen ?? propuesta.origen ?? (0 as 0 | 1 | 2),
    peso: textoEscalado(peso, 3),
    pesoBruto: textoEscalado(m?.pesoBrutoG ?? null, 3),
    mareaProductoId: (m ? m.mareaProductoId : productoUnico(especieId, propuesta.origen)) as string | null,
    categoria: (m?.categoria ?? null) as string | null,
    // Pie de la planilla de langostino (BR-MUE-014)
    pesoMachos: textoEscalado(m?.pesoMachosG ?? null, 3),
    pesoHembras: textoEscalado(m?.pesoHembrasG ?? null, 3),
    pesoDescartado: textoEscalado(m?.pesoDescartadoG ?? null, 3),
    ejemplaresDescartados: m?.ejemplaresDescartados != null ? String(m.ejemplaresDescartados) : '',
    ...medicion,
    comentarios: (m?.comentarios ?? '') as string,
    filas: m ? filasDe(m.frecuencias, m.conEstadio ? m.estadios : null) : ([] as FilaTalla[]),
    /** Muestra por ejemplares: la submuestra, en memoria hasta guardar la muestra (BR-MUE-013) */
    ejemplares: (m ? ejemplaresDeMuestra(props.lote, m.id) : []) as EjemplarEntrada[]
  }
}
type Valores = ReturnType<typeof inicial>

const lanceDe = (id: string | null) => lances.find((l) => l.id === id)
// En la lista, con las horas; en el campo, más corto. Al teclear el número se elige el lance (clave)
const opcionesLance = lances.map((l) => {
  // En palangre el pescado sube con el virado: se muestra esa fecha
  const dia = fecha(fechaDeCaptura(l))
  const corto = `Lance ${l.nroLance} · ${dia}`
  const texto = l.palangre ? `Lance ${l.nroLance} · virado ${dia}` : `${corto} · ${horaDe(l.horaIni ?? null)}${l.horaFin != null ? `–${horaDe(l.horaFin)}` : ''}`
  return { valor: l.id as string | null, texto, corto, clave: String(l.nroLance) }
})

function leer(f: Valores): { datos: Omit<MuestraEntrada, 'especieId'> & { especieId: string | null }; invalidos: Invalido[] } {
  const invalidos: Invalido[] = []
  if (!f.lanceId) invalidos.push({ campo: 'lanceId', mensaje: 'Elija el lance de la muestra' })
  const peso = numero(f.peso, 3)
  if (!esLangostino(f.especieId) && peso !== null && Number.isNaN(peso)) invalidos.push({ campo: 'peso', mensaje: 'El peso de la muestra no es un número válido (hasta 3 decimales)' })
  // Solo el langostino lleva el pie de la planilla: con otra especie no se guarda nada de eso
  const pie = esLangostino(f.especieId)
  const pesoDe = (texto: string, campo: string, nombre: string) => {
    const v = pie ? numero(texto, 3) : null
    if (v !== null && Number.isNaN(v)) invalidos.push({ campo, mensaje: `${nombre} no es un número válido (hasta 3 decimales)` })
    return v === null || Number.isNaN(v) ? null : v
  }
  const pesoMachosG = pesoDe(f.pesoMachos, 'pesoMachos', 'El peso de los machos')
  const pesoHembrasG = pesoDe(f.pesoHembras, 'pesoHembras', 'El peso de las hembras')
  const pesoDescartadoG = pesoDe(f.pesoDescartado, 'pesoDescartado', 'El peso de los descartados')
  // En el langostino el peso de la muestra no se carga: es el de machos más el de hembras (sin los descartados)
  const sumaSexos = pesoMachosG === null && pesoHembrasG === null ? null : Math.round(((pesoMachosG ?? 0) + (pesoHembrasG ?? 0)) * 1000) / 1000
  const ejemplaresDescartados = pie && f.ejemplaresDescartados.trim() ? Number(f.ejemplaresDescartados) : null
  let pesoBrutoG = f.origen === 2 ? numero(f.pesoBruto, 3) : null
  if (pesoBrutoG !== null && Number.isNaN(pesoBrutoG)) {
    invalidos.push({ campo: 'pesoBruto', mensaje: 'El peso bruto no es un número válido (hasta 3 decimales)' })
    pesoBrutoG = null
  }
  const intervalo = numero(f.intervalo, 1)
  if (intervalo === null || Number.isNaN(intervalo)) invalidos.push({ campo: 'intervalo', mensaje: 'Falta el intervalo de talla (hasta 1 decimal)' })
  const { frecuencias, estadios, invalidos: deLaGrilla } = leerFilas(f.filas, f.conEstadio ? estadioMaximoDe(f.especieId) : null)
  return {
    invalidos: [...invalidos, ...deLaGrilla],
    datos: {
      lanceId: f.lanceId ?? '',
      especieId: f.especieId,
      origen: f.origen,
      pesoMuestraG: pie ? sumaSexos : peso === null || Number.isNaN(peso) ? null : peso,
      pesoBrutoG,
      mareaProductoId: f.origen === 2 ? f.mareaProductoId : null,
      categoria: f.origen === 2 ? f.categoria : null,
      pesoMachosG, pesoHembrasG, pesoDescartadoG, ejemplaresDescartados,
      unidadTalla: f.unidadTalla,
      modoMedicion: f.modoMedicion,
      intervaloX10: intervalo === null || Number.isNaN(intervalo) ? 0 : intervalo,
      discriminaSexo: f.discriminaSexo,
      hayIndeterminados: f.hayIndeterminados,
      conEstadio: f.conEstadio,
      cargaPorEjemplares: f.cargaPorEjemplares,
      comentarios: f.comentarios.trim() || null,
      frecuencias,
      estadios,
      // Copia plana de los ejemplares en memoria
      ejemplaresSubmuestra: f.cargaPorEjemplares ? (JSON.parse(JSON.stringify(f.ejemplares)) as EjemplarEntrada[]) : undefined
    }
  }
}

/** Dónde se marca cada hallazgo del dominio en el formulario. */
const CAMPO: Record<string, string> = { pesoMuestraG: 'peso', pesoBrutoG: 'pesoBruto', pesoMachosG: 'pesoMachos', intervaloX10: 'intervalo' }
const PROPIOS = ['especieId', 'lanceId', 'mareaProductoId', 'categoria', 'conEstadio', 'cargaPorEjemplares']
const campoDe = (h: Hallazgo) => (h.campo ? (CAMPO[h.campo] ?? (PROPIOS.includes(h.campo) ? h.campo : 'tallas')) : 'tallas')
const combinaciones = computed(() => combinacionesDe(props.lote, props.catalogos.productos ?? []))
const revisar = (d: ReturnType<typeof leer>['datos']) => revisarMuestra(d, lanceDe(d.lanceId), combinaciones.value)

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado, limpio, enfocar } = useFormulario({
  inicial,
  esAlta: () => !muestra,
  foco: (f) => (muestra ? 'peso' : f.lanceId ? 'especieId' : 'lanceId'),
  preparar: (f) => {
    const { datos, invalidos } = leer(f)
    const problemas = [...invalidos, ...revisar(datos).filter((h) => h.nivel === 'error').map((h) => ({ campo: campoDe(h), mensaje: h.mensaje }))]
    const id = muestra?.id
    return {
      problemas,
      guardar: async () => {
        const { lanceId, especieId, estadios, ejemplaresSubmuestra, ...resto } = datos
        await datosMareaService.guardar(props.lote.id, 'imp_muestras', {
          id,
          contenedorId: lanceId,
          datos: {
            ...resto,
            especieId,
            frecuenciasEstadio: estadios,
            ...(ejemplaresSubmuestra ? { ejemplares: paraGuardar(ejemplaresSubmuestra) } : {})
          }
        })
        const { unidadTalla, intervalo, modoMedicion, discriminaSexo, hayIndeterminados, conEstadio, cargaPorEjemplares } = f
        const medicion: Medicion = { unidadTalla, intervalo, modoMedicion, discriminaSexo, hayIndeterminados, conEstadio, cargaPorEjemplares }
        localStorage.setItem(MEDICION(especieId!), JSON.stringify(medicion))
        // La próxima, del mismo origen y sin lance: siempre se elige (no se hacen muestras en todos)
        propuesta = { lanceId: null, origen: datos.origen }
        toast.success(id ? 'Muestra actualizada.' : 'Muestra creada.')
        emit('actualizado')
      }
    }
  },
  // BR-GEN-001: las advertencias dejan guardar, después de avisar
  confirmarAntes: async (f) => {
    const advertencias = revisar(leer(f).datos).filter((h) => h.nivel === 'advertencia')
    if (!advertencias.length) return null
    const si = await confirmar(`${advertencias.map((h) => `• ${h.mensaje}`).join('\n')}\n\n¿Guardar igual? La muestra quedará señalada.`, {
      titulo: 'Datos incoherentes', aceptar: 'Guardar igual', cancelar: 'Revisar', porDefecto: 'cancelar'
    })
    return si ? null : campoDe(advertencias[0]!)
  },
  continuo: 'Muestra guardada.',
  cerrar: () => emit('cerrar')
})

// ── Lo que se ve según la especie y cómo se midió ──────────────────────────
const langostino = computed(() => esLangostino(f.especieId))
const hayEn = (c: Conteo) => f.filas.some((x) => x[c].trim() && x[c].trim() !== '0')
const columnas = computed(() => {
  if (!f.discriminaSexo) return [{ clave: 'indeterminados' as const, titulo: 'Ejemplares' }]
  const indet = f.hayIndeterminados || hayEn('indeterminados') ? [{ clave: 'indeterminados' as const, titulo: 'Indet.', ayuda: 'Indeterminados' }] : []
  // BR-MUE-009: solo en Pleoticus muelleri, y son parte de los machos y las hembras.
  // En el langostino, las columnas van en el orden de la planilla: M. mad. · Machos · Hembras · H. mad. · H. impr.
  if (langostino.value)
    return [
      { clave: 'langostinoMachosMaduros' as const, titulo: 'M. mad.', ayuda: 'Machos maduros (parte de los machos)' },
      { clave: 'machos' as const, titulo: 'Machos' },
      { clave: 'hembras' as const, titulo: 'Hembras' },
      ...indet,
      { clave: 'langostinoHembrasMaduras' as const, titulo: 'H. mad.', ayuda: 'Hembras maduras (parte de las hembras)' },
      { clave: 'langostinoHembrasImpregnadas' as const, titulo: 'H. impr.', ayuda: 'Hembras impregnadas (parte de las hembras)' }
    ]
  return [{ clave: 'machos' as const, titulo: 'Machos' }, { clave: 'hembras' as const, titulo: 'Hembras' }, ...indet]
})
const opcionesMedicion = computed(() => [
  { valor: 0 as 0 | 1, texto: `Largo ${largoHabitual(f.especieId).toLowerCase()}` },
  { valor: 1 as 0 | 1, texto: 'Largo estándar' }
])

/** Al elegir la especie de una muestra nueva, cómo se la midió la última vez (si todavía no hay tallas). */
/** Productos de la marea de la especie elegida (muestras de producción). */
const productos = computed(() =>
  combinaciones.value
    // De un producto con varios factores vale el que está en uso, salvo el que ya tenía la muestra
    .filter((c) => c.especieId === f.especieId && (!c.enDesuso || c.id === f.mareaProductoId))
    .map((c) => ({ valor: c.id as string | null, texto: c.producto }))
)
const categoriasDelProducto = computed(() => {
  const c = combinaciones.value.find((x) => x.id === f.mareaProductoId)
  return (c?.categorias ?? []).map((x) => ({ valor: x as string | null, texto: x }))
})
/** El producto sigue a la especie y al origen: uno solo se elige solo; si ya no corresponde, se quita. */
function ajustarProducto() {
  if (f.origen !== 2) {
    f.mareaProductoId = null
    f.categoria = null
    return
  }
  if (!productos.value.some((p) => p.valor === f.mareaProductoId)) f.mareaProductoId = productos.value.length === 1 ? productos.value[0]!.valor : null
  if (!categoriasDelProducto.value.some((c) => c.valor === f.categoria)) f.categoria = null
}
watch(() => [f.especieId, f.origen], ajustarProducto)
// Como en OBS: en un arrastrero, la muestra de captura de calamar se sigue en su formulario, ejemplar por ejemplar
watch(() => [f.especieId, f.origen], () => {
  if (muestra || props.lote.mareaDatos?.tipoArte !== 'arrastre' || f.origen !== 0 || !f.especieId || !esCalamar(codigoDe(f.especieId))) return
  if (!leerFilas(f.filas).frecuencias.length) emit('calamar', f.lanceId, f.especieId)
})
function cambioProducto() {
  if (!categoriasDelProducto.value.some((c) => c.valor === f.categoria)) f.categoria = null
  editado('mareaProductoId')
}

function cambioEspecie() {
  editado('especieId')
  if (muestra || leerFilas(f.filas).frecuencias.length) return
  Object.assign(f, medicionDe(f.especieId))
}

/** Sin separar por sexo, todo pasa a «Ejemplares»; separando otra vez, quedan como indeterminados para repartirlos. */
function cambioSexo() {
  editado('tallas')
  // Cargada por ejemplares, las tallas se rehacen solas con el sexo que se haya elegido
  if (f.cargaPorEjemplares) return
  if (f.discriminaSexo) {
    f.hayIndeterminados = hayEn('indeterminados')
    return
  }
  const n = (t: string) => Number(numero(t, 0)) || 0
  for (const x of f.filas) {
    const total = n(x.machos) + n(x.hembras) + n(x.indeterminados)
    Object.assign(x, filaVacia(x.talla), { indeterminados: total ? String(total) : '' })
  }
}

/** Último estadío de la escala de la especie, si la muestra es con estadío. */
const estadioMaximo = computed(() => (f.conEstadio ? estadioMaximoDe(f.especieId) : null))

/**
 * Con estadío, machos y hembras se anotan ejemplar por ejemplar: las cantidades que había no se pueden pasar a
 * estadíos y se borran (con aviso). Sin estadío, cada sucesión queda como su cantidad de ejemplares.
 */
async function cambioEstadio() {
  if (f.cargaPorEjemplares) {
    if (f.conEstadio) f.discriminaSexo = true
    return editado('tallas')
  }
  const maximo = estadioMaximoDe(f.especieId)
  if (!f.conEstadio) {
    for (const x of f.filas)
      for (const c of ['machos', 'hembras'] as const) {
        const n = leerEstadios(x[c], maximo).ejemplares
        x[c] = n ? String(n) : ''
      }
    return editado('tallas')
  }
  if (f.filas.some((x) => x.machos.trim() || x.hembras.trim())) {
    const si = await confirmar('En la muestra con estadío se anota el estadío de cada ejemplar. Las cantidades de machos y hembras que ya están cargadas se borran.', {
      titulo: 'Muestra con estadío', aceptar: 'Borrar y seguir', cancelar: 'Dejarla como estaba', porDefecto: 'cancelar'
    })
    if (!si) {
      f.conEstadio = false
      return
    }
    for (const x of f.filas) Object.assign(x, { machos: '', hembras: '' })
  }
  f.discriminaSexo = true
  editado('tallas')
}

/**
 * Cargada por ejemplares, las tallas no se escriben: se arman con los ejemplares de la submuestra. Las que ya estaban
 * cargadas a mano se reemplazan (con aviso).
 */
async function cambioCarga() {
  if (f.cargaPorEjemplares && f.filas.length && !muestra?.cargaPorEjemplares) {
    const si = await confirmar('Las tallas cargadas se reemplazan por las que salen de los ejemplares de la submuestra (si no hay, la muestra queda sin tallas hasta cargarla).', {
      titulo: 'Muestra por ejemplares', aceptar: 'Reemplazar', cancelar: 'Dejarla como estaba', porDefecto: 'cancelar'
    })
    if (!si) {
      f.cargaPorEjemplares = false
      return
    }
  }
  if (f.cargaPorEjemplares && f.conEstadio) f.discriminaSexo = true
  editado('tallas')
}

function cambiarUnidad(u: 'cm' | 'mm') {
  f.unidadTalla = u
  editado('unidadTalla')
}

// ── Lo calculado al costado ─────────────────────────────────────────────────
const lectura = computed(() => leer(f))
const kg = (g: number | null | undefined, decimales = 2) => (g == null ? '—' : textoEscalado(decimales === 3 ? g : Math.round(g / 10), decimales) || '0')
const calculos = computed(() => {
  const d = lectura.value.datos
  const resumen = resumenTallas(d.frecuencias)
  const porEstadio = estadioMaximo.value ? resumenEstadios(d.estadios, estadioMaximo.value) : null
  const ctx = contextoDe(d as MuestraEntrada, lanceDe(d.lanceId), combinaciones.value)
  // BR-MUE-008: con las relaciones de la especie, y solo para su largo habitual
  const relaciones = relacionesDe(d.especieId)
  const estimado = relaciones.length && d.modoMedicion === 0 && d.frecuencias.length ? pesoEstimadoG(d.frecuencias, relaciones, d.unidadTalla) : null
  return {
    resumen,
    juveniles: juvenilesDe(d.frecuencias, d.unidadTalla, codigoDe(d.especieId), d.modoMedicion),
    rango: resumen.minimaX10 === null ? '—' : `${textoEscalado(resumen.minimaX10, 1)} – ${textoEscalado(resumen.maximaX10, 1)} ${d.unidadTalla}`,
    contra: ctx.capturaEspecieG,
    estimado,
    sinRelacion: !relaciones.length,
    porEstadio
  }
})
/** El peso de la muestra ya es el estimado: no hace falta ofrecer usarlo. */
const estimadoEnUso = computed(() => calculos.value.estimado != null && lectura.value.datos.pesoMuestraG === calculos.value.estimado)
function usarEstimado() {
  if (calculos.value.estimado == null) return
  f.peso = textoEscalado(calculos.value.estimado, 3)
  editado('peso')
}

/** Los ejemplares de la submuestra guardada aparte (la muestra no se arma con ellos), para revisarla junto con la muestra. */
const ejemplaresAparte = computed(() => (muestra ? ejemplaresDeMuestra(props.lote, muestra.id) : []))
/** La submuestra relacionada, con sus propios problemas, se avisa también aquí: se revisa con el botón «Submuestra». */
const deLaSubmuestra = computed(() => {
  const ejemplares = f.cargaPorEjemplares ? f.ejemplares : ejemplaresAparte.value
  if (!ejemplares.length || f.origen === 1) return []
  const { datos } = lectura.value
  const numerados = ejemplares.map((e, i) => ({ ...e, nroEjemplar: i + 1 }))
  const h = [
    ...(f.cargaPorEjemplares ? [] : validarProporcion(controlProporcion(datos.frecuencias, numerados, datos.intervaloX10, datos.unidadTalla).filas)),
    ...validarSubmuestra(numerados, { tipoMuestra: 1, pesoMuestraG: datos.pesoMuestraG ?? undefined })
  ]
  return h.map((x) => ({ nivel: 'advertencia' as const, mensaje: `Submuestra: ${x.mensaje}`, campo: 'abrirSubmuestra' }))
})
const hallazgos = computed(() => {
  const { datos, invalidos } = lectura.value
  return [
    ...invalidos.map((i) => ({ nivel: 'error' as const, mensaje: i.mensaje, campo: i.campo })),
    ...revisar(datos).map((h) => ({ nivel: h.nivel, mensaje: h.mensaje, campo: campoDe(h) })),
    ...deLaSubmuestra.value
  ].toSorted((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'error' ? -1 : 1))
})
const avisos = computed(() => {
  const porCampo: Record<string, string> = {}
  for (const h of hallazgos.value) if (h.nivel === 'advertencia') porCampo[h.campo] ??= h.mensaje
  return porCampo
})
function irAlCampo(campo: string) {
  if (campo === 'tallas' || /^\d+-/.test(campo)) {
    const [fila, columna] = campo.split('-')
    return void (fila && columna ? grilla.value?.enfocar(Number(fila), columna) : grilla.value?.entrar())
  }
  saltarA(campo)
}

const nombreEspecie = computed(() => catalogos.value.especies.find((e) => e.id === f.especieId)?.nombreVulgar)
const titulo = computed(() => {
  const l = lanceDe(f.lanceId)
  return [f.conEstadio ? 'Muestra con estadío' : 'Muestra de tallas', l ? `Lance ${l.nroLance}` : null, nombreEspecie.value].filter(Boolean).join(' · ')
})
/** Solo las especies capturadas en el lance, en el orden de su captura: no se muestrea lo que no se capturó (BR-MUE-003). */
// ── Submuestra (BR-SUB-002: no de descarte) ──
// Cargada por ejemplares, la submuestra se arma en memoria y se guarda junto con la muestra (BR-MUE-013); si no, se abre
// sobre la muestra ya guardada y se guarda aparte.
const submuestra = shallowRef<EjemplarEntrada[] | null>(null)
const cantidadSubmuestra = computed(() => (f.cargaPorEjemplares ? f.ejemplares.length : ejemplaresAparte.value.length))
const puedeSubmuestra = computed(() => f.origen !== 1 && (!!muestra || f.cargaPorEjemplares))
/** La muestra como está en el formulario, para revisar los ejemplares contra su medición. */
const muestraEnCurso = computed(() => ({
  ...lectura.value.datos, especieId: f.especieId ?? '', id: muestra?.id ?? '', frecuencias: []
}))
function abrirSubmuestra() {
  if (f.cargaPorEjemplares) {
    if (!f.lanceId || !f.especieId) return void (sonarError(), (aviso.value = 'Elija el lance y la especie antes de cargar la submuestra'))
    return void (submuestra.value = f.ejemplares)
  }
  if (muestra) submuestra.value = ejemplaresDeMuestra(props.lote, muestra.id)
}
function cerrarSubmuestra(guardados?: EjemplarEntrada[]) {
  submuestra.value = null
  void enfocar('abrirSubmuestra')
  if (guardados && f.cargaPorEjemplares) {
    f.ejemplares = guardados
    editado('tallas')
  }
}

// Las tallas de una muestra por ejemplares salen de ellos: se rehacen solas ante cualquier cambio
watch(() => [f.cargaPorEjemplares, f.ejemplares, f.unidadTalla, f.intervalo, f.modoMedicion, f.discriminaSexo, f.conEstadio], () => {
  const intervaloX10 = numero(f.intervalo, 1)
  if (!f.cargaPorEjemplares || !intervaloX10 || Number.isNaN(intervaloX10)) return
  const r = frecuenciasDeEjemplares(f.ejemplares, { intervaloX10, unidadTalla: f.unidadTalla, modoMedicion: f.modoMedicion, discriminaSexo: f.discriminaSexo, conEstadio: f.conEstadio })
  f.filas = filasDe(r.frecuencias, f.conEstadio ? r.estadios : null)
  if (f.discriminaSexo) f.hayIndeterminados = r.hayIndeterminados
}, { deep: true })

const capturasDelLance = computed(() => lanceDe(f.lanceId)?.capturas ?? [])
const especies = computed(() =>
  opcionesEspecies(capturasDelLance.value.flatMap((c) => catalogos.value.especies.find((e) => e.id === c.especieId) ?? []))
)
const errorDeGrilla = computed(() => errores.value.tallas ?? Object.entries(errores.value).find(([c]) => /^\d+-/.test(c))?.[1])
onMounted(async () => {
  await iniciar()
  if (props.campoInicial) irAlCampo(campoDe({ campo: props.campoInicial } as Hallazgo))
})
</script>
