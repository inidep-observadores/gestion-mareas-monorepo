<template>
  <div ref="raiz">
    <Ventana :titulo="`Submuestra · Lance ${nroLance} · ${especie}`" :es-alta="!ejemplares.length" :aviso="aviso" :ocupado="ocupado" :solo-lectura="!esPropietario" ancho="max-w-7xl"
      @guardar="guardar" @cancelar="cancelar">
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div class="min-w-0 space-y-3">
          <div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <span class="eyebrow">Columnas</span>
            <label v-for="o in ofrecidas" :key="o" class="flex items-center gap-2" :title="enUso(o) ? 'Tiene datos cargados' : undefined">
              <input type="checkbox" class="size-4" :checked="opcionales.includes(o) || enUso(o)" :disabled="enUso(o)" :data-campo="`columna-${o}`"
                @change="cambiarOpcional(o)" />
              <span>{{ NOMBRE_OPCIONAL[o] }}</span>
            </label>
          </div>
          <p class="text-text-muted text-xs">
            Un ejemplar por renglón. Sexo: 1 macho, 2 hembra, 3 indeterminado. Estadío de 1 a {{ maximoEstadio }}. Repleción:
            {{ repleciones.map((r) => `${r.codigo} ${r.texto.toLowerCase()}`).join(', ') }}. Contenido: los códigos de los grupos, separados por espacios. F2: comentarios del ejemplar.
          </p>
          <GrillaEjemplares ref="grilla" v-model="f.filas" :columnas="columnas" :errores="errores" @editado="editado('ejemplares')"
            @elegida="elegida = $event" />
          <p v-if="errorDeGrilla" class="text-error text-xs" role="status">{{ errorDeGrilla }}</p>
        </div>

        <aside class="bg-surface-muted flex flex-col gap-4 self-start overflow-auto rounded-lg p-4 text-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-11rem)]"
          aria-label="Resumen, contenido gástrico y validación de la submuestra">
          <div>
            <p class="eyebrow mb-3">Resumen</p>
            <dl class="grid grid-cols-2 gap-2">
              <div class="col-span-2"><dt class="field-label">Ejemplares</dt>
                <dd class="font-mono" data-resumen-submuestra>
                  {{ resumen.total }}
                  <span class="text-text-muted">({{ resumen.machos }} M · {{ resumen.hembras }} H<template v-if="resumen.indeterminados"> · {{ resumen.indeterminados }} I</template>)</span>
                </dd>
              </div>
              <div v-if="resumen.pesoX10" class="col-span-2"><dt class="field-label">Suma de los pesos</dt><dd class="font-mono">{{ textoKg(resumen.pesoX10 / 10) }} kg</dd></div>
              <div v-if="porEjemplares" class="col-span-2" data-muestra-por-ejemplares>
                <dt class="field-label">Muestra</dt>
                <dd class="text-text-muted text-xs">Se arma con estos ejemplares: las tallas, el sexo<template v-if="muestra.conEstadio"> y los estadíos</template> salen de acá al guardar.</dd>
              </div>
              <div v-else class="col-span-2"><dt class="field-label">Muestra</dt>
                <dd class="font-mono">
                  {{ resumenMuestra.ejemplares }} ej. · {{ rangoTallas(resumenMuestra.minimaX10, resumenMuestra.maximaX10, unidad) || '—' }}
                  <template v-if="muestra.pesoMuestraG != null"> · {{ textoEscalado(muestra.pesoMuestraG, 3) }} kg</template>
                </dd>
              </div>
            </dl>
          </div>

          <details v-if="proporcion.filas.length" class="text-xs" data-proporcion :open="distintas > 0">
            <summary class="cursor-pointer">
              <span class="eyebrow">1 de cada {{ RAZON_SUBMUESTRA }}</span>
              <span class="ml-2 font-mono text-sm" :class="!distintas ? 'text-success' : 'text-warning'" data-resumen-proporcion>
                {{ proporcion.cargados }} de {{ proporcion.esperados }}
              </span>
              <span v-if="distintas" class="text-warning ml-2" data-resumen-diferencias>
                · {{ distintas }} {{ distintas === 1 ? 'talla y sexo con diferencia' : 'tallas y sexos con diferencia' }}
              </span>
            </summary>
            <p class="text-text-muted mt-1">Ejemplares cargados y esperados por talla y sexo de la muestra.</p>
            <table class="mt-1 w-full font-mono">
              <thead>
                <tr class="text-text-muted"><th class="text-left font-normal">Talla</th><th class="text-left font-normal" /><th class="text-right font-normal" title="Ejemplares de la muestra">Mue.</th><th class="text-right font-normal" title="Los que corresponden: 1 de cada 5">Esp.</th><th class="text-right font-normal" title="Los cargados en la submuestra">Carg.</th></tr>
              </thead>
              <tbody>
                <tr v-for="x in proporcion.filas" :key="`${x.tallaX10}-${x.sexo}`" :class="x.cargados === x.esperados ? 'text-text-muted' : 'text-warning'" :data-proporcion-fila="`${x.tallaX10}-${x.sexo}`">
                  <td>{{ textoEscalado(x.tallaX10, 1) }}</td><td class="font-sans">{{ NOMBRE_SEXO[x.sexo] }}</td>
                  <td class="text-right">{{ x.muestra }}</td><td class="text-right">{{ x.esperados }}</td><td class="text-right">{{ x.cargados }}</td>
                </tr>
              </tbody>
            </table>
          </details>

          <div data-contenido-ejemplar>
            <p class="eyebrow mb-2">Contenido gástrico<template v-if="filaElegida"> · ejemplar {{ elegida! + 1 }}</template></p>
            <ul v-if="contenidoElegido.length" class="space-y-2.5 text-sm" role="list">
              <li v-for="c in contenidoElegido" :key="c.grupo.codigo">
                <p class="leading-snug"><span class="font-mono font-semibold">{{ c.grupo.codigo }}</span> {{ c.grupo.descripcion }}</p>
                <div class="mt-1 grid grid-cols-2 gap-2">
                  <label class="min-w-0">
                    <span class="text-text-muted text-xs">Porcentaje (%)</span>
                    <input v-model="c.detalle.porcentaje" class="input input-dense input-num h-8!" :data-campo="`porcentaje-${c.grupo.codigo}`"
                      :aria-label="`Porcentaje de ${c.grupo.descripcion}`" inputmode="decimal" maxlength="5" @input="editado('ejemplares')" />
                  </label>
                  <label class="min-w-0">
                    <span class="text-text-muted text-xs">Piezas</span>
                    <input v-model="c.detalle.piezas" class="input input-dense input-num h-8!" :data-campo="`piezas-${c.grupo.codigo}`"
                      :aria-label="`Piezas de ${c.grupo.descripcion}`" inputmode="numeric" maxlength="5" @input="editado('ejemplares')" />
                  </label>
                </div>
              </li>
            </ul>
            <p v-if="contenidoElegido.length && sumaPorcentaje" class="text-text-muted mt-1 text-right font-mono text-xs" :class="{ 'text-error': sumaPorcentaje > 1000 }">
              Suma {{ textoEscalado(sumaPorcentaje, 1) }} %
            </p>
            <p v-else-if="!contenidoElegido.length" class="text-text-muted text-xs">
              {{ filaElegida ? 'Escriba los códigos de los grupos en la columna Contenido; acá se agregan el porcentaje y las piezas (opcionales).' : 'Elija un ejemplar para ver su contenido.' }}
            </p>
          </div>

          <details class="text-xs" data-grupos>
            <summary class="text-text-muted cursor-pointer">Códigos de los grupos</summary>
            <div v-for="[categoria, grupos] in gruposPorCategoria" :key="categoria" class="mt-2">
              <p class="eyebrow mb-1">{{ categoria }}</p>
              <p v-for="g in grupos" :key="g.codigo"><span class="font-mono font-semibold">{{ g.codigo }}</span> {{ g.descripcion }}</p>
            </div>
          </details>

          <label v-if="conInterruptor" class="flex items-center gap-2 text-xs">
            <input v-model="controlLargoPeso" type="checkbox" class="size-4" data-campo="controlLargoPeso" />
            <span>Controlar largo-peso</span>
          </label>

          <div class="border-border flex min-h-0 flex-1 flex-col border-t pt-3">
            <PanelValidacion :hallazgos="hallazgos" registro="la submuestra" @ir="irAlCampo" />
          </div>
        </aside>
      </div>
    </Ventana>
  </div>
</template>

<script setup lang="ts">
// Submuestra de una muestra (BR-SUB): los ejemplares analizados uno por uno (largo, peso, sexo, estadío, repleción y
// contenido gástrico), con el detalle del contenido del ejemplar elegido y la validación al costado.
import {
  controlProporcion, esCalamar, ESTADIOS, estadioMaximo, RAZON_SUBMUESTRA, rangoMuestraMm, replecionesDe, resumenTallas, SEXOS, validarEjemplar, validarProporcion,
  validarCargaPorEjemplares, validarSubmuestra, type Hallazgo
} from '../../domain'
import { computed, onMounted, ref, watchEffect } from 'vue'
import { toast } from 'vue-sonner'
import { catalogos, usarCatalogos } from '../../obs-ui/catalogos'
import { confirmar } from '../../obs-ui/dialogos'
import { useFormulario } from '../../obs-ui/formulario'
import GrillaEjemplares from '../../obs-ui/GrillaEjemplares.vue'
import { numero, textoEscalado, textoKg } from '../../obs-ui/lance'
import { paraGuardar } from '../../obs-ui/lote-muestras'
import { codigoDe, rangoTallas } from '../../obs-ui/muestra'
import PanelValidacion from '../../obs-ui/PanelValidacion.vue'
import { codigosDe, COLUMNA_DE, filasDe, leerFilas, OPCIONALES, type Columna, type Opcional } from '../../obs-ui/submuestra'
import type { EjemplarEntrada } from '../../obs-ui/tipos'
import Ventana from '../../obs-ui/Ventana.vue'
import { relacionesDeControl, useControlLargoPeso } from '../../obs-ui/largoPeso'
import datosMareaService from '../../services/datos-marea.service'

/** `borrador`: la muestra todavía no está guardada; los ejemplares vuelven al formulario de la muestra y se guardan junto con ella. */
const props = defineProps<{
  lote: any
  catalogos: any
  /** La muestra con sus frecuencias */
  muestra: any
  nroLance: number | string
  ejemplares: EjemplarEntrada[]
  borrador?: boolean
  esPropietario: boolean
  campoInicial?: string | null
  registroInicial?: string | null
}>()
const emit = defineEmits<{ cerrar: [guardada?: EjemplarEntrada[]]; actualizado: [] }>()

usarCatalogos(props.catalogos)
const unidad = props.muestra.unidadTalla
const codigoEspecie = codigoDe(props.muestra.especieId)
const maximoEstadio = estadioMaximo(codigoEspecie)
const repleciones = replecionesDe(codigoEspecie)
const resumenMuestra = resumenTallas(props.muestra.frecuencias)
// Muestra por ejemplares: las tallas salen de estos ejemplares, así que no hay un rango ni una proporción con que compararlos
const porEjemplares = props.muestra.cargaPorEjemplares
const rangoMm = porEjemplares ? null : rangoMuestraMm(resumenMuestra.minimaX10, resumenMuestra.maximaX10, props.muestra.intervaloX10, unidad)
// BR-SUB-012: las relaciones largo-peso valen para el largo habitual de la especie, que es el que se mide en ese modo
// En el calamar el control se puede desactivar (época del año); en el resto vale siempre
const conInterruptor = esCalamar(codigoEspecie)
const controlLargoPeso = useControlLargoPeso(() => props.lote, () => emit('actualizado'))
const relaciones = computed(() =>
  props.muestra.modoMedicion === 0 && (!conInterruptor || controlLargoPeso.value) ? relacionesDeControl(props.lote, props.muestra.especieId) : [])
const especie = catalogos.value.especies.find((e) => e.id === props.muestra.especieId)?.nombreVulgar ?? ''
let guardados: EjemplarEntrada[] | undefined

// ── Columnas opcionales: las que se usaron la última vez para la especie, más las que ya tienen datos ──
const OPCIONALES_GUARDADAS = `obs2027.submuestra.columnas.${props.muestra.especieId}`
function leerOpcionales(): Opcional[] {
  try {
    const v = JSON.parse(localStorage.getItem(OPCIONALES_GUARDADAS) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is Opcional => (OPCIONALES as readonly string[]).includes(x) && x !== 'higado' && x !== 'eviscerado') : []
  } catch {
    return []
  }
}
const inicialFilas = filasDe(props.ejemplares, unidad)
const opcionales = ref<Opcional[]>([...new Set([...leerOpcionales(), ...(porEjemplares && props.muestra.modoMedicion === 1 ? ['largoStd' as const] : []), ...OPCIONALES.filter((o) => inicialFilas.some((x) => x[o].trim()))])])
const NOMBRE_OPCIONAL: Record<Opcional, string> = { peso: 'Peso', largoStd: 'Largo estándar', gonada: 'Peso de la gónada', higado: 'Peso del hígado', eviscerado: 'Peso eviscerado' }

// Sexo, estadío y repleción se eligen de una lista: en la celda, el código; en la lista, el código y qué es
const opcionesDe = (lista: readonly { codigo: number; texto: string }[]) => [
  { valor: '', texto: '—', corto: '' },
  ...lista.map((x) => ({ valor: String(x.codigo), texto: `${x.codigo} · ${x.texto}`, corto: String(x.codigo) }))
]
// Cada estadío con su nombre y, al abrir la lista, su descripción (una escala distinta de la de 1 a 5 lleva solo los números)
const opcionesEstadio = [
  { valor: '', texto: '—', corto: '' },
  ...Array.from({ length: maximoEstadio }, (_, i) => {
    // Los nombres son los de los peces; el calamar lleva solo los números
    const e = esCalamar(codigoEspecie) ? undefined : ESTADIOS.find((x) => x.codigo === i + 1)
    return { valor: String(i + 1), texto: e ? `${i + 1} · ${e.nombre}` : String(i + 1), corto: String(i + 1), detalle: e?.descripcion }
  })
]

const columnas = computed(() => {
  const con = (o: Opcional) => opcionales.value.includes(o)
  return [
    { clave: 'largo' as const, titulo: `Largo (${unidad})`, ayuda: 'Largo total' },
    ...(con('largoStd') ? [{ clave: 'largoStd' as const, titulo: `L. est. (${unidad})`, ayuda: 'Largo estándar' }] : []),
    ...(con('peso') ? [{ clave: 'peso' as const, titulo: 'Peso (g)', ayuda: 'Peso total, en gramos' }] : []),
    ...(con('gonada') ? [{ clave: 'gonada' as const, titulo: 'Gónada (g)', ayuda: 'Peso de la gónada' }] : []),
    ...(con('higado') ? [{ clave: 'higado' as const, titulo: 'Hígado (g)', ayuda: 'Peso del hígado' }] : []),
    ...(con('eviscerado') ? [{ clave: 'eviscerado' as const, titulo: 'Evisc. (g)', ayuda: 'Peso eviscerado' }] : []),
    { clave: 'sexo' as const, titulo: 'Sexo', ayuda: `Sexo: ${SEXOS.map((s) => `${s.codigo} ${s.texto.toLowerCase()}`).join(', ')}`, ancho: 'w-20',
      opciones: opcionesDe(SEXOS) },
    { clave: 'estadio' as const, titulo: 'Est.', ayuda: `Estadío de madurez, de 1 a ${maximoEstadio}`, ancho: 'w-20', opciones: opcionesEstadio },
    { clave: 'replecion' as const, titulo: 'Repl.', ayuda: `Repleción: ${repleciones.map((r) => `${r.codigo} ${r.texto.toLowerCase()}`).join(', ')}`,
      ancho: 'w-20', opciones: opcionesDe(repleciones) },
    { clave: 'contenido' as const, titulo: 'Contenido', ayuda: 'Contenido gástrico: códigos de los grupos', ancho: 'w-40', texto: true },
    { clave: 'comentarios' as const, titulo: 'Comentarios', ayuda: 'Comentarios (F2)', ancho: 'w-44', texto: true }
  ]
})

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial: () => ({ filas: filasDe(props.ejemplares, unidad) }),
  esAlta: () => false,
  foco: () => 'ejemplares',
  preparar: (f) => {
    const { ejemplares, invalidos } = leerFilas(f.filas, unidad)
    const problemas = [...invalidos, ...revisar(ejemplares).filter((h) => h.nivel === 'error').map((h) => ({ campo: h.campo, mensaje: h.mensaje }))]
    return {
      problemas,
      guardar: async () => {
        const limpios = ejemplares.map(({ fila: _f, ...e }) => e)
        if (!props.borrador) {
          await datosMareaService.guardar(props.lote.id, 'imp_muestras', { id: props.muestra.id, datos: { ejemplares: paraGuardar(limpios) } })
          toast.success('Submuestra guardada.')
          emit('actualizado')
        }
        guardados = limpios
        localStorage.setItem(OPCIONALES_GUARDADAS, JSON.stringify(opcionales.value))
      }
    }
  },
  confirmarAntes: async (f) => {
    const advertencias = revisar(leerFilas(f.filas, unidad).ejemplares).filter((h) => h.nivel === 'advertencia')
    if (!advertencias.length) return null
    const si = await confirmar(`${advertencias.map((h) => `• ${h.mensaje}`).join('\n')}\n\n¿Guardar igual?`, {
      titulo: 'Datos para revisar', aceptar: 'Guardar igual', cancelar: 'Revisar', porDefecto: 'cancelar'
    })
    return si ? null : advertencias[0]!.campo
  },
  cerrar: () => emit('cerrar', guardados)
})

/** Las reglas de cada ejemplar, marcadas en su celda, y las del conjunto. */
function revisar(ejemplares: ReturnType<typeof leerFilas>['ejemplares']): (Hallazgo & { campo: string })[] {
  const numerados = ejemplares.map((e, i) => ({ ...e, nroEjemplar: i + 1 }))
  return [
    // BR-SUB-014 a 016: si la muestra se arma con estos ejemplares, cada uno necesita su largo (y su estadío)
    ...numerados.flatMap((e) =>
      [...validarEjemplar(e, { codigoEspecie, estadioMaximo: maximoEstadio, rangoMm, relaciones: relaciones.value }), ...(porEjemplares ? validarCargaPorEjemplares([e], props.muestra) : [])]
        .map((h) => ({ ...h, campo: `${e.fila}-${COLUMNA_DE[h.campo ?? ''] ?? 'largo'}` }))
    ),
    // BR-SUB-009 y 013: la proporción 1 de cada 5 se controla sobre lo cargado, que se carga en el orden en que aparecen
    ...(numerados.length && !porEjemplares ? validarProporcion(controlProporcion(props.muestra.frecuencias, numerados, props.muestra.intervaloX10, unidad).filas) : []).map((h) => ({
      ...h,
      campo: 'ejemplares'
    })),
    ...validarSubmuestra(numerados, { tipoMuestra: props.muestra.origen === 1 ? 2 : 1, pesoMuestraG: props.muestra.pesoMuestraG }).map((h) => ({
      ...h,
      campo: 'ejemplares'
    }))
  ]
}

const lectura = computed(() => leerFilas(f.filas, unidad))
const hallazgos = computed(() => [
  ...lectura.value.invalidos.map((i) => ({ nivel: 'error' as const, mensaje: i.mensaje, campo: i.campo })),
  ...revisar(lectura.value.ejemplares)
].toSorted((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'error' ? -1 : 1)))

// Ejemplares cargados frente a los que corresponden por talla y sexo (1 de cada 5 de la muestra)
const proporcion = computed(() => porEjemplares ? { filas: [], fuera: 0, sinLargo: 0, esperados: 0, cargados: 0 } : controlProporcion(props.muestra.frecuencias, lectura.value.ejemplares, props.muestra.intervaloX10, unidad))
/** Tallas y sexos donde lo cargado no es lo esperado: el total puede coincidir porque unas faltan y otras sobran. */
const distintas = computed(() => proporcion.value.filas.filter((x) => x.cargados !== x.esperados).length)
const NOMBRE_SEXO = { 1: 'Machos', 2: 'Hembras', 3: 'Indet.' } as const

const resumen = computed(() => {
  const e = lectura.value.ejemplares
  const cuenta = (sexo: number) => e.filter((x) => x.sexo === sexo).length
  const pesoG = e.reduce((s, x) => s + (x.pesoTotalGX10 ?? 0), 0)
  return { total: e.length, machos: cuenta(1), hembras: cuenta(2), indeterminados: cuenta(3), pesoX10: pesoG }
})

// ── Contenido gástrico del ejemplar elegido ─────────────────────────────────
const elegida = ref<number | null>(null)
const filaElegida = computed(() => (elegida.value === null ? null : (f.filas[elegida.value] ?? null)))
// Cada grupo escrito en la celda tiene su renglón de detalle (porcentaje y piezas), aunque quede vacío
watchEffect(() => {
  const fila = filaElegida.value
  if (!fila) return
  for (const { codigo } of codigosDe(fila.contenido))
    if (codigo && !fila.detalle.some((x) => x.codigo === codigo)) fila.detalle.push({ codigo, porcentaje: '', piezas: '' })
})
const contenidoElegido = computed(() => {
  const fila = filaElegida.value
  if (!fila) return []
  return codigosDe(fila.contenido).flatMap(({ codigo }) => {
    const grupo = catalogos.value.gruposContenido.find((g) => g.codigo === codigo)
    const detalle = fila.detalle.find((x) => x.codigo === codigo)
    return grupo && detalle ? [{ grupo, detalle }] : []
  })
})
const sumaPorcentaje = computed(() => contenidoElegido.value.reduce((s, c) => s + (Number(numero(c.detalle.porcentaje, 1)) || 0), 0))

/** Grupos del catálogo por categoría, como referencia de los códigos. */
const gruposPorCategoria = computed(() => {
  const m = new Map<string, { codigo: string; descripcion: string }[]>()
  for (const g of catalogos.value.gruposContenido) m.set(g.categoria, [...(m.get(g.categoria) ?? []), g])
  return [...m]
})

function cambiarOpcional(o: Opcional) {
  opcionales.value = opcionales.value.includes(o) ? opcionales.value.filter((x) => x !== o) : [...opcionales.value, o]
}
const enUso = (o: Opcional) => f.filas.some((x) => x[o].trim())
/** Hígado y eviscerado no se piden en el protocolo por ahora: se ofrecen solo si el registro ya tiene esos datos. */
const NO_PEDIDAS: readonly Opcional[] = ['higado', 'eviscerado']
const ofrecidas = computed(() => OPCIONALES.filter((o) => !NO_PEDIDAS.includes(o) || enUso(o)))

const grilla = ref<InstanceType<typeof GrillaEjemplares> | null>(null)
function irAlCampo(campo: string) {
  const m = /^(\d+)-(\w+)$/.exec(campo)
  if (m) return void grilla.value?.enfocar(Number(m[1]), m[2] as Columna)
  void grilla.value?.entrar()
}
const errorDeGrilla = computed(() => Object.entries(errores.value).find(([c]) => /^\d+-/.test(c))?.[1])
const kg = (gX10: number) => textoEscalado(Math.round(gX10 / 10), 3)
onMounted(async () => {
  await iniciar()
  if (!props.campoInicial) return
  const i = props.ejemplares.findIndex((e) => e.id === props.registroInicial)
  const columna = COLUMNA_DE[props.campoInicial] ?? 'largo'
  setTimeout(() => irAlCampo(i < 0 ? 'ejemplares' : `${i}-${columna}`))
})
</script>
