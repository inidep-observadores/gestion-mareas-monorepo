<script setup lang="ts">
// Elegir de un catálogo largo (buques, puertos, especies) escribiendo parte del nombre o del código.
// El valor es el id; vacío ('') indica un texto que no corresponde a ninguna opción.
//
// La lista de sugerencias es propia (no un <datalist>): la del navegador la dibuja Windows con sus
// colores, sin respetar el tema elegido (en el modo nocturno salía blanca), y con cientos de opciones
// podía trabar la app.
//
// Las opciones `frecuentes` (las especies ya usadas en la marea) salen primero, marcadas con una
// estrella; la cruz o Mayús+Supr las saca de las frecuentes (`quitarFrecuente`).
import { ChevronDown, Star, X } from 'lucide-vue-next'
import { computed, ref, useId, watch } from 'vue'
import Desplegable from './Desplegable.vue'
import { sonarError } from './sonido'

export interface Opcion {
  id: string
  texto: string
  /** Va entre paréntesis después del texto, con otra letra (el nombre científico). */
  detalle?: string
  /** También se busca por esto, aunque no se muestre (el código INIDEP). */
  claves?: string
}

const props = defineProps<{
  nombre: string
  etiqueta: string
  opciones: Opcion[]
  frecuentes?: string[]
  /** Las frecuentes incluyen las de otras mareas: cambian los rótulos */
  deVariasMareas?: boolean
  /**
   * Opciones que no se ofrecen (ya usadas en otro renglón), con el porqué. Lo escrito igual se reconoce,
   * para que el formulario avise en vez de tomar otra parecida.
   */
  ocupadas?: Map<string, string>
  error?: string
  deshabilitado?: boolean
  /** El rótulo ya está a la vista (grillas): solo se usa como nombre accesible. */
  sinRotulo?: boolean
  /** Sin la cruz para sacar de las frecuentes. */
  sinQuitar?: boolean
}>()
const modelo = defineModel<string | null>({ required: true })
const emit = defineEmits<{ editado: []; quitarFrecuente: [id: string] }>()

/** Sugerencias a la vista como máximo: el resto aparece al escribir más. */
const MAXIMO = 60

const idLista = useId()
const enMareas = computed(() => (props.deVariasMareas ? 'las mareas' : 'la marea'))
const campo = ref<HTMLInputElement | null>(null)
const ancla = ref<HTMLElement | null>(null)
const desplegable = ref<InstanceType<typeof Desplegable> | null>(null)

const completo = (o: Opcion) => (o.detalle ? `${o.texto} (${o.detalle})` : o.texto)
const opcionDe = (id: string | null) => props.opciones.find((o) => o.id === id)
const textoDe = (id: string | null) => {
  const o = opcionDe(id)
  return o ? completo(o) : ''
}
const texto = ref(textoDe(modelo.value))
watch(modelo, (id) => {
  if (id) texto.value = textoDe(id)
  // Vaciado desde afuera (un alta nueva)
  else if (id === null && resolver(texto.value) !== null) texto.value = ''
})

/** Sin mayúsculas ni tildes, para buscar. */
const normal = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
type Normal = Opcion & { visible: string; buscar: string; frecuente: boolean }
const normales = computed<Normal[]>(() => {
  const frecuentes = new Set(props.frecuentes)
  const todas = props.opciones.map((o) => {
    const visible = normal(completo(o))
    return { ...o, visible, buscar: o.claves ? `${visible} ${normal(o.claves)}` : visible, frecuente: frecuentes.has(o.id) }
  })
  // Las frecuentes primero, cada grupo en el orden del catálogo
  return [...todas.filter((o) => o.frecuente), ...todas.filter((o) => !o.frecuente)]
})

/** Lo escrito corresponde a una opción si es su texto o si solo una opción lo contiene. */
function resolver(escrito: string): string | null {
  const buscado = normal(escrito)
  if (!buscado) return null
  const exacta = normales.value.find((o) => o.visible === buscado)
  if (exacta) return exacta.id
  const parciales = normales.value.filter((o) => o.buscar.includes(buscado))
  return parciales.length === 1 ? parciales[0]!.id : ''
}

// ── Lista de sugerencias ────────────────────────────────────────────────────
const abierta = ref(false)
const activa = ref(-1)
/** Lo que se busca: vacío muestra todo (al abrir con Alt+↓ o el botón). */
const filtro = ref('')

/** Lo que se ofrece en la lista. */
const ofrecidas = computed(() => normales.value.filter((o) => !props.ocupadas?.has(o.id)))
/** Sin nada que ofrecer: por qué, si lo buscado es una opción ocupada. */
const motivoOcupada = computed(() => {
  const buscado = normal(filtro.value)
  return buscado ? normales.value.find((o) => props.ocupadas?.has(o.id) && o.buscar.includes(buscado)) : undefined
})

const coincidencias = computed(() => {
  const buscado = normal(filtro.value)
  const lista = ofrecidas.value
  if (!buscado) {
    const frecuentes = lista.filter((o) => o.frecuente).length
    return { opciones: lista.slice(0, frecuentes + MAXIMO), total: lista.length }
  }
  // Primero la exacta, después las que empiezan así y al final las que lo contienen; las frecuentes van
  // delante dentro de cada grupo (así vienen de `lista`), no por encima de una que empieza con lo escrito
  const empiezan: Normal[] = []
  const contienen: Normal[] = []
  let exacta: Normal | undefined
  for (const o of lista) {
    if (o.visible === buscado) exacta = o
    else if (o.buscar.startsWith(buscado)) empiezan.push(o)
    else if (o.buscar.includes(buscado)) contienen.push(o)
  }
  const todas = [...(exacta ? [exacta] : []), ...empiezan, ...contienen]
  return { opciones: todas.slice(0, MAXIMO), total: todas.length }
})

function abrir(conFiltro: string) {
  filtro.value = conFiltro
  abierta.value = true
  // Con algo escrito se marca la primera; sin nada, la elegida (si hay)
  const elegida = coincidencias.value.opciones.findIndex((o) => o.id === modelo.value)
  activa.value = conFiltro.trim() ? 0 : elegida
  mostrarActiva()
}
function cerrar() {
  abierta.value = false
  activa.value = -1
}

const mostrarActiva = () => desplegable.value?.mostrar(`[data-indice="${activa.value}"]`)

function elegir(o: Opcion) {
  texto.value = completo(o)
  modelo.value = o.id
  emit('editado')
  cerrar()
}

function quitar(o: Normal) {
  emit('quitarFrecuente', o.id)
  campo.value?.focus()
}

// ── Campo ───────────────────────────────────────────────────────────────────
const enfocado = ref(false)

function alEscribir() {
  const id = resolver(texto.value)
  // Mientras escribe solo se toma una coincidencia exacta
  modelo.value = id && normal(textoDe(id)) === normal(texto.value) ? id : texto.value.trim() ? '' : null
  emit('editado')
  if (texto.value.trim()) abrir(texto.value)
  else cerrar()
}

function alSalir() {
  enfocado.value = false
  cerrar()
  modelo.value = resolver(texto.value)
  if (modelo.value) texto.value = textoDe(modelo.value)
  // Lo tecleado no está en la lista
  else if (texto.value.trim()) sonarError()
}

function teclas(e: KeyboardEvent) {
  // ↓ con la lista cerrada la abre (también Alt+↓); las demás flechas siguen recorriendo el formulario
  if (e.key === 'ArrowDown' && !e.shiftKey && !e.ctrlKey && !abierta.value) {
    e.preventDefault()
    abrir('')
    return
  }
  if (!abierta.value) return
  const cantidad = coincidencias.value.opciones.length
  const marcada = coincidencias.value.opciones[activa.value]
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    // Mientras la lista está abierta, las flechas la recorren (no pasan al campo siguiente)
    e.preventDefault()
    if (!cantidad) return
    activa.value = (activa.value + (e.key === 'ArrowDown' ? 1 : -1) + cantidad) % cantidad
    mostrarActiva()
  } else if (e.key === 'Enter') {
    // Elige la marcada; Enter sigue de largo y pasa al campo siguiente, como en el resto
    if (marcada) elegir(marcada)
    else cerrar()
  } else if (e.key === 'Escape') {
    // Cierra la lista sin cerrar el formulario
    e.preventDefault()
    e.stopPropagation()
    cerrar()
  } else if (e.key === 'Tab') {
    if (marcada && texto.value.trim()) elegir(marcada)
  } else if (e.key === 'Delete' && e.shiftKey && marcada?.frecuente && !props.sinQuitar) {
    e.preventDefault()
    quitar(marcada)
  }
}

function alternar() {
  if (props.deshabilitado) return
  if (abierta.value) cerrar()
  else abrir('')
  campo.value?.focus()
}

// Mientras elige en la lista abierta, todavía no es un error
const mensaje = computed(() => props.error ?? (modelo.value === '' && !abierta.value ? 'Elija una opción de la lista' : undefined))
const idActiva = computed(() => (activa.value >= 0 ? `${idLista}-${activa.value}` : undefined))
/** Fuera del foco, la opción elegida se ve con su detalle en otra letra (en el campo no se puede). */
const elegida = computed(() => (!enfocado.value && modelo.value ? opcionDe(modelo.value) : undefined))
const conFrecuentes = computed(() => !normal(filtro.value) && ofrecidas.value[0]?.frecuente)
</script>

<template>
  <label class="block min-w-0">
    <span class="field-label" :class="{ 'sr-only': sinRotulo }">{{ etiqueta }}</span>
    <span ref="ancla" class="relative block">
      <input
        ref="campo"
        v-model="texto"
        role="combobox"
        autocomplete="off"
        spellcheck="false"
        class="input input-dense pr-8"
        :class="{ 'input-error': mensaje, 'text-transparent': elegida?.detalle }"
        :data-campo="nombre"
        :title="texto"
        :disabled="deshabilitado"
        :aria-invalid="!!mensaje"
        :aria-expanded="abierta"
        :aria-controls="idLista"
        aria-autocomplete="list"
        :aria-activedescendant="abierta ? idActiva : undefined"
        @focus="enfocado = true"
        @input="alEscribir"
        @keydown="teclas"
        @blur="alSalir"
      />
      <span v-if="elegida?.detalle" class="campo-formato" aria-hidden="true">
        {{ elegida.texto }} (<span class="nombre-cientifico">{{ elegida.detalle }}</span>)
      </span>
      <button
        type="button"
        tabindex="-1"
        class="campo-accion right-0"
        :aria-label="`Ver las opciones de ${etiqueta}`"
        :disabled="deshabilitado"
        @mousedown.prevent="alternar"
      >
        <ChevronDown class="size-4 transition" :class="{ 'rotate-180': abierta }" aria-hidden="true" />
      </button>
    </span>
    <span v-if="mensaje" class="text-error mt-1 block text-xs leading-snug" role="status">{{ mensaje }}</span>

    <Desplegable ref="desplegable" :ancla="ancla" :abierta="abierta" :ancho-minimo="300" @cerrar="cerrar">
      <div :id="idLista" role="listbox" :aria-label="etiqueta" class="py-1">
        <div v-if="conFrecuentes" class="opcion-grupo">Usadas en {{ enMareas }}</div>
        <template v-for="(o, i) in coincidencias.opciones" :key="o.id">
          <div v-if="conFrecuentes && i > 0 && !o.frecuente && coincidencias.opciones[i - 1]!.frecuente" class="opcion-grupo">Todas</div>
          <div
            :id="`${idLista}-${i}`"
            role="option"
            :data-indice="i"
            :data-frecuente="o.frecuente || undefined"
            :aria-selected="i === activa"
            class="opcion flex items-center gap-1.5"
            :class="{ 'opcion-actual': o.id === modelo }"
            @mousemove="activa = i"
            @click="elegir(o)"
          >
            <Star v-if="o.frecuente" class="size-3 shrink-0 fill-current opacity-70" :aria-label="`Usada en ${enMareas}`" />
            <span class="min-w-0 flex-1 truncate">
              {{ o.texto }}<template v-if="o.detalle"> (<span class="nombre-cientifico">{{ o.detalle }}</span>)</template>
            </span>
            <button
              v-if="o.frecuente && !sinQuitar"
              type="button"
              tabindex="-1"
              class="opcion-quitar"
              :title="`Quitar de las usadas en ${enMareas} (Mayús+Supr)`"
              :aria-label="`Quitar ${o.texto} de las usadas en ${enMareas}`"
              @mousedown.prevent
              @click.stop="quitar(o)"
            >
              <X class="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </template>
        <div v-if="!coincidencias.opciones.length" class="opcion-nota" data-sin-opciones>
          {{ motivoOcupada ? `${motivoOcupada.texto}: ${ocupadas!.get(motivoOcupada.id)}` : 'Ninguna opción coincide' }}
        </div>
        <div v-else-if="coincidencias.total > coincidencias.opciones.length" class="opcion-nota">
          {{ coincidencias.total - coincidencias.opciones.length }} más: siga escribiendo para acotar
        </div>
      </div>
    </Desplegable>
  </label>
</template>
