<script setup lang="ts">
// Carga de la producción de merluza negra de un día (o de un lance), como la planilla: un renglón por categoría del
// tronco y otro para las cabezas, con bolsas, piezas y kilos (BR-PRO-015). Las piezas salen de las bolsas y se pueden
// corregir. Si ya hay registros de ese día y lance, vuelven para corregirlos; dejar un renglón vacío quita el registro.
import { CATEGORIAS_TRONCO, piezasDeBolsas, validarProduccionDeLance } from '../../domain'
import { computed, onMounted, watch, shallowRef } from 'vue'
import Campo from '../../obs-ui/Campo.vue'
import CampoFecha from '../../obs-ui/CampoFecha.vue'
import CampoOpciones from '../../obs-ui/CampoOpciones.vue'
import Ventana from '../../obs-ui/Ventana.vue'
import { confirmar } from '../../obs-ui/dialogos'
import { useFormulario, type Invalido } from '../../obs-ui/formulario'
import { numero, textoEntero, textoEscalado, textoKg } from '../../obs-ui/lance'
import datosMareaService from '../../services/datos-marea.service'
import { combinacionesDe, combinacionesDelDia, diaSiguienteA, hoy, lancesDe, mismoProducto, opcionesLance, registrosDe, type Combinacion } from '../../obs-ui/produccion'

const props = defineProps<{ lote: any; catalogos: any; esPropietario: boolean; fechaInicial?: string }>()
const emit = defineEmits<{ cerrar: []; actualizado: [] }>()

const combinaciones = computed(() => combinacionesDe(props.lote, props.catalogos))
const registros = computed(() => registrosDe(props.lote))
const lances = lancesDe(props.lote)

/** Un renglón por categoría del tronco y uno por las cabezas. */
const todos = combinaciones.value
  .filter((c) => c.porBolsas)
  .sort((a, b) => Number(b.producto === 'TRONCO') - Number(a.producto === 'TRONCO'))
  .flatMap((c) =>
    (c.categorias?.length ? c.categorias : [null]).map((categoria) => ({
      clave: `${c.id}|${categoria ?? ''}`,
      combinacion: c,
      categoria,
      rotulo: categoria === null ? c.producto : categoria,
      peso: CATEGORIAS_TRONCO.find((x) => x.categoria === categoria)?.descripcion ?? ''
    }))
  )

const claveDe = (r: any) => `${r.mareaProductoId}|${r.categoria ?? ''}`
const delDia = (fecha: string, lanceId: string | null) => registros.value.filter((r) => r.fecha === fecha && (r.lanceId ?? null) === lanceId)
const existente = (fecha: string, lanceId: string | null, clave: string) => delDia(fecha, lanceId).find((r) => claveDe(r) === clave)

function valoresDe(fecha: string, lanceId: string | null) {
  return Object.fromEntries(
    todos.map((r) => {
      const e = existente(fecha, lanceId, r.clave)
      return [r.clave, { bolsas: textoEntero(e?.bolsas), piezas: textoEntero(e?.piezas), kg: textoEscalado(e?.pesoG, 3) }]
    })
  )
}

/** El día que se propone; al «Continuar cargando», el siguiente al guardado (cargando por lance, el mismo). */
let propuesto = { fecha: props.fechaInicial ?? hoy(), porLance: false }

function inicial() {
  const { fecha } = propuesto
  return { fecha, lanceId: null as string | null, filas: valoresDe(fecha, null) }
}
type Valores = ReturnType<typeof inicial>

/** Los del día elegido: de un producto con varios factores, el que corresponde a ese día. */
function renglonesDe(fecha: string, lanceId: string | null) {
  const ids = new Set(combinacionesDelDia(combinaciones.value, delDia(fecha, lanceId)).map((c) => c.id))
  return todos.filter((r) => ids.has(r.combinacion.id))
}

/** Lo escrito en cada renglón, ya como números; null en lo que quedó en blanco. */
function leer(f: Valores) {
  const invalidos: Invalido[] = []
  const filas = renglonesDe(f.fecha, f.lanceId).map((r, i) => {
    const v = f.filas[r.clave]!
    const leerNumero = (texto: string, decimales: number, campo: string) => {
      const n = numero(texto, decimales)
      if (n === null || (!Number.isNaN(n) && n >= 0)) return n
      invalidos.push({ campo, mensaje: 'Número no válido' })
      return null
    }
    return { bolsas: leerNumero(v.bolsas, 0, `bolsas-${i}`), piezas: leerNumero(v.piezas, 0, `piezas-${i}`), pesoG: leerNumero(v.kg, 3, `kg-${i}`) }
  })
  return { filas, invalidos }
}

const vacia = (x: { bolsas: number | null; piezas: number | null; pesoG: number | null }) => !x.bolsas && !x.piezas && !x.pesoG

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado, limpio } = useFormulario({
  inicial,
  esAlta: () => true,
  foco: () => (propuesto.porLance ? 'lanceId' : 'bolsas-0'),
  continuo: 'Producción del día guardada.',
  confirmarAntes: async (f) => {
    const { filas } = leer(f)
    const quitar = renglonesDe(f.fecha, f.lanceId).filter((r, i) => vacia(filas[i]!) && existente(f.fecha, f.lanceId, r.clave)).length
    if (!quitar) return null
    const si = await confirmar(`Se van a quitar ${quitar} registro${quitar > 1 ? 's' : ''} que quedaron en blanco. ¿Continuar?`, { porDefecto: 'cancelar' })
    return si ? null : 'bolsas-0'
  },
  preparar: (f) => {
    const { filas, invalidos } = leer(f)
    const problemas = [...invalidos]
    if (!f.fecha) problemas.push({ campo: 'fecha', mensaje: 'Falta la fecha' })
    const lance = lances.find((l) => l.id === f.lanceId)
    const fuera = lance ? validarProduccionDeLance(f.fecha, lance)[0] : undefined
    if (fuera) problemas.push({ campo: 'fecha', mensaje: fuera.mensaje })
    filas.forEach((x, i) => {
      if (!vacia(x) && !x.pesoG) problemas.push({ campo: `kg-${i}`, mensaje: 'Faltan los kilos' })
    })
    return {
      problemas,
      guardar: async () => {
        await datosMareaService.guardarProduccionDia(props.lote.id, {
          fecha: f.fecha,
          lanceId: f.lanceId,
          items: renglonesDe(f.fecha, f.lanceId).map((r, i) => {
            const x = filas[i]!
            return { mareaProductoId: r.combinacion.id, categoria: r.categoria, bolsas: x.bolsas, piezas: x.piezas, pesoG: x.pesoG ?? 0 }
          }),
        })
        emit('actualizado')
        propuesto = { fecha: f.lanceId ? f.fecha : diaSiguienteA(f.fecha), porLance: !!f.lanceId }
      }
    }
  },
  cerrar: () => emit('cerrar')
})

const renglones = computed(() => renglonesDe(f.fecha, f.lanceId))
/** El factor se muestra solo si el producto tiene más de uno. */
const rotuloFactor = (c: Combinacion) =>
  combinaciones.value.some((x) => x.id !== c.id && mismoProducto(x, c)) ? ` · factor ${textoEscalado(c.factorConversionX100, 2)}` : ''

// Al cambiar de día o de lance vuelve lo ya cargado para ese día y lance
watch(() => [f.fecha, f.lanceId], () => {
  f.filas = valoresDe(f.fecha, f.lanceId)
  propuestas.clear()
  limpio()
})

/** Última cantidad de piezas propuesta en cada renglón: lo que el observador escribió encima no se pisa. */
const propuestas = new Map<string, string>()
function textoDePiezas(categoria: string | null, bolsas: string) {
  const n = numero(bolsas, 0)
  const piezas = n === null || Number.isNaN(n) ? null : piezasDeBolsas(categoria, n)
  return piezas === null ? '' : String(piezas)
}
function proponerPiezas(i: number, anteriores: string) {
  const r = renglones.value[i]!
  const v = f.filas[r.clave]!
  const antes = propuestas.get(r.clave) ?? textoDePiezas(r.categoria, anteriores)
  const nueva = textoDePiezas(r.categoria, v.bolsas)
  if (v.piezas === '' || v.piezas === antes) v.piezas = nueva
  propuestas.set(r.clave, nueva)
}
function cambiarBolsas(i: number, texto: string) {
  const v = f.filas[renglones.value[i]!.clave]!
  const anteriores = v.bolsas
  v.bolsas = texto
  proponerPiezas(i, anteriores)
}

const totales = computed(() => {
  const { filas } = leer(f)
  const suma = (campo: 'bolsas' | 'piezas' | 'pesoG') => filas.reduce((a, x) => a + (x[campo] ?? 0), 0)
  return { bolsas: suma('bolsas'), piezas: suma('piezas'), kg: textoKg(suma('pesoG')) }
})
/** Tronco cargado ese día sin categoría (por ejemplo, importado): no está en la grilla y no hay que repetirlo. */
const sinCategoria = computed(() => {
  const claves = new Set(todos.map((r) => r.clave))
  const troncos = new Set(todos.filter((r) => r.categoria !== null).map((r) => r.combinacion.id))
  return delDia(f.fecha, f.lanceId).filter((r) => troncos.has(r.mareaProductoId) && !claves.has(claveDe(r))).reduce((a, r) => a + r.pesoG, 0)
})

onMounted(iniciar)
</script>

<template>
  <div ref="raiz">
    <Ventana :titulo="`Merluza negra por día · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'}`" :es-alta="true" :ocupado="ocupado" :aviso="aviso" :solo-lectura="!esPropietario"
      ancho="max-w-3xl" @guardar="guardar" @cancelar="cancelar">
      <fieldset class="grid grid-cols-4 gap-3">
        <legend class="eyebrow mb-2">Día</legend>
        <CampoFecha v-model="f.fecha" nombre="fecha" etiqueta="Fecha" :error="errores.fecha" @editado="editado('fecha')" />
        <CampoOpciones v-model="f.lanceId" class="col-span-3" nombre="lanceId" etiqueta="Lance" :opciones="opcionesLance(lances)"
          :error="errores.lanceId" />
      </fieldset>
      <p v-if="sinCategoria" class="text-warning mt-3 text-sm" data-sin-categoria>
        ⚠ Este día ya tiene {{ textoKg(sinCategoria) }} kg de tronco sin categoría. Si va a repartirlos por categoría, elimine ese registro en la lista.
      </p>

      <table class="mt-4 w-full text-sm">
        <thead>
          <tr class="text-text-muted text-left text-xs">
            <th class="py-1 font-medium">Producto y categoría</th>
            <th class="w-28 py-1 font-medium">Bolsas</th>
            <th class="w-28 py-1 font-medium">Piezas</th>
            <th class="w-32 py-1 font-medium">Kilos</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="(r, i) in renglones" :key="r.clave">
            <tr v-if="i === 0 || renglones[i - 1]!.combinacion.id !== r.combinacion.id" class="bg-surface-muted">
              <th colspan="4" class="py-1 pl-2 text-left font-medium">{{ r.combinacion.especie }} · {{ r.combinacion.producto }}{{ rotuloFactor(r.combinacion) }}</th>
            </tr>
            <tr>
              <td class="py-0.5 pl-6">{{ r.rotulo }}<span v-if="r.peso" class="text-text-muted ml-2 text-xs">{{ r.peso }}</span></td>
              <td class="py-0.5 pr-2">
                <Campo :model-value="f.filas[r.clave]!.bolsas" :nombre="`bolsas-${i}`" :etiqueta="`Bolsas ${r.combinacion.producto} ${r.categoria ?? ''}`" sin-rotulo
                  tipo="numero" :maximo="6" :error="errores[`bolsas-${i}`]" @update:model-value="cambiarBolsas(i, String($event))" @editado="editado(`bolsas-${i}`)" />
              </td>
              <td class="py-0.5 pr-2">
                <Campo v-model="f.filas[r.clave]!.piezas" :nombre="`piezas-${i}`" :etiqueta="`Piezas ${r.combinacion.producto} ${r.categoria ?? ''}`" sin-rotulo
                  tipo="numero" :maximo="6" :error="errores[`piezas-${i}`]" @editado="editado(`piezas-${i}`)" />
              </td>
              <td class="py-0.5">
                <Campo v-model="f.filas[r.clave]!.kg" :nombre="`kg-${i}`" :etiqueta="`Kilos ${r.combinacion.producto} ${r.categoria ?? ''}`" sin-rotulo
                  tipo="numero" :decimales="3" :maximo="9" :error="errores[`kg-${i}`]" @editado="editado(`kg-${i}`)" />
              </td>
            </tr>
          </template>
        </tbody>
        <tfoot>
          <tr class="border-line border-t font-medium" data-total-dia>
            <td class="py-2">Total del día</td>
            <td class="py-2 font-mono">{{ totales.bolsas }}</td>
            <td class="py-2 font-mono">{{ totales.piezas }}</td>
            <td class="py-2 font-mono">{{ totales.kg }}</td>
          </tr>
        </tfoot>
      </table>
    </Ventana>
  </div>
</template>
