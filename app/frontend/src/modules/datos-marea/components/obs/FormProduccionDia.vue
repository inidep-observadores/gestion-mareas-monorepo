<script setup lang="ts">
// Carga de la producción de langostino de un día (o de un lance), como la planilla: un renglón por producto y
// categoría, con las cajas de cada una. Los kilos salen de las cajas, a 2 kg cada una (BR-PRO-008 a 010).
// Si ya hay registros de ese día y lance, vuelven para corregirlos; dejar una casilla vacía quita el registro.
import { pesoDeCajasG, validarProduccionDeLance } from '../../domain'
import { computed, onMounted, watch, shallowRef } from 'vue'
import Campo from '../../obs-ui/Campo.vue'
import CampoFecha from '../../obs-ui/CampoFecha.vue'
import CampoOpciones from '../../obs-ui/CampoOpciones.vue'
import Ventana from '../../obs-ui/Ventana.vue'
import { confirmar } from '../../obs-ui/dialogos'
import { useFormulario, type Invalido } from '../../obs-ui/formulario'
import { numero, textoEntero, textoEscalado } from '../../obs-ui/lance'
import datosMareaService from '../../services/datos-marea.service'
import { combinacionesDe, combinacionesDelDia, diaSiguienteA, hoy, lancesDe, mismoProducto, opcionesLance, registrosDe, type Combinacion } from '../../obs-ui/produccion'

const props = defineProps<{ lote: any; catalogos: any; esPropietario: boolean; fechaInicial?: string }>()
const emit = defineEmits<{ cerrar: []; actualizado: [] }>()

const combinaciones = computed(() => combinacionesDe(props.lote, props.catalogos))
const registros = computed(() => registrosDe(props.lote))
const lances = lancesDe(props.lote)

/** Un renglón por combinación de langostino y categoría. */
const todos = combinaciones.value
  .filter((c) => c.porCajas)
  // Como la planilla: primero el entero y después la colita
  .sort((a, b) => Number(b.producto === 'ENTERO') - Number(a.producto === 'ENTERO'))
  .flatMap((c) => (c.categorias ?? []).map((categoria) => ({ clave: `${c.id}|${categoria}`, combinacion: c, categoria })))

const existente = (fecha: string, lanceId: string | null, clave: string) =>
  registros.value.find((r) => r.fecha === fecha && (r.lanceId ?? null) === lanceId && `${r.mareaProductoId}|${r.categoria}` === clave)

function cajasDe(fecha: string, lanceId: string | null) {
  return Object.fromEntries(todos.map((r) => [r.clave, textoEntero(existente(fecha, lanceId, r.clave)?.cajas)]))
}

/** El día que se propone; al «Continuar cargando», el siguiente al guardado (cargando por lance, el mismo). */
let propuesto = { fecha: props.fechaInicial ?? hoy(), porLance: false }

function inicial() {
  const { fecha } = propuesto
  return { fecha, lanceId: null as string | null, cajas: cajasDe(fecha, null) }
}
type Valores = ReturnType<typeof inicial>

/** Los del día elegido: de un producto con varios factores, el que corresponde a ese día. */
function renglonesDe(fecha: string, lanceId: string | null) {
  const delDia = registros.value.filter((r) => r.fecha === fecha && (r.lanceId ?? null) === lanceId)
  const ids = new Set(combinacionesDelDia(combinaciones.value, delDia).map((c) => c.id))
  return todos.filter((r) => ids.has(r.combinacion.id))
}

function leer(f: Valores) {
  const invalidos: Invalido[] = []
  const cajas = renglonesDe(f.fecha, f.lanceId).map((r, i) => {
    const n = numero(f.cajas[r.clave] ?? '', 0)
    if (n !== null && (Number.isNaN(n) || n < 0)) {
      invalidos.push({ campo: `caja-${i}`, mensaje: 'Número entero no válido' })
      return 0
    }
    return n ?? 0
  })
  return { cajas, invalidos }
}

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado, limpio } = useFormulario({
  inicial,
  esAlta: () => true,
  foco: () => (propuesto.porLance ? 'lanceId' : 'caja-0'),
  continuo: 'Producción del día guardada.',
  confirmarAntes: async (f) => {
    const { cajas } = leer(f)
    const quitar = renglonesDe(f.fecha, f.lanceId).filter((r, i) => !cajas[i] && existente(f.fecha, f.lanceId, r.clave)).length
    if (!quitar) return null
    const si = await confirmar(`Se van a quitar ${quitar} registro${quitar > 1 ? 's' : ''} que quedaron sin cajas. ¿Continuar?`, { porDefecto: 'cancelar' })
    return si ? null : 'caja-0'
  },
  preparar: (f) => {
    const { cajas, invalidos } = leer(f)
    const problemas = [...invalidos]
    if (!f.fecha) problemas.push({ campo: 'fecha', mensaje: 'Falta la fecha' })
    const lance = lances.find((l) => l.id === f.lanceId)
    const fuera = lance ? validarProduccionDeLance(f.fecha, lance)[0] : undefined
    if (fuera) problemas.push({ campo: 'fecha', mensaje: fuera.mensaje })
    return {
      problemas,
      guardar: async () => {
        await datosMareaService.guardarProduccionDia(props.lote.id, {
          fecha: f.fecha,
          lanceId: f.lanceId,
          items: renglonesDe(f.fecha, f.lanceId).map((r, i) => {
            const n = cajas[i] ?? 0
            return { mareaProductoId: r.combinacion.id, categoria: r.categoria, cajas: n, pesoG: n ? pesoDeCajasG(n) : 0 }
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
  f.cajas = cajasDe(f.fecha, f.lanceId)
  limpio()
})

const totales = computed(() => {
  const { cajas } = leer(f)
  const total = cajas.reduce((a, b) => a + b, 0)
  return { cajas: total, kg: textoEscalado(pesoDeCajasG(total), 3) }
})
const subtotal = (id: string) => renglones.value.reduce((a, r, i) => a + (r.combinacion.id === id ? leer(f).cajas[i]! : 0), 0)

onMounted(iniciar)
</script>

<template>
  <div ref="raiz">
    <Ventana :titulo="`Producción de langostino por día · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'}`" :es-alta="true" :ocupado="ocupado" :aviso="aviso" :solo-lectura="!esPropietario"
      ancho="max-w-2xl" @guardar="guardar" @cancelar="cancelar">
      <fieldset class="grid grid-cols-4 gap-3">
        <legend class="eyebrow mb-2">Día</legend>
        <CampoFecha v-model="f.fecha" nombre="fecha" etiqueta="Fecha" :error="errores.fecha" @editado="editado('fecha')" />
        <CampoOpciones v-model="f.lanceId" class="col-span-3" nombre="lanceId" etiqueta="Lance" :opciones="opcionesLance(lances)"
          :error="errores.lanceId" />
      </fieldset>

      <p v-if="!renglones.length" class="text-text-muted mt-4 text-sm">
        No hay combinaciones de langostino en la marea. Cárguelas en «Especies y productos» (entero, colita).
      </p>
      <table v-else class="mt-4 w-full text-sm">
        <thead>
          <tr class="text-text-muted text-left text-xs">
            <th class="py-1 font-medium">Producto y categoría</th>
            <th class="w-32 py-1 font-medium">Cajas</th>
            <th class="w-28 py-1 text-right font-medium">Kilos</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="(r, i) in renglones" :key="r.clave">
            <tr v-if="i === 0 || renglones[i - 1]!.combinacion.id !== r.combinacion.id" class="bg-surface-muted">
              <th colspan="2" class="py-1 pl-2 text-left font-medium">{{ r.combinacion.especie }} · {{ r.combinacion.producto }}{{ rotuloFactor(r.combinacion) }}</th>
              <td class="py-1 pr-2 text-right font-mono text-xs">{{ subtotal(r.combinacion.id) }} cajas</td>
            </tr>
            <tr>
              <td class="py-1 pl-6">{{ r.categoria }}</td>
              <td class="py-1 pr-2">
                <Campo v-model="f.cajas[r.clave]!" :nombre="`caja-${i}`" :etiqueta="`Cajas ${r.combinacion.producto} ${r.categoria}`" sin-rotulo tipo="numero"
                  :maximo="6" :error="errores[`caja-${i}`]" @editado="editado(`caja-${i}`)" />
              </td>
              <td class="py-1 text-right font-mono">{{ leer(f).cajas[i] ? textoEscalado(pesoDeCajasG(leer(f).cajas[i]!), 3) : '' }}</td>
            </tr>
          </template>
        </tbody>
        <tfoot>
          <tr class="border-line border-t font-medium">
            <td class="py-2">Total del día</td>
            <td class="py-2 font-mono" data-total-cajas>{{ totales.cajas }} cajas</td>
            <td class="py-2 text-right font-mono" data-total-kg>{{ totales.kg }}</td>
          </tr>
        </tfoot>
      </table>
    </Ventana>
  </div>
</template>
