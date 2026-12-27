<script setup lang="ts">
// Captura por especie (docs/pantalla-lance.md §2): cada especie con su dato y método, y lo calculado al lado.
import { calcularCapturas, pesoPorIndividuoG, pideIndividuos, type DatoCaptura } from '../domain'
import { Hash, Trash2 } from 'lucide-vue-next'
import { computed, nextTick, useTemplateRef } from 'vue'
import CampoCatalogo from './CampoCatalogo.vue'
import CampoOpciones from './CampoOpciones.vue'
import { vCuenta } from './cuenta'
import { opcionesEspecies, type Especie } from './especies'
import { datosDe, textoEscalado, textoKg, type FilaCaptura } from './lance'

const props = defineProps<{
  capturaTotalG: number | null
  frecuentes: string[]
  error?: string
  aviso?: string
  /** Palangre: kg, piezas por especie y descarte en kg (BR-CAP-010) */
  palangre?: boolean
  /** Los métodos elegidos se recuerdan por marea (solo arrastre) */
  mareaId?: string
  especies: Especie[]
}>()
const filas = defineModel<FilaCaptura[]>({ required: true })

// `clave` es la tecla que elige cada método, en la lista y desde el campo numérico
const METODOS_CAPTURA: { valor: 0 | 1 | 2; texto: string; clave: string }[] = [
  { valor: 0, texto: 'kg', clave: 'k' },
  { valor: 1, texto: '% del lance', clave: '%' },
  { valor: 2, texto: 'kg muestra', clave: 'm' }
]
const METODOS_DESCARTE: { valor: 0 | 1; texto: string; clave: string }[] = [
  { valor: 0, texto: 'kg', clave: 'k' },
  { valor: 1, texto: '%', clave: '%' }
]
const emit = defineEmits<{ editado: [] }>()

const raiz = useTemplateRef<HTMLElement>('raiz')
const opciones = computed(() => opcionesEspecies(props.especies))

// Cada marea empieza sin método elegido; el último elegido se propone en las especies y lances siguientes
const clave = (campo: CampoMetodo) => `obs2027.lance.${campo}.${props.mareaId}`
type CampoMetodo = 'tipoDatoCaptura' | 'tipoDatoDescarte'
function recordado<T extends number>(campo: CampoMetodo, validos: { valor: T }[]): T | null {
  const v = localStorage.getItem(clave(campo))
  return validos.find((m) => String(m.valor) === v)?.valor ?? null
}
/** Elegir un método lo recuerda y completa los renglones que todavía no tenían uno. */
function recordar(campo: CampoMetodo, fila: FilaCaptura) {
  const valor = fila[campo]
  if (valor === null) return
  localStorage.setItem(clave(campo), String(valor))
  for (const f of filas.value) if (f[campo] === null) Object.assign(f, { [campo]: valor })
  emit('editado')
}

const calculo = computed(() => {
  const datos = datosDe(filas.value)
  const completos = datos.filter((d): d is DatoCaptura => d !== null)
  const resultado = calcularCapturas(completos, props.capturaTotalG)
  let i = 0
  return { filas: datos.map((d) => (d ? resultado.items[i++]! : null)), total: resultado }
})

/** BR-CAP-002 al momento de elegir: la especie ya está en un renglón anterior. */
const repetidas = computed(() =>
  filas.value.map((f, i) => {
    if (!f.especieId) return undefined
    const antes = filas.value.findIndex((o) => o.especieId === f.especieId)
    return antes < i ? `Ya está cargada en la especie ${antes + 1}` : undefined
  })
)

/** BR-CAP-002: a cada renglón no se le ofrecen las especies de los demás (la suya sí). */
const ocupadas = computed(() =>
  filas.value.map((f, i) => new Map(filas.value.flatMap((o, j) =>
    j !== i && o.especieId && o.especieId !== f.especieId ? [[o.especieId, `ya está en la especie ${j + 1}`] as const] : []
  )))
)

/**
 * BR-CAP-011: el número de individuos se ve en las especies que lo piden (tortugas, aves, mamíferos, tiburones y
 * rayas grandes), en las que ya lo tienen, y en cualquier otra si se pide con Ctrl+I o el botón «#».
 */
const pide = (f: FilaCaptura) => !!f.especieId && pideIndividuos(props.especies.find((e) => e.id === f.especieId)?.codigoInidep as any)
const conIndividuos = (f: FilaCaptura) => !props.palangre && (pide(f) || !!f.conIndividuos || !!f.individuos?.trim())

async function alternarIndividuos(i: number) {
  const f = filas.value[i]!
  if (conIndividuos(f) && !pide(f) && !f.individuos?.trim()) {
    f.conIndividuos = false
    // El campo desaparece: el foco vuelve al dato del renglón
    await nextTick()
    raiz.value?.querySelector<HTMLInputElement>(`[data-campo="dato-${i}"]`)?.focus()
    return
  }
  f.conIndividuos = true
  await nextTick()
  raiz.value?.querySelector<HTMLInputElement>(`[data-campo="individuos-${i}"]`)?.focus()
}

/** Peso medio por individuo, en kg con un decimal. */
function kgPorIndividuo(i: number): string {
  const g = pesoPorIndividuoG(calculo.value.filas[i]?.capturaG, Number(filas.value[i]?.individuos) || null)
  return g == null ? '—' : textoEscalado(Math.round(g / 100), 1)
}

/** El descarte vacío es 0: se ve así al salir del campo. */
function completarDescarte(f: FilaCaptura) {
  if (!f.descarte.trim()) f.descarte = '0'
}

const kg = (g: number | null | undefined) => (g == null ? '—' : textoKg(g))

async function agregar() {
  filas.value.push({
    especieId: null,
    tipoDatoCaptura: props.palangre ? 0 : recordado('tipoDatoCaptura', METODOS_CAPTURA),
    dato: '',
    tipoDatoDescarte: props.palangre ? 0 : recordado('tipoDatoDescarte', METODOS_DESCARTE),
    descarte: '0',
    individuos: ''
  })
  emit('editado')
  await nextTick()
  raiz.value?.querySelector<HTMLInputElement>(`[data-campo="especie-${filas.value.length - 1}"]`)?.focus()
}

function quitar(i: number) {
  filas.value.splice(i, 1)
  emit('editado')
}

function teclas(e: KeyboardEvent) {
  if (e.key === 'Insert') {
    e.preventDefault()
    void agregar()
    return
  }
  // Ctrl+I en un renglón: muestra (u oculta, si está vacío) el número de individuos
  if (!props.palangre && e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'i') {
    const renglon = (e.target as HTMLElement).closest<HTMLElement>('[data-renglon]')?.dataset.renglon
    if (renglon == null) return
    e.preventDefault()
    void alternarIndividuos(Number(renglon))
    return
  }
  // K, % y M en el dato o el descarte eligen el método sin salir del campo
  if (!props.palangre && !e.ctrlKey && !e.altKey && !e.metaKey) {
    const [, campo, i] = (e.target as HTMLElement).dataset.campo?.match(/^(dato|descarte)-(\d+)$/) ?? []
    const fila = filas.value[Number(i)]
    if (!campo || !fila) return
    const metodos: { valor: 0 | 1 | 2; clave: string }[] = campo === 'dato' ? METODOS_CAPTURA : METODOS_DESCARTE
    const metodo = metodos.find((m) => m.clave === e.key.toLowerCase())
    if (!metodo) return
    e.preventDefault()
    const destino = campo === 'dato' ? 'tipoDatoCaptura' : 'tipoDatoDescarte'
    Object.assign(fila, { [destino]: metodo.valor })
    recordar(destino, fila)
  }
}
defineExpose({ agregar })
</script>

<template>
  <div ref="raiz" @keydown="teclas">
    <!-- En pantallas angostas la tabla se desplaza: sin un ancho mínimo, la especie quedaba ilegible -->
    <table class="data-table tabla-captura w-full table-fixed" :class="palangre ? 'max-sm:min-w-[47rem]' : 'max-sm:min-w-[54rem]'">
      <thead>
        <tr>
          <th class="w-10">Nº</th><th>Especie</th>
          <template v-if="palangre">
            <th class="w-32">Captura kg</th><th class="w-24">Piezas</th><th class="w-28">Descarte kg</th><th class="w-28 text-right">kg por pieza</th>
          </template>
          <template v-else>
            <th class="w-20">Dato</th><th class="w-28">Captura</th>
            <th class="w-40">Descarte</th><th class="w-24 text-right">Captura kg</th><th class="w-24 text-right">Descarte kg</th>
          </template>
          <th class="w-20" />
        </tr>
      </thead>
      <tbody>
        <template v-for="(f, i) in filas" :key="i">
        <tr :data-renglon="i">
          <td class="text-text-muted">{{ i + 1 }}</td>
          <!-- El nombre con la letra del texto, no con la de los números de la tabla -->
          <td class="font-sans">
            <CampoCatalogo v-model="f.especieId" :nombre="`especie-${i}`" :etiqueta="`Especie ${i + 1}`" :opciones="opciones"
              :frecuentes="frecuentes"  sin-quitar :ocupadas="ocupadas[i]" :error="repetidas[i]" sin-rotulo @editado="emit('editado')" />
          </td>
          <td>
            <input v-model="f.dato" v-cuenta="2" class="input input-dense input-num" inputmode="decimal" :data-campo="`dato-${i}`"
              :aria-label="`Dato de captura ${i + 1}`" @input="emit('editado')" />
          </td>
          <template v-if="palangre">
            <td>
              <input v-model="f.individuos" v-cuenta="0" class="input input-dense input-num" inputmode="numeric" :data-campo="`individuos-${i}`"
                :aria-label="`Piezas ${i + 1}`" @input="emit('editado')" />
            </td>
            <td>
              <input v-model="f.descarte" v-cuenta="2" class="input input-dense input-num" inputmode="decimal" :data-campo="`descarte-${i}`"
                :aria-label="`Descarte ${i + 1}`" @input="emit('editado')"
                @focus="($event.target as HTMLInputElement).select()" @blur="completarDescarte(f)" />
            </td>
            <td class="text-right font-mono">{{ kgPorIndividuo(i) }}</td>
          </template>
          <template v-else>
          <td>
            <!-- Con método elegido, Enter, flechas y Tab lo saltean; se cambia con el mouse o con su tecla -->
            <CampoOpciones v-model="f.tipoDatoCaptura" :nombre="`metodo-captura-${i}`" :etiqueta="`Método de captura ${i + 1}`" sin-rotulo
              vacio="—" :tabulacion="f.tipoDatoCaptura === null ? 0 : -1" :opciones="METODOS_CAPTURA"
              @editado="recordar('tipoDatoCaptura', f)" />
          </td>
          <td>
            <span class="flex gap-1">
              <input v-model="f.descarte" v-cuenta="2" class="input input-dense input-num w-20" inputmode="decimal" :data-campo="`descarte-${i}`"
                :aria-label="`Descarte ${i + 1}`" @input="emit('editado')"
                @focus="($event.target as HTMLInputElement).select()" @blur="completarDescarte(f)" />
              <CampoOpciones v-model="f.tipoDatoDescarte" class="w-20 shrink-0" :nombre="`metodo-descarte-${i}`"
                :etiqueta="`Método de descarte ${i + 1}`" sin-rotulo vacio="—" :tabulacion="f.tipoDatoDescarte === null ? 0 : -1"
                :opciones="METODOS_DESCARTE" @editado="recordar('tipoDatoDescarte', f)" />
            </span>
          </td>
          <td class="text-right font-mono">{{ kg(calculo.filas[i]?.capturaG) }}</td>
          <td class="text-right font-mono">{{ kg(calculo.filas[i]?.descarteG) }}</td>
          </template>
          <td>
            <span class="flex justify-end gap-0.5">
              <button v-if="!palangre && !pide(f)" type="button" tabindex="-1" class="btn-ghost btn-dense" :class="{ 'text-primary': conIndividuos(f) }" :aria-pressed="conIndividuos(f)"
                :aria-label="`Número de individuos de la especie ${i + 1} (Ctrl+I)`" title="Número de individuos (Ctrl+I)"
                @click="alternarIndividuos(i)">
                <Hash class="size-4" aria-hidden="true" />
              </button>
              <button type="button" tabindex="-1" class="btn-ghost btn-dense text-error" :aria-label="`Quitar la especie ${i + 1}`"
                @click="quitar(i)">
                <Trash2 class="size-4" aria-hidden="true" />
              </button>
            </span>
          </td>
        </tr>
        <!-- Captura incidental: el número de individuos, debajo de la especie, sin ocupar una columna -->
        <tr v-if="conIndividuos(f)" :data-renglon="i" class="renglon-individuos" :data-individuos="i">
          <td />
          <td colspan="7">
            <span class="flex items-center gap-2 text-sm">
              <label :for="`individuos-${i}`" class="text-text-muted font-sans">Individuos</label>
              <input :id="`individuos-${i}`" v-model="f.individuos" v-cuenta="0" class="input input-dense input-num w-20" inputmode="numeric"
                :data-campo="`individuos-${i}`" :aria-label="`Individuos de la especie ${i + 1}`" @input="emit('editado')" />
              <span class="text-text-muted font-mono" data-kg-individuo>{{ kgPorIndividuo(i) }} kg c/u</span>
            </span>
          </td>
        </tr>
        </template>
      </tbody>
      <tfoot>
        <tr>
          <td :colspan="palangre ? 2 : 5" class="text-left">
            <span class="flex flex-wrap items-center gap-x-5 gap-y-1">
              <button type="button" class="btn-secondary btn-dense" data-campo="capturas" @click="agregar">Agregar especie (Ins)</button>
            </span>
          </td>
          <td class="text-right font-mono font-semibold">{{ kg(calculo.total.capturaG) }}</td>
          <template v-if="palangre">
            <td />
            <td class="text-right font-mono font-semibold">{{ kg(calculo.total.descarteG) }}</td>
            <td />
          </template>
          <td v-else class="text-right font-mono font-semibold">{{ kg(calculo.total.descarteG) }}</td>
          <td />
        </tr>
      </tfoot>
    </table>
    <p v-if="error || aviso" class="mt-1 text-xs" :class="error ? 'text-error' : 'text-warning'" role="status">{{ error ?? aviso }}</p>
  </div>
</template>
