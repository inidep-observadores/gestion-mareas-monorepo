<script setup lang="ts">
// Registro de producción (BR-PRO): lo elaborado en un día, de una combinación especie + producto de la marea.
// La etapa se deduce de la fecha. Si falta la combinación, el «+» la carga sin salir del formulario.
import { Plus } from 'lucide-vue-next'
import {
  CATEGORIAS_TRONCO, pesoDeCajasG, piezasDeBolsas, validarCategoriaPropia, validarProduccionDeLance, validarRegistroBolsas, validarRegistroLangostino, validarRegistroProduccion
} from '../../domain'
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import type { Hallazgo } from '../../domain'
import datosMareaService from '../../services/datos-marea.service'
import Campo from '../../obs-ui/Campo.vue'
import CampoFecha from '../../obs-ui/CampoFecha.vue'
import CampoOpciones from '../../obs-ui/CampoOpciones.vue'
import Ventana from '../../obs-ui/Ventana.vue'
import { useFormulario, type Invalido } from '../../obs-ui/formulario'
import { numero, textoEntero, textoEscalado } from '../../obs-ui/lance'
import { irAlCampo } from '../../obs-ui/ir'
import { combinacionesDe, dia, diaSiguienteA, lancesDe, mismoProducto, opcionesLance, type Combinacion } from '../../obs-ui/produccion'
import FormCombinacion from './FormCombinacion.vue'

const props = defineProps<{ lote: any; catalogos: any; esPropietario: boolean; registro: any | null; propuesta?: { fecha?: string; mareaProductoId?: string | null; lanceId?: string | null }; campoInicial?: string | null }>()
const emit = defineEmits<{ cerrar: []; actualizado: [] }>()

const r = props.registro ? { ...props.registro, fecha: dia(props.registro.fecha) } : null
const combinaciones = computed(() => combinacionesDe(props.lote, props.catalogos))
const lances = lancesDe(props.lote)
let guardado: { id: string } | undefined
const nueva = shallowRef<true | undefined>()

/** De un producto con varios factores se ve cuál es cada uno; los reemplazados van al final, para lo atrasado. */
const opciones = computed(() =>
  [...combinaciones.value]
    .sort((a, b) => Number(a.enDesuso) - Number(b.enDesuso))
    .map((c) => {
      const varios = combinaciones.value.some((x) => x.id !== c.id && mismoProducto(x, c))
      const factor = varios ? ` · factor ${textoEscalado(c.factorConversionX100, 2)}${c.enDesuso ? ' (anterior)' : ''}` : ''
      return { valor: c.id as string | null, texto: `${c.especie} · ${c.producto}${factor}`, clave: c.especie }
    })
)

/** Para un alta, un factor reemplazado no se propone: va el que está en uso. */
function vigente(id: string | null | undefined): string | null {
  const c = combinaciones.value.find((x) => x.id === id)
  if (!c?.enDesuso) return id ?? null
  return combinaciones.value.find((x) => !x.enDesuso && mismoProducto(x, c))?.id ?? c.id
}

/** Lo último cargado, que también propone el alta siguiente al «Continuar cargando». */
const ultimo: NonNullable<typeof props.propuesta> & { categoria?: string | null } = { ...props.propuesta, mareaProductoId: vigente(props.propuesta?.mareaProductoId) }

/**
 * Cargando por producto (una planilla por producto en lugar de una por día), al continuar se mantienen el
 * producto y la categoría y avanza la fecha. La elección se recuerda.
 */
const CLAVE_POR_PRODUCTO = 'obs2027.produccion.cargarPorProducto'
const porProducto = ref(localStorage.getItem(CLAVE_POR_PRODUCTO) === 'si')
watch(porProducto, (v) => localStorage.setItem(CLAVE_POR_PRODUCTO, v ? 'si' : 'no'))
/** Ya se guardó uno en esta sesión y el que sigue es el del otro día. */
const avanza = () => porProducto.value && !!guardado

function inicial() {
  const sigue = avanza()
  const categoria = sigue ? (ultimo.categoria ?? null) : null
  return {
    // Un alta propone la fecha del último registro de la marea; si es el primero, queda en blanco
    fecha: r?.fecha ?? (sigue && ultimo.fecha ? diaSiguienteA(ultimo.fecha) : (ultimo.fecha ?? '')),
    mareaProductoId: (r?.mareaProductoId ?? ultimo.mareaProductoId ?? null) as string | null,
    // Cada día tiene sus lances: al avanzar de fecha, el lance se vuelve a elegir
    lanceId: (r?.lanceId ?? (sigue ? null : ultimo.lanceId) ?? null) as string | null,
    categoria: r?.categoria ?? categoria ?? '',
    /** La categoría de una lista fija: langostino (BR-PRO-008) o tronco de merluza negra (BR-PRO-015). */
    categoriaFija: (r?.categoria ?? categoria) as string | null,
    cajas: textoEntero(r?.cajas),
    bolsas: textoEntero(r?.bolsas),
    piezas: textoEntero(r?.piezas),
    pesoKg: textoEscalado(r?.pesoG, 3),
    operarios: textoEntero(r?.operarios),
    comentarios: r?.comentarios ?? ''
  }
}
type Valores = ReturnType<typeof inicial>

const combinacionDe = (id: string | null): Combinacion | undefined => combinaciones.value.find((c) => c.id === id)
const esPorCajas = (id: string | null): boolean => !!combinacionDe(id)?.porCajas
const esPorBolsas = (id: string | null): boolean => !!combinacionDe(id)?.porBolsas
/** La categoría se elige de una lista (no se escribe). */
const conListaFija = (id: string | null): boolean => !!combinacionDe(id)?.categorias
/** Valores del formulario con el peso de las cajas ya calculado, para revisarlos con el dominio. */
const paraRevisar = (d: any) => ({ ...d, pesoG: d.cajas ? pesoDeCajasG(d.cajas) : d.pesoG })
const hallazgos = (d: any, producto: string | undefined, porCajas: boolean): Hallazgo[] => [
  ...validarRegistroProduccion(paraRevisar(d)),
  ...(d.lanceId != null ? delLance(d.fecha, d.lanceId) : []),
  ...(porCajas && producto ? validarRegistroLangostino(d, producto, combinacionDe(d.mareaProductoId)?.categorias ?? []) : []),
  ...(!porCajas && !combinacionDe(d.mareaProductoId)?.categoriasFijas ? validarCategoriaPropia(d.categoria, combinacionDe(d.mareaProductoId)?.categorias ?? []) : []),
  ...(producto && esPorBolsas(d.mareaProductoId) ? validarRegistroBolsas(d, producto) : [])
]
function delLance(fecha: string, id: string): Hallazgo[] {
  const lance = lances.find((l) => l.id === id)
  return lance ? validarProduccionDeLance(fecha, lance) : []
}

function leer(f: Valores): { datos: any; invalidos: Invalido[] } {
  const invalidos: Invalido[] = []
  let pesoG = esPorCajas(f.mareaProductoId) ? null : numero(f.pesoKg, 3)
  if (pesoG !== null && Number.isNaN(pesoG)) {
    invalidos.push({ campo: 'pesoKg', mensaje: 'Número no válido (hasta 3 decimales)' })
    pesoG = null
  }
  let cajas = esPorCajas(f.mareaProductoId) ? numero(f.cajas, 0) : null
  if (cajas !== null && (Number.isNaN(cajas) || cajas < 0)) {
    invalidos.push({ campo: 'cajas', mensaje: 'Número entero no válido' })
    cajas = null
  }
  const entero = (campo: 'bolsas' | 'piezas'): number | null => {
    const n = esPorBolsas(f.mareaProductoId) ? numero(f[campo], 0) : null
    if (n === null || (!Number.isNaN(n) && n >= 0)) return n
    invalidos.push({ campo, mensaje: 'Número entero no válido' })
    return null
  }
  const bolsas = entero('bolsas')
  const piezas = entero('piezas')
  let operarios = numero(f.operarios, 0)
  if (operarios !== null && (Number.isNaN(operarios) || operarios < 0)) {
    invalidos.push({ campo: 'operarios', mensaje: 'Número entero no válido' })
    operarios = null
  }
  return {
    invalidos,
    datos: {
      fecha: f.fecha,
      mareaProductoId: f.mareaProductoId as string,
      categoria: (conListaFija(f.mareaProductoId) ? f.categoriaFija : f.categoria.trim()) || null,
      cajas,
      bolsas,
      piezas,
      pesoG,
      lanceId: f.lanceId,
      operarios,
      comentarios: f.comentarios.trim() || null
    }
  }
}

const CAMPO: Record<string, string> = { pesoG: 'pesoKg', categoria: 'categoria' }

const campoDe = (campo: string | undefined, fija: boolean): string => (campo === 'categoria' && fija ? 'categoriaFija' : (CAMPO[campo ?? ''] ?? campo ?? 'fecha'))

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !r,
  // Un alta empieza en la especie y el producto (lo habitual es un registro por día de cada uno); al editar, en el peso
  foco: () => {
    // Cargando por producto solo falta la cantidad (o el lance, si se lleva por lance)
    if (avanza()) return ultimo.lanceId ? 'lanceId' : esPorCajas(ultimo.mareaProductoId ?? null) ? 'cajas' : esPorBolsas(ultimo.mareaProductoId ?? null) ? 'bolsas' : 'pesoKg'
    if (!r) return ultimo.fecha ? 'mareaProductoId' : 'fecha'
    return combinacionDe(r.mareaProductoId)?.porCajas ? 'categoriaFija' : combinacionDe(r.mareaProductoId)?.porBolsas ? 'bolsas' : 'pesoKg'
  },
  continuo: 'Registro guardado.',
  preparar: (f) => {
    const { datos, invalidos } = leer(f)
    const problemas = [
      ...invalidos,
      ...hallazgos(datos, combinacionDe(f.mareaProductoId)?.producto, esPorCajas(f.mareaProductoId))
        .filter((h) => h.nivel === 'error' && !invalidos.some((i) => i.campo === campoDe(h.campo, conListaFija(f.mareaProductoId))))
        .map((h) => ({ campo: campoDe(h.campo, conListaFija(f.mareaProductoId)), mensaje: h.mensaje }))
    ]
    return {
      problemas,
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_producciones', { id: r?.id, datos: datos as any })
        guardado = { id: r?.id ?? 'nuevo' }
        emit('actualizado')
        Object.assign(ultimo, { fecha: datos.fecha, mareaProductoId: datos.mareaProductoId, lanceId: datos.lanceId, categoria: datos.categoria })
      }
    }
  },
  cerrar: () => emit('cerrar')
})

/** Langostino: se carga en cajas de 2 kg y las categorías son fijas (BR-PRO-008 y 009). */
const porCajas = computed(() => esPorCajas(f.mareaProductoId))
const porBolsas = computed(() => esPorBolsas(f.mareaProductoId))
const categorias = computed(() =>
  (combinacionDe(f.mareaProductoId)?.categorias ?? []).map((c) => {
    const peso = porBolsas.value ? CATEGORIAS_TRONCO.find((x) => x.categoria === c)?.descripcion : undefined
    return { valor: c as string | null, texto: peso ? `${c} · ${peso}` : c, corto: c, clave: c }
  })
)

/** Las piezas salen de las bolsas y la categoría; lo que el observador escribió encima no se pisa. */
let propuestas = propuestaDePiezas(r?.bolsas == null ? '' : String(r.bolsas), r?.categoria ?? null)
function propuestaDePiezas(bolsas: string, categoria: string | null): string {
  const n = numero(bolsas, 0)
  const piezas = n === null || Number.isNaN(n) ? null : piezasDeBolsas(categoria, n)
  return piezas === null ? '' : String(piezas)
}
function proponerPiezas() {
  const nueva = propuestaDePiezas(f.bolsas, f.categoriaFija)
  if (f.piezas === '' || f.piezas === propuestas) f.piezas = nueva
  propuestas = nueva
}
const kgDeLasCajas = computed(() => {
  const cajas = numero(f.cajas, 0)
  return cajas && !Number.isNaN(cajas) ? textoEscalado(pesoDeCajasG(cajas), 3) : ''
})
function cambiarCombinacion() {
  if (!categorias.value.some((c) => c.valor === f.categoriaFija)) f.categoriaFija = null
  editado('mareaProductoId')
}

const avisoPeso = computed(() => {
  const { datos } = leer(f)
  return validarRegistroProduccion(paraRevisar(datos)).find((h) => h.nivel === 'advertencia')?.mensaje
})

/** La combinación recién cargada (la que no estaba) queda elegida. */
const antes = new Set<string>()
function abrirCombinacion() {
  antes.clear()
  for (const c of combinaciones.value) antes.add(c.id)
  nueva.value = true
}
watch(combinaciones, (lista) => {
  const agregada = antes.size ? lista.find((c) => !antes.has(c.id)) : undefined
  if (agregada) f.mareaProductoId = agregada.id
})
async function cerrarCombinacion() {
  nueva.value = undefined
  await iniciar()
}

onMounted(async () => {
  await iniciar()
  if (props.campoInicial) irAlCampo(campoDe(props.campoInicial, conListaFija(f.mareaProductoId)))
})
</script>

<template>
  <div ref="raiz">
    <Ventana :titulo="`Producción · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'}`" :es-alta="!registro" :ocupado="ocupado" :aviso="aviso" :solo-lectura="!esPropietario"
      ancho="max-w-2xl" @guardar="guardar" @cancelar="cancelar">
      <fieldset class="grid grid-cols-4 gap-3">
        <legend class="eyebrow mb-2">Registro</legend>
        <CampoFecha v-model="f.fecha" nombre="fecha" etiqueta="Fecha" :error="errores.fecha" @editado="editado('fecha')" />
        <div class="col-span-3 flex items-end gap-1 self-start" @keydown.insert.prevent="abrirCombinacion">
          <CampoOpciones v-model="f.mareaProductoId" class="min-w-0 flex-1" nombre="mareaProductoId" etiqueta="Especie y producto" :opciones="opciones"
            :error="errores.mareaProductoId" @update:model-value="cambiarCombinacion" />
          <button type="button" tabindex="-1" class="btn-ghost btn-dense px-2!" title="Cargar una especie y producto nuevos (Ins)"
            aria-label="Cargar una especie y producto nuevos" @click="abrirCombinacion">
            <Plus class="size-4" aria-hidden="true" />
          </button>
        </div>
        <CampoOpciones v-model="f.lanceId" class="col-span-2" nombre="lanceId" etiqueta="Lance" :opciones="opcionesLance(lances)"
          :error="errores.lanceId" @update:model-value="editado('lanceId')" />
        <Campo v-model="f.operarios" class="col-span-2" nombre="operarios" etiqueta="Operarios" tipo="numero" :maximo="3" :error="errores.operarios"
          @editado="editado('operarios')" />
        <template v-if="porCajas">
          <CampoOpciones v-model="f.categoriaFija" class="col-span-2" nombre="categoriaFija" etiqueta="Categoría" :opciones="categorias"
            :error="errores.categoriaFija" @update:model-value="editado('categoriaFija')" />
          <Campo v-model="f.cajas" nombre="cajas" etiqueta="Cajas" tipo="numero" :maximo="6" :error="errores.cajas"
            ayuda="Cada caja es de 2 kg" @editado="editado('cajas')" />
          <Campo :model-value="kgDeLasCajas" nombre="kgCajas" etiqueta="Producido" sufijo="kg" deshabilitado @update:model-value="() => {}" />
        </template>
        <template v-else-if="porBolsas">
          <CampoOpciones v-if="categorias.length" v-model="f.categoriaFija" class="col-span-4" nombre="categoriaFija" etiqueta="Categoría" :opciones="categorias"
            :error="errores.categoriaFija" @update:model-value="proponerPiezas(); editado('categoriaFija')" />
          <Campo v-model="f.bolsas" nombre="bolsas" etiqueta="Bolsas" tipo="numero" :maximo="6" :error="errores.bolsas"
            @editado="proponerPiezas(); editado('bolsas')" />
          <Campo v-model="f.piezas" nombre="piezas" etiqueta="Piezas" tipo="numero" :maximo="6" :error="errores.piezas" @editado="editado('piezas')" />
          <Campo v-model="f.pesoKg" :decimales="3" class="col-span-2" nombre="pesoKg" etiqueta="Producido" tipo="numero" sufijo="kg" :maximo="9"
            :error="errores.pesoKg" :aviso="avisoPeso" @editado="editado('pesoKg')" />
        </template>
        <template v-else>
          <CampoOpciones v-if="categorias.length" v-model="f.categoriaFija" class="col-span-2" nombre="categoriaFija" etiqueta="Categoría" :opciones="categorias"
            :error="errores.categoriaFija" @update:model-value="editado('categoriaFija')" />
          <Campo v-else v-model="f.categoria" class="col-span-2" nombre="categoria" etiqueta="Categoría" :maximo="40" :error="errores.categoria"
            ayuda="Talla o calidad: grande, chico, primera…" @editado="editado('categoria')" />
          <Campo v-model="f.pesoKg" :decimales="3" class="col-span-2" nombre="pesoKg" etiqueta="Producido" tipo="numero" sufijo="kg" :maximo="9"
            :error="errores.pesoKg" :aviso="avisoPeso" @editado="editado('pesoKg')" />
        </template>
      </fieldset>
      <div class="mt-4">
        <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Comentarios" tipo="area" :maximo="500" @editado="editado('comentarios')" />
      </div>
      <!-- Fuera del recorrido de teclado: se elige una vez y queda -->
      <label v-if="!registro" class="mt-3 flex items-center gap-2 text-sm">
        <input v-model="porProducto" type="checkbox" class="size-4" tabindex="-1" data-campo="porProducto" />
        <span>Cargar por producto <span class="text-text-muted">· al continuar, mantiene producto y categoría y pasa al día siguiente</span></span>
      </label>
    </Ventana>
    <FormCombinacion v-if="nueva" :lote="lote" :catalogos="catalogos" :combinacion="null" :es-propietario="esPropietario" @cerrar="cerrarCombinacion" @actualizado="emit('actualizado')" />
  </div>
</template>
