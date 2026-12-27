<script setup lang="ts">
// Combinación especie + producto de la marea (BR-PRO): qué se elabora a bordo, con qué factor de conversión
// (kg de pescado entero por kg de producto) y con qué categorías. Los registros de producción las eligen.
// El producto se elige de la lista o se agrega uno propio.
import { X } from 'lucide-vue-next'
import { categoriasDeCombinacion, proponerFactorX100, validarMareaProducto } from '../../domain'
import { computed, nextTick, onMounted, ref } from 'vue'
import datosMareaService from '../../services/datos-marea.service'
import { combinacionesDe, type Combinacion } from '../../obs-ui/produccion'
import Campo from '../../obs-ui/Campo.vue'
import CampoCatalogo from '../../obs-ui/CampoCatalogo.vue'
import CampoOpciones from '../../obs-ui/CampoOpciones.vue'
import Ventana from '../../obs-ui/Ventana.vue'
import { opcionesEspecies } from '../../obs-ui/especies'
import { useFormulario, type Invalido } from '../../obs-ui/formulario'
import { numero, textoEscalado } from '../../obs-ui/lance'

const props = defineProps<{ lote: any; catalogos: any; esPropietario: boolean; combinacion: Combinacion | null }>()
const emit = defineEmits<{ cerrar: []; actualizado: [] }>()

const c = props.combinacion
const catalogos = computed<{ especies: any[]; productos: any[] }>(() => props.catalogos)

const usada = computed(() => (c?.registros ?? 0) + (c?.muestras ?? 0) > 0)
const especies = opcionesEspecies(catalogos.value.especies)
const productos = computed(() =>
  catalogos.value.productos.map((p) => ({ valor: p.id as string | null, texto: p.codigo, detalle: p.descripcion ?? undefined }))
)
const productoDe = (id: string | null) => catalogos.value.productos.find((p) => p.id === id)

function inicial() {
  return {
    especieId: (c?.especieId ?? null) as string | null,
    productoId: (c?.productoId ?? null) as string | null,
    factor: textoEscalado(c?.factorConversionX100, 2),
    factorBuque: textoEscalado(c?.factorBuqueX100, 2),
    /** `antes` es el nombre con que ya estaba: si cambia, sus registros pasan al nuevo. */
    categorias: (c?.categoriasPropias ?? []).map((nombre) => ({ antes: nombre as string | null, nombre })),
    nueva: '',
    comentarios: c?.comentarios ?? ''
  }
}
type Valores = ReturnType<typeof inicial>

/** Langostino, tronco y cabezas de merluza negra traen sus categorías y no se configuran. */
function fijasDe(especieId: string | null, productoId: string | null): string[] | null {
  const especie = catalogos.value.especies.find((e) => e.id === especieId)
  const producto = productoDe(productoId)
  if (!especie || !producto) return null
  const { fijas, lista } = categoriasDeCombinacion(especie.codigoInidep, producto.codigo, [])
  return fijas ? (lista ?? []) : null
}

function leer(f: Valores) {
  const invalidos: Invalido[] = []
  let factor = numero(f.factor, 2)
  if (factor !== null && (Number.isNaN(factor) || factor < 0)) {
    invalidos.push({ campo: 'factor', mensaje: 'Número no válido (hasta 2 decimales)' })
    factor = null
  }
  let factorBuque = numero(f.factorBuque, 2)
  if (factorBuque !== null && (Number.isNaN(factorBuque) || factorBuque < 0)) {
    invalidos.push({ campo: 'factorBuque', mensaje: 'Número no válido (hasta 2 decimales)' })
    factorBuque = null
  }
  if (f.especieId === null) invalidos.push({ campo: 'especieId', mensaje: 'Falta la especie' })
  if (f.productoId === null) invalidos.push({ campo: 'productoId', mensaje: 'Falta el producto' })
  if (f.especieId === null || f.productoId === null) return { datos: null, invalidos }
  const fijas = fijasDe(f.especieId, f.productoId)
  // Lo que quedó escrito sin agregar también cuenta
  const categoriasPropias = fijas ? [] : [...f.categorias.map((x) => x.nombre), f.nueva].map((x) => x.trim()).filter(Boolean)
  const renombres = f.categorias.flatMap((x) => (x.antes && x.nombre.trim() && x.antes !== x.nombre.trim() ? [{ de: x.antes, a: x.nombre.trim() }] : []))
  return {
    invalidos,
    datos: {
      especieId: f.especieId, productoId: f.productoId, factorConversionX100: factor, factorBuqueX100: factorBuque, categoriasPropias, renombres,
      comentarios: f.comentarios.trim() || null
    }
  }
}

const { f, errores, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !c,
  foco: () => (c ? 'factor' : 'especieId'),
  preparar: (f) => {
    const { datos, invalidos } = leer(f)
    const problemas = [
      ...invalidos,
      ...(datos ? validarMareaProducto(datos).filter((h) => h.nivel === 'error').map((h) => ({ campo: (h.campo === 'factorBuqueX100' ? 'factorBuque' : h.campo === 'factorConversionX100' ? 'factor' : h.campo) ?? 'factor', mensaje: h.mensaje })) : [])
    ]
    return {
      problemas,
      guardar: async () => {
        if (!datos) return
        const { categoriasPropias, renombres, ...columnas } = datos
        const id = c?.id
        await datosMareaService.corregir(props.lote.id, [
          {
            accion: 'guardar',
            tabla: 'imp_mareas_productos',
            id,
            datos: { ...columnas, categorias: categoriasPropias.length ? JSON.stringify(categoriasPropias) : null },
          },
          // Los registros de una categoría renombrada pasan al nombre nuevo
          ...(props.lote.producciones ?? []).flatMap((p: any) => {
            const cambio = p.mareaProductoId === id ? renombres.find((x) => x.de === p.categoria) : undefined
            return cambio ? [{ accion: 'guardar' as const, tabla: 'imp_producciones', id: p.id, datos: { categoria: cambio.a } }] : []
          }),
        ])
        emit('actualizado')
      }
    }
  },
  cerrar: () => emit('cerrar')
})

const aviso = computed(() => {
  const { datos } = leer(f)
  return datos ? validarMareaProducto(datos).find((h) => h.nivel === 'advertencia')?.mensaje : undefined
})

/** BR-PRO-002: el producto entero propone factor 1, si todavía no hay uno. */
function cambiarProducto() {
  const codigo = productoDe(f.productoId)?.codigo
  if (!f.factor.trim() && codigo) {
    const propuesto = proponerFactorX100(codigo)
    if (propuesto !== null) f.factor = textoEscalado(propuesto, 2)
  }
  editado('productoId')
}

// ── Categorías ──────────────────────────────────────────────────────────────
const fijas = computed(() => fijasDe(f.especieId, f.productoId))
async function agregarCategoria(e: KeyboardEvent) {
  const nombre = f.nueva.trim()
  // Enter en blanco sigue de largo, como en cualquier campo
  if (!nombre || e.ctrlKey) return
  e.preventDefault()
  e.stopPropagation()
  if (!f.categorias.some((x) => x.nombre.trim().toUpperCase() === nombre.toUpperCase())) f.categorias.push({ antes: null, nombre })
  f.nueva = ''
  await nextTick()
}

onMounted(iniciar)
</script>

<template>
  <div ref="raiz">
    <Ventana :titulo="`Especie y producto · Marea ${lote.marea?.nroMarea ?? '—'}/${lote.marea?.anioMarea ?? '—'}`" :es-alta="!combinacion" :ocupado="ocupado" :solo-lectura="!esPropietario"
      ancho="max-w-2xl" @guardar="guardar" @cancelar="cancelar">
      <p v-if="usada" class="text-warning mb-3 text-sm" role="note">
        La usan
        <template v-if="combinacion!.registros">{{ combinacion!.registros }} registro{{ combinacion!.registros > 1 ? 's' : '' }} de producción</template>
        <template v-if="combinacion!.registros && combinacion!.muestras"> y </template>
        <template v-if="combinacion!.muestras">{{ combinacion!.muestras }} muestra{{ combinacion!.muestras > 1 ? 's' : '' }} de producción</template>:
        la especie y el producto no se cambian. El factor que corrija aquí vale para todo lo cargado; para cambiarlo desde una fecha,
        use «Cambiar factor» en la pestaña Acciones e Historial.
      </p>
      <fieldset class="grid grid-cols-2 gap-3">
        <legend class="eyebrow mb-2">Qué se elabora</legend>
        <CampoCatalogo v-model="f.especieId" nombre="especieId" etiqueta="Especie" :opciones="especies" :error="errores.especieId"
          :deshabilitado="usada" @editado="editado('especieId')" />
        <CampoOpciones v-model="f.productoId" nombre="productoId" etiqueta="Producto" :opciones="productos"
          :error="errores.productoId" :deshabilitado="usada" @update:model-value="cambiarProducto" />
        <Campo v-model="f.factor" :decimales="2" nombre="factor" etiqueta="Factor de conversión" tipo="numero" :maximo="6" :error="errores.factor"
          :aviso="aviso" ayuda="Kg de pescado entero por cada kg de producto: entero 1, filete 2,5…" @editado="editado('factor')" />
        <Campo v-model="f.factorBuque" :decimales="2" nombre="factorBuque" etiqueta="Factor del buque" tipo="numero" :maximo="6" :error="errores.factorBuque"
          ayuda="El que usa la empresa, si difiere del suyo: va en la planilla de merluza" @editado="editado('factorBuque')" />
      </fieldset>

      <fieldset class="mt-4" data-categorias>
        <legend class="eyebrow mb-2">Categorías</legend>
        <p v-if="fijas" class="text-text-muted text-sm" data-categorias-fijas>
          {{ fijas.length ? `Las estándar: ${fijas.join(', ')}.` : 'Este producto no lleva categorías.' }}
        </p>
        <template v-else>
          <ul v-if="f.categorias.length" class="mb-2 flex flex-wrap gap-2" role="list">
            <li v-for="(x, i) in f.categorias" :key="i" class="flex items-center gap-0.5">
              <input v-model="x.nombre" class="input input-dense w-36" maxlength="40" :aria-label="`Categoría ${i + 1}`" data-categoria />
              <button type="button" tabindex="-1" class="btn-ghost btn-dense px-1!" :aria-label="`Quitar la categoría ${x.nombre}`"
                @click="f.categorias.splice(i, 1)">
                <X class="size-4" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <input v-model="f.nueva" class="input input-dense w-64" maxlength="40" data-campo="categoriaNueva" aria-label="Categoría nueva"
            placeholder="Escriba una y presione Enter" @keydown.enter="agregarCategoria" />
          <p class="text-text-muted mt-1 text-xs">
            Tallas o calidades en que se clasifica este producto; todas con el mismo factor. Sin ninguna, la categoría se escribe en cada registro.
          </p>
        </template>
      </fieldset>

      <div class="mt-4">
        <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Comentarios" tipo="area" :maximo="500" @editado="editado('comentarios')" />
      </div>
    </Ventana>
  </div>
</template>
