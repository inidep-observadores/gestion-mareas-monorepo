<script setup lang="ts">
// Carga de tallas por teclado: Enter avanza a la columna siguiente y, desde la última, a la talla siguiente, que se
// propone sola sumando el intervalo. Las flechas recorren la grilla; Tab sale de ella; Ins agrega una talla.
// En la muestra con estadío, machos y hembras se escriben como en la planilla: el estadío de cada ejemplar, uno tras otro.
import { leerEstadios } from '../domain'
import { Trash2 } from 'lucide-vue-next'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { numero, textoEscalado } from './lance'
import { filaVacia, type Conteo, type FilaTalla } from './muestra'

const props = defineProps<{
  /** Columnas de conteo a la vista, en orden. */
  columnas: { clave: Conteo; titulo: string; ayuda?: string }[]
  intervaloX10: number | null
  unidad: string
  errores: Record<string, string>
  /** Muestra con estadío: el último estadío de la escala. */
  estadios?: number | null
  /** La talla más grande que admite la planilla (en décimas): no se proponen filas más allá. */
  maximaX10?: number
  /** Con una sola columna de conteo, el total de cada fila la repetiría. */
  sinTotal?: boolean
}>()
const filas = defineModel<FilaTalla[]>({ required: true })
const emit = defineEmits<{ editado: [] }>()
const contenedor = useTemplateRef<HTMLElement>('contenedor')

/** Fondo de la columna según el sexo, para distinguirlas de un vistazo (indeterminados: sin color). */
const colorDe = (clave: Conteo) => (/^(machos|langostinoMachos)/.test(clave) ? 'col-macho' : /^(hembras|langostinoHembras)/.test(clave) ? 'col-hembra' : '')

const claves = computed(() => ['talla', ...props.columnas.map((c) => c.clave)])
const entero = (t: string) => {
  const n = numero(t, 0)
  return n === null || Number.isNaN(n) ? 0 : n
}
const conEstadio = (c: Conteo) => !!props.estadios && (c === 'machos' || c === 'hembras')
/** Los ejemplares de una celda: el número escrito o, con estadío, cuántos estadíos válidos tiene. */
const cantidad = (f: FilaTalla, c: Conteo) => (conEstadio(c) ? leerEstadios(f[c], props.estadios!).ejemplares : entero(f[c]))
/** Los conteos de langostino son parte de machos y hembras: el total es M + H + I. */
const totalDe = (f: FilaTalla) => cantidad(f, 'machos') + cantidad(f, 'hembras') + cantidad(f, 'indeterminados')
const totales = computed(() => Object.fromEntries(props.columnas.map((c) => [c.clave, filas.value.reduce((s, f) => s + cantidad(f, c.clave), 0)])))
const total = computed(() => filas.value.reduce((s, f) => s + totalDe(f), 0))
const repetidas = computed(() => {
  const vistas = new Set<number>()
  return new Set(filas.value.map((f) => numero(f.talla, 1)).filter((t): t is number => t !== null && !Number.isNaN(t) && (vistas.has(t) || !vistas.add(t))))
})
const repetida = (f: FilaTalla) => {
  const t = numero(f.talla, 1)
  return t !== null && repetidas.value.has(t)
}

// Una sola celda está en la tabulación (la última que tuvo el foco, o la de carga de la última talla): con Tab, Mayús+Tab
// o las flechas desde el campo anterior o el siguiente se entra a la grilla por ahí; adentro, las flechas y Enter.
const ultimaCelda = ref<{ fila: number; columna: string } | null>(null)
const entrada = computed(() => {
  const u = ultimaCelda.value
  if (u && u.fila < filas.value.length && claves.value.includes(u.columna)) return u
  const fila = filas.value.length - 1
  return { fila, columna: filas.value[fila]?.talla ? (claves.value[1] ?? 'talla') : 'talla' }
})
const tabulacion = (fila: number, columna: string) => (entrada.value.fila === fila && entrada.value.columna === columna ? 0 : -1)

/** Al tomar el foco: recuerda la celda y, en las de estadíos, deja el cursor al final para seguir anotando. */
function alEnfocar(e: FocusEvent, fila: number, columna: string) {
  ultimaCelda.value = { fila, columna }
  const el = e.target as HTMLInputElement
  if (el.dataset.estadios !== undefined) el.setSelectionRange(el.value.length, el.value.length)
  else el.select()
}

async function enfocar(fila: number, columna: string) {
  await nextTick()
  const el = contenedor.value?.querySelector<HTMLInputElement>(`[data-celda="${fila}-${columna}"]`)
  el?.focus()
  // En una celda de estadíos se sigue anotando al final; en las demás, lo escrito se reemplaza
  if (el?.dataset.estadios !== undefined) el.setSelectionRange(el.value.length, el.value.length)
  else el?.select()
  el?.scrollIntoView({ block: 'nearest' })
}

/** La talla que sigue a la última escrita, según el intervalo. */
function siguiente(): string {
  for (const f of filas.value.toReversed()) {
    const t = numero(f.talla, 1)
    if (t !== null && !Number.isNaN(t) && props.intervaloX10) return textoEscalado(t + props.intervaloX10, 1)
  }
  return ''
}

function agregar() {
  const talla = siguiente()
  if (props.maximaX10 && (numero(talla, 1) ?? 0) > props.maximaX10) return
  filas.value.push(filaVacia(talla))
  emit('editado')
}

/** Al entrar a la grilla: en el primer conteo de la última fila si la talla ya está puesta. */
async function entrar() {
  if (!filas.value.length) agregar()
  const ultima = filas.value.length - 1
  await enfocar(ultima, filas.value[ultima]!.talla ? claves.value[1]! : 'talla')
}
defineExpose({ entrar, enfocar })

async function teclas(e: KeyboardEvent, i: number, columna: string) {
  if (e.ctrlKey || e.altKey || e.metaKey) return
  const j = claves.value.indexOf(columna)
  if (e.key === 'Enter') {
    e.preventDefault()
    if (j < claves.value.length - 1) return enfocar(i, claves.value[j + 1]!)
    if (i === filas.value.length - 1) agregar()
    if (i === filas.value.length - 1) return
    // En la talla siguiente, directo a los conteos si la talla se propuso
    return enfocar(i + 1, filas.value[i + 1]!.talla ? claves.value[1]! : 'talla')
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (i === filas.value.length - 1) agregar()
    if (i === filas.value.length - 1) return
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
    return enfocar(filas.value.length - 1, filas.value.at(-1)!.talla ? claves.value[1]! : 'talla')
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const el = e.target as HTMLInputElement
    const todo = el.selectionStart === 0 && el.selectionEnd === el.value.length
    const extremo = e.key === 'ArrowLeft' ? el.selectionStart === 0 && el.selectionEnd === 0 : el.selectionStart === el.value.length
    if (!todo && !extremo) return
    const destino = claves.value[j + (e.key === 'ArrowLeft' ? -1 : 1)]
    if (!destino) return
    e.preventDefault()
    return enfocar(i, destino)
  }
}

function quitar(i: number) {
  filas.value.splice(i, 1)
  emit('editado')
}
</script>

<template>
  <div class="border-border flex min-h-0 flex-col overflow-hidden rounded-xl border" data-grilla-tallas>
    <!-- Una sola celda en la tabulación: Tab entra a la grilla y, desde adentro, sale de ella -->
    <div ref="contenedor" class="max-h-[46vh] min-h-40 overflow-auto">
      <table class="max-sm:min-w-[34rem] data-table w-full table-fixed">
        <thead class="bg-surface sticky top-0 z-10">
          <tr>
            <th class="w-24">Talla ({{ unidad }})</th>
            <th v-for="c in columnas" :key="c.clave" :class="colorDe(c.clave)" :title="c.ayuda">{{ c.titulo }}</th>
            <th v-if="!sinTotal" class="w-20 text-right">Total</th>
            <th class="w-16" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(f, i) in filas" :key="i" :data-fila="i">
            <td>
              <input v-model="f.talla" class="input input-dense input-num scroll-mt-12 scroll-mb-16" :class="{ 'input-error': repetida(f) || errores[`${i}-talla`] }"
                :data-celda="`${i}-talla`" :data-campo="`${i}-talla`" :aria-label="`Talla, fila ${i + 1}`" inputmode="decimal" maxlength="6"
                :tabindex="tabulacion(i, 'talla')" @focus="alEnfocar($event, i, 'talla')" @input="emit('editado')" @keydown="teclas($event, i, 'talla')" />
            </td>
            <td v-for="c in columnas" :key="c.clave" :class="colorDe(c.clave)">
              <input v-if="conEstadio(c.clave)" v-model="f[c.clave]" class="input input-dense scroll-mt-12 scroll-mb-16 font-mono tracking-[0.2em]"
                :class="{ 'input-error': errores[`${i}-${c.clave}`] }" :data-celda="`${i}-${c.clave}`" :data-campo="`${i}-${c.clave}`"
                :aria-label="`Estadíos de ${c.titulo.toLowerCase()}, talla ${f.talla || i + 1}`" :title="`Un dígito por ejemplar, del 1 al ${estadios}`" data-estadios
                inputmode="numeric" maxlength="120" :tabindex="tabulacion(i, c.clave)" spellcheck="false" @focus="alEnfocar($event, i, c.clave)"
                @input="emit('editado')" @keydown="teclas($event, i, c.clave)" />
              <input v-else v-model="f[c.clave]" class="input input-dense input-num scroll-mt-12 scroll-mb-16" :class="{ 'input-error': errores[`${i}-${c.clave}`] }"
                :data-celda="`${i}-${c.clave}`" :data-campo="`${i}-${c.clave}`" :aria-label="`${c.titulo}, talla ${f.talla || i + 1}`"
                inputmode="numeric" maxlength="5" :tabindex="tabulacion(i, c.clave)" @focus="alEnfocar($event, i, c.clave)" @input="emit('editado')"
                @keydown="teclas($event, i, c.clave)" />
            </td>
            <td v-if="!sinTotal" class="text-right font-mono">{{ totalDe(f) || '' }}</td>
            <td>
              <button type="button" tabindex="-1" class="btn-ghost btn-dense text-error" :aria-label="`Quitar la talla ${f.talla || i + 1}`" @click="quitar(i)">
                <Trash2 class="size-4" aria-hidden="true" />
              </button>
            </td>
          </tr>
        </tbody>
        <tfoot class="bg-surface sticky bottom-0">
          <tr>
            <td class="text-left">
              <button type="button" class="btn-secondary btn-dense" data-campo="tallas" @click="entrar">Cargar tallas</button>
            </td>
            <td v-for="c in columnas" :key="c.clave" class="text-right font-mono font-semibold" :class="colorDe(c.clave)" :data-total="c.clave">{{ totales[c.clave] }}</td>
            <td v-if="!sinTotal" class="text-right font-mono font-semibold" data-total="ejemplares">{{ total }}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
    <p v-if="repetidas.size" class="text-error border-border border-t px-3 py-1.5 text-sm" role="status">
      Talla repetida: {{ [...repetidas].map((t) => textoEscalado(t, 1)).join(', ') }}
    </p>
  </div>
</template>
