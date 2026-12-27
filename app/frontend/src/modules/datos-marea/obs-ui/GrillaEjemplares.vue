<script setup lang="ts">
// Ejemplares de la submuestra, uno por renglón, como en el formulario 0034. Enter avanza a la columna siguiente y,
// desde el contenido gástrico (o los comentarios), al ejemplar siguiente; las flechas recorren la grilla, Tab sale de
// ella e Ins agrega un ejemplar. Los comentarios se saltean: se entra con el mouse o con F2. Una sola celda está en la tabulación, para entrar con Tab o las flechas. Las columnas
// de códigos (sexo, estadío, repleción) son desplegables: se teclea el código (no entra uno que no sea de la planilla)
// o se elige de la lista, que se abre con Espacio, Alt+↓ o F4 y muestra cada código con su descripción.
import { Trash2 } from 'lucide-vue-next'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import CampoOpciones, { type OpcionFija } from './CampoOpciones.vue'
import { codigosDe, filaVacia, type Columna, type FilaEjemplar } from './submuestra'

const props = defineProps<{
  columnas: { clave: Columna; titulo: string; ayuda?: string; ancho?: string; texto?: boolean; opciones?: OpcionFija<string>[] }[]
  errores: Record<string, string>
}>()
const filas = defineModel<FilaEjemplar[]>({ required: true })
const emit = defineEmits<{ editado: []; elegida: [fila: number] }>()
const contenedor = useTemplateRef<HTMLElement>('contenedor')

const claves = computed(() => props.columnas.map((c) => c.clave))
/** Las columnas que recorre el teclado: los comentarios se cargan poco y se saltean. */
const recorridas = computed<Columna[]>(() => claves.value.filter((c) => c !== 'comentarios'))

// ── Columnas de códigos: un código que no está en la lista no se elige, y se dice cuáles hay ──
const rechazo = ref('')
function rechazada(tecla: string, c: (typeof props.columnas)[number]) {
  rechazo.value = `«${tecla}» no es un código válido. ${c.ayuda ?? ''}`.trim()
}

const ultimaCelda = ref<{ fila: number; columna: string } | null>(null)
const entrada = computed(() => {
  const u = ultimaCelda.value
  if (u && u.fila < filas.value.length && recorridas.value.includes(u.columna as Columna)) return u
  return { fila: Math.max(filas.value.length - 1, 0), columna: claves.value[0]! }
})
const tabulacion = (fila: number, columna: string) => (entrada.value.fila === fila && entrada.value.columna === columna ? 0 : -1)

function alEnfocar(e: FocusEvent, fila: number, columna: string) {
  ultimaCelda.value = { fila, columna }
  rechazo.value = ''
  emit('elegida', fila)
  ;(e.target as HTMLInputElement).select()
}

async function enfocar(fila: number, columna: string) {
  await nextTick()
  const el = contenedor.value?.querySelector<HTMLInputElement>(`[data-celda="${fila}-${columna}"]`)
  el?.focus()
  el?.select()
  el?.scrollIntoView({ block: 'nearest' })
}

function agregar() {
  filas.value.push(filaVacia())
  emit('editado')
}

/** Al entrar a la grilla: en el primer ejemplar vacío, o uno nuevo al final. */
async function entrar() {
  if (!filas.value.length || Object.entries(filas.value.at(-1)!).some(([c, v]) => c !== 'detalle' && c !== 'id' && String(v).trim())) agregar()
  await enfocar(filas.value.length - 1, claves.value[0]!)
}
defineExpose({ entrar, enfocar })

/** Enter desde el contenido gástrico (o lo que esté después) pasa al ejemplar siguiente. */
const finDeRenglon = (columna: string) => claves.value.indexOf(columna as Columna) >= claves.value.indexOf('contenido')

async function teclas(e: KeyboardEvent, i: number, columna: Columna) {
  // F2: los comentarios del ejemplar, desde cualquiera de sus columnas
  if (e.key === 'F2') {
    e.preventDefault()
    return enfocar(i, 'comentarios')
  }
  // Lo que ya atendió la lista abierta de un desplegable (las flechas, Esc) no lo mueve la grilla
  if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return
  const j = claves.value.indexOf(columna)
  if (e.key === 'Enter') {
    e.preventDefault()
    if (!finDeRenglon(columna) && j < claves.value.length - 1) return enfocar(i, claves.value[j + 1]!)
    if (i === filas.value.length - 1) agregar()
    return enfocar(i + 1, claves.value[0]!)
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (i === filas.value.length - 1) agregar()
    return enfocar(i + 1, columna)
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (i > 0) return enfocar(i - 1, columna)
    return
  }
  if (e.key === 'Insert') {
    e.preventDefault()
    agregar()
    return enfocar(filas.value.length - 1, claves.value[0]!)
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const el = e.target as HTMLInputElement
    const todo = el.selectionStart === 0 && el.selectionEnd === el.value.length
    const extremo = e.key === 'ArrowLeft' ? el.selectionStart === 0 && el.selectionEnd === 0 : el.selectionStart === el.value.length
    if (!todo && !extremo) return
    // A la derecha no se llega a los comentarios; a la izquierda se sale de ellos al contenido
    const destino = e.key === 'ArrowLeft' ? claves.value[j - 1] : recorridas.value[j + 1]
    if (!destino) return
    e.preventDefault()
    return enfocar(i, destino)
  }
}

/** Al salir del contenido, los códigos quedan como en el catálogo («euf» → «EUF»). */
function normalizar(f: FilaEjemplar, columna: Columna) {
  if (columna !== 'contenido') return
  const texto = codigosDe(f.contenido).map((c) => c.codigo ?? c.escrito).join(' ')
  if (texto !== f.contenido) f.contenido = texto
}

function quitar(i: number) {
  filas.value.splice(i, 1)
  emit('editado')
}
</script>

<template>
  <div class="border-border flex min-h-0 flex-col overflow-hidden rounded-xl border" data-grilla-ejemplares>
    <div ref="contenedor" class="max-h-[52vh] min-h-40 overflow-auto">
      <table class="max-sm:min-w-[40rem] data-table w-full table-fixed">
        <thead class="bg-surface sticky top-0 z-10">
          <tr>
            <th class="w-12 text-right">Nº</th>
            <th v-for="c in columnas" :key="c.clave" :class="[c.ancho, { 'text-left!': c.texto }]" :title="c.ayuda">{{ c.titulo }}</th>
            <th class="w-14" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(f, i) in filas" :key="i" :data-fila="i">
            <td class="text-text-muted text-right font-mono">{{ i + 1 }}</td>
            <td v-for="c in columnas" :key="c.clave">
              <div v-if="c.opciones" @keydown="teclas($event, i, c.clave)">
                <CampoOpciones v-model="f[c.clave]" :opciones="c.opciones" :etiqueta="`${c.ayuda ?? c.titulo}, ejemplar ${i + 1}`" sin-rotulo
                  :nombre="`${i}-${c.clave}`" :celda="`${i}-${c.clave}`" :tabulacion="tabulacion(i, c.clave)"
                  :clase-campo="['scroll-mt-12 scroll-mb-16 font-mono', { 'input-error': errores[`${i}-${c.clave}`] }]"
                  @enfocado="alEnfocar($event, i, c.clave)" @editado="(rechazo = '', emit('editado'))" @rechazada="rechazada($event, c)" />
              </div>
              <input v-else v-model="f[c.clave]" class="input input-dense scroll-mt-12 scroll-mb-16" :class="[c.texto ? 'font-mono' : 'input-num', { 'input-error': errores[`${i}-${c.clave}`] }]"
                :data-celda="`${i}-${c.clave}`" :data-campo="`${i}-${c.clave}`" :aria-label="`${c.ayuda ?? c.titulo}, ejemplar ${i + 1}`"
                :inputmode="c.texto ? 'text' : 'decimal'" :maxlength="c.clave === 'comentarios' ? 300 : c.texto ? 60 : 8" spellcheck="false"
                :tabindex="tabulacion(i, c.clave)" @focus="alEnfocar($event, i, c.clave)" @input="emit('editado')" @blur="normalizar(f, c.clave)" @keydown="teclas($event, i, c.clave)" />
            </td>
            <td>
              <button type="button" tabindex="-1" class="btn-ghost btn-dense text-error" :aria-label="`Quitar el ejemplar ${i + 1}`" @click="quitar(i)">
                <Trash2 class="size-4" aria-hidden="true" />
              </button>
            </td>
          </tr>
        </tbody>
        <tfoot class="bg-surface sticky bottom-0">
          <tr>
            <td :colspan="columnas.length + 2" class="text-left">
              <div class="flex items-center gap-3">
                <button type="button" class="btn-secondary btn-dense" data-campo="ejemplares" @click="entrar">Cargar ejemplares</button>
                <p v-if="rechazo" class="text-error text-xs" role="alert" data-codigo-rechazado>{{ rechazo }}</p>
              </div>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
</template>
