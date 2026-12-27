<script setup lang="ts">
// Producción de una marea de poteras, como en OBS 2027: las clasificaciones de blocks con su peso, y lo que suma cada
// lance. Los blocks de cada lance se cargan en el lance.
import { Plus, Save, Trash2 } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { BLOCKS_POR_CLASIFICACION, FACTOR_CALAMAR_X100, PRODUCTOS_BLOCK } from '../../domain';
import Campo from '../../obs-ui/Campo.vue';
import CampoOpciones from '../../obs-ui/CampoOpciones.vue';
import { blocksDeLance, clasificacionesDe, illexDe, type ClasificacionBlock } from '../../obs-ui/calamar';
import { confirmar } from '../../obs-ui/dialogos';
import { numero, textoEscalado, textoKg } from '../../obs-ui/lance';
import { combinacionesDe } from '../../obs-ui/produccion';
import { sonarError } from '../../obs-ui/sonido';
import datosMareaService from '../../services/datos-marea.service';
import { fmtFechaUI } from '../../types/correccion.types';

const props = defineProps<{ lote: any; catalogos: any; esPropietario: boolean }>();
const emit = defineEmits<{ (e: 'actualizado'): void }>();

const PRODUCTOS = [{ valor: 'ENTERO', texto: 'Entero' }, { valor: 'VAINA', texto: 'Vaina' }, { valor: 'REJO', texto: 'Rejo' }];
interface Fila {
  id: string | null;
  producto: string;
  categoria: string;
  peso: string;
}

const illex = computed(() => illexDe(props.catalogos));
const clasificaciones = computed<ClasificacionBlock[]>(() => clasificacionesDe(props.lote, props.catalogos));
const aFilas = (): Fila[] => clasificaciones.value.map((c) => ({ id: c.id, producto: c.producto, categoria: c.categoria, peso: textoEscalado(c.pesoBlockG, 3) }));
const filas = ref<Fila[]>(aFilas());
watch(clasificaciones, () => (filas.value = aFilas()));
const cambiado = computed(() => JSON.stringify(filas.value) !== JSON.stringify(aFilas()));
const errores = ref<Record<string, string>>({});
const ocupado = ref(false);

function agregar() {
  const ultima = filas.value.at(-1);
  filas.value.push({ id: null, producto: ultima?.producto ?? 'ENTERO', categoria: '', peso: ultima?.peso ?? '' });
}

const muestreados = (c: ClasificacionBlock) =>
  (props.lote.muestras ?? []).filter((m: any) => m.origen === 2 && m.mareaProductoId === c.mareaProductoId && m.categoria === c.categoria).length;
const producidos = (c: ClasificacionBlock) =>
  (props.lote.producciones ?? [])
    .filter((r: any) => r.mareaProductoId === c.mareaProductoId && r.categoria === c.categoria && r.lanceId)
    .reduce((s: number, r: any) => s + (r.cajas ?? 0), 0);
/** Lo ya cargado con la clasificación de una fila; las nuevas no tienen nada. */
const uso = computed(() =>
  filas.value.map((f) => {
    const c = clasificaciones.value.find((x) => x.id === f.id);
    return c && { producidos: producidos(c), muestreados: muestreados(c) };
  }),
);

async function quitar(i: number) {
  const f = filas.value[i]!;
  if (f.id || f.categoria.trim()) {
    const nombre = [PRODUCTOS.find((p) => p.valor === f.producto)!.texto, f.categoria.trim()].join(' ').trim();
    if (!(await confirmar(`¿Quitar la clasificación «${nombre}»? El cambio se aplica al pulsar Guardar.`, { porDefecto: 'cancelar' }))) return;
  }
  filas.value.splice(i, 1);
  errores.value = {};
}

async function guardar() {
  errores.value = {};
  const datos = filas.value.map((f) => ({ ...f, categoria: f.categoria.trim(), pesoBlockG: numero(f.peso, 3) ?? NaN }));
  datos.forEach((d, i) => {
    if (!d.categoria) errores.value[`categoria-${i}`] = 'Falta el nombre';
    else if (datos.findIndex((o) => o.producto === d.producto && o.categoria.toUpperCase() === d.categoria.toUpperCase()) !== i) {
      errores.value[`categoria-${i}`] = 'Clasificación repetida';
    } else if (clasificaciones.value.some((c) => c.id !== d.id && c.producto === d.producto && c.categoria === d.categoria && datos.some((o) => o.id === c.id && o.categoria !== c.categoria))) {
      // Al renombrar, lo producido y muestreado sigue a la clasificación: tomar el nombre que otra deja los mezclaría
      errores.value[`categoria-${i}`] = 'Ese nombre lo está dejando otra: guarde primero ese cambio';
    }
    if (!(d.pesoBlockG > 0)) errores.value[`pesoBlock-${i}`] = 'Falta el peso';
  });
  if (Object.keys(errores.value).length) return sonarError();

  const combinaciones = combinacionesDe(props.lote, props.catalogos).filter((c) => c.especieId === illex.value);
  ocupado.value = true;
  try {
    for (const producto of PRODUCTOS_BLOCK) {
      const propias = datos.filter((d) => d.producto === producto);
      const actuales = clasificaciones.value.filter((c) => c.producto === producto);
      const igual =
        propias.length === actuales.length &&
        propias.every((d) => actuales.some((c) => c.id === d.id && c.categoria === d.categoria && c.pesoBlockG === d.pesoBlockG));
      if (igual) continue;
      const mp = combinaciones.find((c) => c.producto === producto && !c.enDesuso) ?? combinaciones.find((c) => c.producto === producto);
      const catalogo = (props.catalogos.productos ?? []).find((p: any) => p.codigo === producto);
      if (!mp && !catalogo) throw new Error(`El producto ${producto} no está en el catálogo.`);
      await datosMareaService.guardar(props.lote.id, 'imp_mareas_productos', {
        id: mp?.id,
        datos: {
          ...(mp ? {} : { especieId: illex.value, productoId: catalogo.id, factorConversionX100: FACTOR_CALAMAR_X100[producto] ?? null }),
          categorias: propias.length ? JSON.stringify(propias.map((d) => d.categoria)) : null,
          categoriasBlock: propias.map((d) => ({
            ...(d.id && actuales.some((c) => c.id === d.id) ? { id: d.id } : {}),
            categoria: d.categoria,
            pesoBlockG: d.pesoBlockG,
          })),
        },
      });
    }
    toast.success('Clasificaciones guardadas.');
  } catch (error: any) {
    sonarError();
    toast.error(error.message || 'No se pudieron guardar las clasificaciones.');
  } finally {
    ocupado.value = false;
    emit('actualizado');
  }
}

const resumen = computed(() =>
  [...(props.lote.lances ?? [])]
    .sort((a: any, b: any) => a.nroLance - b.nroLance)
    .map((l: any) => {
      const blocks = blocksDeLance(props.lote, clasificaciones.value, l.id);
      return {
        id: l.id,
        nro: l.nroLance,
        fecha: l.fecha,
        blocks: blocks.reduce((s: number, b: any) => s + b.cajas, 0),
        produccionG: (props.lote.producciones ?? []).filter((r: any) => r.lanceId === l.id).reduce((s: number, r: any) => s + (r.pesoG ?? 0), 0),
        calamarG: (props.lote.capturas ?? [])
          .filter((c: any) => c.lanceId === l.id && c.especieId === illex.value)
          .reduce((s: number, c: any) => s + (c.datoCapturaX100 ?? 0) * 10, 0),
      };
    }),
);
const totales = computed(() =>
  resumen.value.reduce(
    (t, l) => ({ blocks: t.blocks + l.blocks, produccionG: t.produccionG + l.produccionG, calamarG: t.calamarG + l.calamarG }),
    { blocks: 0, produccionG: 0, calamarG: 0 },
  ),
);
</script>

<template>
  <div class="obs-ui grid grid-cols-1 gap-4 xl:grid-cols-2">
    <section class="min-w-0 rounded-2xl border border-border bg-surface p-4">
      <h2 class="text-lg font-black text-text">Clasificaciones de blocks</h2>
      <p class="mt-1 text-sm text-text-muted">Las que elabora el buque y el peso de cada block. Vaina cuenta doble en la captura; rejo no cuenta.</p>
      <div class="mt-3 overflow-x-auto">
        <table class="w-full text-left text-sm text-text">
          <thead class="text-xs uppercase text-text-muted">
            <tr><th class="p-1">Producto</th><th class="p-1">Clasificación</th><th class="p-1">Peso del block</th><th class="p-1" title="Blocks producidos">Prod.</th><th class="p-1" title="Blocks muestreados">Muestr.</th><th class="p-1"><span class="sr-only">Quitar</span></th></tr>
          </thead>
          <tbody>
            <tr v-for="(f, i) in filas" :key="f.id ?? `nueva-${i}`" class="align-top">
              <td class="p-1"><CampoOpciones v-model="f.producto" class="w-24" :nombre="`producto-${i}`" :etiqueta="`Producto ${i + 1}`" sin-rotulo :opciones="PRODUCTOS" :deshabilitado="!!f.id || !esPropietario" /></td>
              <td class="p-1"><Campo v-model="f.categoria" class="w-24" :nombre="`categoria-${i}`" :etiqueta="`Clasificación ${i + 1}`" sin-rotulo :maximo="40" :deshabilitado="!esPropietario" :error="errores[`categoria-${i}`]" /></td>
              <td class="p-1"><Campo v-model="f.peso" class="w-24" :nombre="`pesoBlock-${i}`" :etiqueta="`Peso del block ${i + 1}`" sin-rotulo tipo="numero" sufijo="kg" :maximo="7" :decimales="3" :deshabilitado="!esPropietario" :error="errores[`pesoBlock-${i}`]" /></td>
              <td class="p-1 pt-3 font-mono">{{ uso[i]?.producidos ?? '' }}</td>
              <td class="p-1 pt-3 font-mono" :class="{ 'text-warning': f.producto !== 'REJO' && uso[i]?.producidos && uso[i]!.muestreados < BLOCKS_POR_CLASIFICACION }">
                {{ uso[i] && f.producto !== 'REJO' ? `${uso[i]!.muestreados} de ${BLOCKS_POR_CLASIFICACION}` : '' }}
              </td>
              <td class="p-1">
                <button v-if="esPropietario" type="button" class="btn-ghost btn-dense text-error" :aria-label="`Quitar la clasificación ${i + 1}`"
                  :disabled="!!(uso[i]?.producidos || uso[i]?.muestreados)" :title="uso[i]?.producidos || uso[i]?.muestreados ? 'Tiene blocks producidos o muestreados: no se puede quitar' : 'Quitar'"
                  @click="quitar(i)"><Trash2 class="size-4" aria-hidden="true" /></button>
              </td>
            </tr>
            <tr v-if="!filas.length"><td colspan="6" class="p-1 text-text-muted">Todavía no hay clasificaciones.</td></tr>
          </tbody>
        </table>
      </div>
      <div v-if="esPropietario" class="mt-3 flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="agregar"><Plus class="size-4" aria-hidden="true" />Agregar clasificación</button>
        <button type="button" class="btn-primary" :disabled="!cambiado || ocupado" @click="guardar"><Save class="size-4" aria-hidden="true" />Guardar</button>
      </div>
    </section>

    <section class="min-w-0 rounded-2xl border border-border bg-surface p-4">
      <h2 class="text-lg font-black text-text">Producción por lance</h2>
      <p class="mt-1 text-sm text-text-muted">Los blocks se cargan en cada lance. La captura suma la producción, la muestra y el descarte.</p>
      <div class="mt-3 max-h-[60vh] overflow-auto">
        <table class="w-full text-left text-sm text-text">
          <thead class="text-xs uppercase text-text-muted">
            <tr><th class="p-1">Lance</th><th class="p-1">Fecha</th><th class="p-1 text-right">Blocks</th><th class="p-1 text-right">Producción kg</th><th class="p-1 text-right">Captura calamar kg</th></tr>
          </thead>
          <tbody>
            <tr v-for="l in resumen" :key="l.id" class="border-t border-border">
              <td class="p-1">{{ l.nro }}</td><td class="p-1">{{ fmtFechaUI(l.fecha) }}</td>
              <td class="p-1 text-right font-mono">{{ l.blocks }}</td><td class="p-1 text-right font-mono">{{ textoKg(l.produccionG) }}</td><td class="p-1 text-right font-mono">{{ textoKg(l.calamarG) }}</td>
            </tr>
            <tr v-if="!resumen.length"><td colspan="5" class="p-1 text-text-muted">Todavía no hay lances.</td></tr>
          </tbody>
          <tfoot v-if="resumen.length">
            <tr class="border-t-2 border-border font-semibold">
              <td colspan="2" class="p-1">Total</td><td class="p-1 text-right font-mono">{{ totales.blocks }}</td>
              <td class="p-1 text-right font-mono">{{ textoKg(totales.produccionG) }}</td><td class="p-1 text-right font-mono">{{ textoKg(totales.calamarG) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  </div>
</template>
