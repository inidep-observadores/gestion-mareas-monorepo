<template>
  <div ref="contenedor" class="flex h-[calc(100vh-19rem)] min-h-[540px] gap-0">
    <!-- Lista izquierda de producción -->
    <ListaOBS
      v-model:elegido="prodSeleccionadaId"
      titulo="Producción"
      :columnas="columnas"
      :filas="produccionesEnriquecidas"
      vacio="Todavía no hay registros de producción en esta marea."
      :filtro-fecha="true"
      :ocupada="modalProdAbierto || modalCombAbierto || modalDiaLangostinoAbierto || modalDiaBolsasAbierto || !!confirmEliminar"
      :readonly="!esPropietario"
      @agregar="abrirNuevaProd"
      @editar="abrirEditarProd($event)"
      @eliminar="pedirEliminarProd($event)"
    >
      <template #herramientas>
        <button
          v-if="hayLangostino && esPropietario"
          type="button"
          @click="abrirDiaLangostino"
          class="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold transition-colors"
        >
          Langostino por día
        </button>
        <button
          v-if="hayBolsas && esPropietario"
          type="button"
          @click="abrirDiaBolsas"
          class="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted text-xs font-bold transition-colors"
        >
          Merluza negra por día
        </button>
      </template>
    </ListaOBS>

    <!-- Divisor arrastrable -->
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Ancho de la barra de control"
      tabindex="0"
      class="group flex w-3 shrink-0 cursor-col-resize touch-none items-center justify-center focus:outline-none"
      @pointerdown="arrastrarDivisor"
      @keydown="teclasDivisor"
      @dblclick="anchoLateral = ANCHO_INICIAL"
    >
      <span class="bg-border group-hover:bg-primary group-focus-visible:bg-primary h-12 w-1 rounded-full transition-colors" />
    </div>

    <!-- Barra lateral derecha: Especies y Productos + Resumen merluza negra + Balance diario -->
    <aside
      class="flex shrink-0 flex-col gap-3 min-h-0 overflow-hidden"
      :style="{ width: `${anchoLateral}px` }"
    >
      <!-- 1. Especies y Productos -->
      <section class="bg-surface rounded-2xl border border-border shadow-theme-xs p-4 shrink-0">
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="flex items-center gap-1.5 text-left"
            @click="combinacionesAbiertas = !combinacionesAbiertas"
          >
            <span class="text-xs text-text-muted transition-transform" :class="{ 'rotate-90': combinacionesAbiertas }">▸</span>
            <h3 class="text-[11px] font-black uppercase tracking-widest text-text">
              Especies y productos ({{ combinaciones.length }})
            </h3>
          </button>
          <button
            v-if="esPropietario"
            type="button"
            @click="abrirNuevaComb"
            class="px-2.5 py-1 rounded-lg border border-border bg-surface-muted hover:bg-surface text-[11px] font-bold text-text transition-colors"
          >
            + Agregar
          </button>
        </div>

        <div v-if="combinacionesAbiertas" class="mt-2.5 max-h-40 overflow-auto">
          <ul v-if="combinaciones.length" class="divide-y divide-border text-xs">
            <li
              v-for="c in combinaciones"
              :key="c.id"
              class="py-1.5 flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <span class="font-bold text-text truncate">{{ c.especieNombre }}</span>
                <span class="text-text-muted"> · {{ c.productoCodigo }}</span>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span class="font-mono text-text-muted">× {{ fmtFactor(c.factorX100) }}</span>
                <button
                  v-if="esPropietario"
                  type="button"
                  :disabled="c.enUso"
                  @click="pedirEliminarComb(c)"
                  class="px-1.5 py-0.5 rounded text-error hover:bg-error/10 disabled:opacity-30 disabled:pointer-events-none text-xs font-bold"
                  :title="c.enUso ? 'En uso por registros o muestras' : 'Quitar combinación'"
                >
                  ✕
                </button>
              </div>
            </li>
          </ul>
          <p v-else class="text-xs text-text-muted">
            Sin combinaciones cargadas. Indique especie, producto y factor de conversión.
          </p>
        </div>
      </section>

      <!-- 2. Resumen merluza negra por categoría -->
      <section v-if="hayBolsas" class="bg-surface rounded-2xl border border-border shadow-theme-xs p-4 shrink-0">
        <button
          type="button"
          class="flex items-center gap-1.5 text-left"
          @click="resumenAbierto = !resumenAbierto"
        >
          <span class="text-xs text-text-muted transition-transform" :class="{ 'rotate-90': resumenAbierto }">▸</span>
          <h3 class="text-[11px] font-black uppercase tracking-widest text-text">
            Merluza negra por categoría
          </h3>
        </button>
        <div v-if="resumenAbierto" class="mt-2.5 max-h-48 overflow-auto">
          <table v-if="resumenMerluzaNegra.length" class="w-full text-xs">
            <thead class="text-text-muted text-[10px] uppercase border-b border-border">
              <tr>
                <th class="py-1 text-left font-bold">Producto</th>
                <th class="py-1 text-right font-bold">Bolsas</th>
                <th class="py-1 text-right font-bold">Piezas</th>
                <th class="py-1 text-right font-bold">Kilos</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border/50">
              <tr v-for="r in resumenMerluzaNegra" :key="`${r.producto}|${r.categoria}`">
                <td class="py-1 font-medium text-text">{{ r.producto }} {{ r.categoria ?? '' }}</td>
                <td class="py-1 text-right font-mono">{{ r.bolsas || '' }}</td>
                <td class="py-1 text-right font-mono">{{ r.piezas || '' }}</td>
                <td class="py-1 text-right font-mono font-bold">{{ fmtKg(r.pesoG) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="text-xs text-text-muted">Sin producción de merluza negra.</p>
        </div>
      </section>

      <!-- 3. Balance diario / acumulado -->
      <section class="bg-surface rounded-2xl border border-border shadow-theme-xs p-4 flex min-h-0 flex-1 flex-col">
        <div class="flex items-center justify-between gap-2 shrink-0">
          <h3 class="text-[11px] font-black uppercase tracking-widest text-text">
            {{ esPalangre ? 'Balance acumulado' : 'Balance diario' }}
          </h3>
          <button
            type="button"
            @click="cargarControl"
            class="text-[11px] font-bold text-primary hover:underline"
          >
            {{ cargandoControl ? 'Calculando...' : 'Actualizar' }}
          </button>
        </div>
        <p class="text-[11px] text-text-muted mt-1 shrink-0 leading-snug">
          Captura neta + remanente anterior contra producción en equivalente vivo (tolerancia 5 %).
        </p>

        <div v-if="balanceFilas.length" class="mt-2 min-h-0 flex-1 overflow-auto">
          <table class="w-full text-xs">
            <thead class="bg-surface sticky top-0 z-10 text-text-muted text-[10px] uppercase border-b border-border">
              <tr>
                <th class="py-1.5 text-left font-bold">Día</th>
                <th class="py-1.5 text-left font-bold">Especie</th>
                <th class="py-1.5 text-right font-bold">Captura</th>
                <th class="py-1.5 text-right font-bold">Prod.</th>
                <th class="py-1.5 text-right font-bold">Dif.</th>
                <th v-if="!esPalangre" class="py-1.5 text-right font-bold">Sin proc. kg</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border/50">
              <tr
                v-for="b in balanceFilas"
                :key="`${b.fecha}|${b.especieId}`"
                :class="b.nivel === 'error' ? 'bg-error/10 text-error font-semibold' : b.nivel === 'advertencia' ? 'bg-warning/10 text-warning' : ''"
                :title="(b.mensajes ?? []).join('\n')"
              >
                <td class="py-1.5 pr-1.5 whitespace-nowrap">{{ fmtFechaUI(b.fecha) }}</td>
                <td class="py-1.5 pr-1.5 max-w-20 truncate">{{ b.especieNombre || b.especie }}</td>
                <td class="py-1.5 text-right font-mono">{{ fmtKg(b.netaG) }}</td>
                <td class="py-1.5 text-right font-mono">{{ fmtKg(b.reconstruidaG) }}</td>
                <td class="py-1.5 text-right font-mono font-bold">{{ fmtKg(b.diferenciaG) }}</td>
                <td v-if="!esPalangre" class="py-1 pl-2 text-right">
                  <input
                    type="number"
                    step="0.01"
                    :disabled="!esPropietario"
                    :value="b.declaradoG != null ? Number((b.declaradoG / 1000).toFixed(2)) : ''"
                    placeholder="0"
                    @change="guardarRemanenteInline(b, $event)"
                    class="w-20 px-2 py-0.5 rounded border border-border bg-background text-right font-mono text-xs text-text outline-none focus:border-primary"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="text-xs text-text-muted mt-3">
          Aparece cuando hay capturas y producción de la misma especie en un día.
        </p>
      </section>
    </aside>

    <!-- Modal Registro de Producción (FormProduccion) -->
    <VentanaOBS
      :show="modalProdAbierto"
      :titulo="prodEditId ? 'Editar registro de producción' : 'Nuevo registro de producción'"
      :es-alta="!prodEditId"
      :ocupado="guardando"
      :readonly="!esPropietario"
      ancho="max-w-2xl"
      @guardar="intentarGuardarProd"
      @cancelar="modalProdAbierto = false"
    >
      <div class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Fecha</label>
            <DatePicker v-model="formProd.fecha" :disabled="!esPropietario" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Especie y producto</label>
            <SelectInput
              :model-value="formProd.mareaProductoId ?? ''"
              @update:model-value="(v) => { formProd.mareaProductoId = v; alCambiarCombinacion(); }"
              :options="opcionesMareaProducto"
              :disabled="!esPropietario"
            />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-text-muted mb-1">Lance asociado (opcional)</label>
            <SelectInput
              :model-value="formProd.lanceId ?? ''"
              @update:model-value="(v) => (formProd.lanceId = v || null)"
              :options="[{ value: '', label: '— Producción del día —' }, ...opcionesLances]"
              :disabled="!esPropietario"
            />
          </div>
        </div>

        <!-- Modalidad 1: Langostino (porCajas) -->
        <div v-if="mpSeleccionado?.porCajas" class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Categoría</label>
            <SelectInput
              :model-value="formProd.categoria"
              @update:model-value="(v) => (formProd.categoria = v)"
              :options="opcionesCategoriaFija"
              :disabled="!esPropietario"
            />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Cajas</label>
            <input
              v-model.number="formProd.cajas"
              :disabled="!esPropietario"
              type="number"
              min="1"
              class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
              @input="recalcularPesoCajas"
            />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Peso estimado (kg)</label>
            <input
              :value="formProd.cajas && formProd.cajas > 0 ? (pesoDeCajasG(formProd.cajas) / 1000).toFixed(3) : '—'"
              disabled
              type="text"
              class="w-full px-3 py-2 rounded-lg border border-border bg-surface-muted text-sm font-mono text-right text-text-muted cursor-not-allowed"
            />
          </div>
        </div>

        <!-- Modalidad 2: Merluza negra (porBolsas) -->
        <div v-else-if="mpSeleccionado?.porBolsas" class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div v-if="mpSeleccionado.categorias?.length">
            <label class="block text-[11px] font-bold text-text-muted mb-1">Categoría</label>
            <SelectInput
              :model-value="formProd.categoria"
              @update:model-value="(v) => alCambiarCategoriaBolsas(v)"
              :options="opcionesCategoriaFija"
              :disabled="!esPropietario"
            />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Bolsas</label>
            <input
              v-model.number="formProd.bolsas"
              :disabled="!esPropietario"
              type="number"
              min="0"
              class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
              @input="proponerPiezas"
            />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Piezas</label>
            <input
              v-model.number="formProd.piezas"
              :disabled="!esPropietario"
              type="number"
              min="0"
              class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
            />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Peso (kg)</label>
            <input
              v-model.number="formProd.pesoKg"
              :disabled="!esPropietario"
              type="number"
              step="0.001"
              class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
            />
          </div>
        </div>

        <!-- Modalidad 3: Resto de especies / productos -->
        <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Categoría (opcional)</label>
            <input
              v-model="formProd.categoria"
              :disabled="!esPropietario"
              type="text"
              placeholder="Ej: L, M, S..."
              class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary"
            />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Peso producido (kg)</label>
            <input
              v-model.number="formProd.pesoKg"
              :disabled="!esPropietario"
              type="number"
              step="0.001"
              class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Operarios</label>
            <input
              v-model.number="formProd.operarios"
              :disabled="!esPropietario"
              type="number"
              min="0"
              class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
            />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-text-muted mb-1">Comentarios</label>
            <input
              v-model="formProd.comentarios"
              :disabled="!esPropietario"
              type="text"
              class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary"
            />
          </div>
        </div>

        <!-- Validación en vivo del registro -->
        <div v-if="hallazgosProd.length" class="space-y-1">
          <div
            v-for="(h, i) in hallazgosProd"
            :key="i"
            :class="[
              'text-xs rounded-lg px-3 py-1.5 border',
              h.nivel === 'error'
                ? 'bg-error/10 border-error/30 text-error font-semibold'
                : 'bg-warning/10 border-warning/30 text-warning',
            ]"
          >
            {{ h.mensaje }}
          </div>
        </div>
      </div>
    </VentanaOBS>

    <!-- Modal Combinación Especie + Producto -->
    <VentanaOBS
      :show="modalCombAbierto"
      titulo="Nueva especie y producto"
      :es-alta="true"
      :ocupado="guardando"
      ancho="max-w-md"
      @guardar="guardarComb"
      @cancelar="modalCombAbierto = false"
    >
      <div class="space-y-4">
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Especie</label>
          <SearchableSelect v-model="formComb.especieId" :options="opcionesEspecies" placeholder="Seleccione especie..." />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Producto</label>
          <SearchableSelect
            v-model="formComb.productoId"
            :options="(catalogos.productos ?? []).map((p: any) => ({ value: p.id, label: `${p.codigo} · ${p.nombre}` }))"
            placeholder="Seleccione producto..."
          />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-text-muted mb-1">Factor de conversión</label>
          <input
            v-model.number="formComb.factor"
            type="number"
            step="0.01"
            class="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-right text-text outline-none focus:border-primary"
          />
        </div>
      </div>
    </VentanaOBS>

    <!-- Modal Langostino por día -->
    <VentanaOBS
      :show="modalDiaLangostinoAbierto"
      titulo="Langostino por día"
      :es-alta="true"
      :ocupado="guardando"
      ancho="max-w-xl"
      @guardar="guardarDiaLangostino"
      @cancelar="modalDiaLangostinoAbierto = false"
    >
      <div class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Fecha</label>
            <DatePicker v-model="diaLangostino.fecha" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Lance asociado</label>
            <SelectInput
              :model-value="diaLangostino.lanceId ?? ''"
              @update:model-value="(v) => (diaLangostino.lanceId = v || null)"
              :options="[{ value: '', label: '— Producción del día —' }, ...opcionesLances]"
            />
          </div>
        </div>
        <div class="border border-border rounded-xl overflow-hidden">
          <table class="min-w-full divide-y divide-border text-xs">
            <thead class="bg-surface-muted/60 text-text-muted uppercase text-[11px]">
              <tr>
                <th class="px-3 py-2 text-left font-bold">Producto</th>
                <th class="px-3 py-2 text-left font-bold">Categoría</th>
                <th class="px-3 py-2 text-right font-bold w-28">Cajas</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border bg-surface">
              <tr v-for="r in renglonesLangostino" :key="r.clave">
                <td class="px-3 py-1.5 font-bold">{{ r.productoCodigo }}</td>
                <td class="px-3 py-1.5 font-mono">{{ r.categoria }}</td>
                <td class="px-3 py-1.5">
                  <input
                    v-model.number="diaLangostino.cajas[r.clave]"
                    type="number"
                    min="0"
                    class="w-full px-2.5 py-1 rounded border border-border bg-background text-right font-mono text-xs outline-none focus:border-primary"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="text-xs text-text-muted text-right">
          Total: <strong class="font-mono text-text">{{ totalDiaCajas }}</strong> cajas ({{ fmtKg(pesoDeCajasG(totalDiaCajas)) }} kg)
        </p>
      </div>
    </VentanaOBS>

    <!-- Modal Merluza negra por día -->
    <VentanaOBS
      :show="modalDiaBolsasAbierto"
      titulo="Merluza negra por día"
      :es-alta="true"
      :ocupado="guardando"
      ancho="max-w-3xl"
      @guardar="guardarDiaBolsas"
      @cancelar="modalDiaBolsasAbierto = false"
    >
      <div class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Fecha</label>
            <DatePicker v-model="diaBolsas.fecha" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-text-muted mb-1">Lance asociado</label>
            <SelectInput
              :model-value="diaBolsas.lanceId ?? ''"
              @update:model-value="(v) => (diaBolsas.lanceId = v || null)"
              :options="[{ value: '', label: '— Producción del día —' }, ...opcionesLances]"
            />
          </div>
        </div>
        <div class="border border-border rounded-xl overflow-hidden">
          <table class="min-w-full divide-y divide-border text-xs">
            <thead class="bg-surface-muted/60 text-text-muted uppercase text-[11px]">
              <tr>
                <th class="px-3 py-2 text-left font-bold">Producto / Categoría</th>
                <th class="px-3 py-2 text-right font-bold w-24">Bolsas</th>
                <th class="px-3 py-2 text-right font-bold w-24">Piezas</th>
                <th class="px-3 py-2 text-right font-bold w-28">Peso (kg)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border bg-surface">
              <tr v-for="r in renglonesBolsas" :key="r.clave">
                <td class="px-3 py-1.5">
                  <span class="font-bold">{{ r.rotulo }}</span>
                  <span v-if="r.descripcion" class="text-[11px] text-text-muted ml-1.5">{{ r.descripcion }}</span>
                </td>
                <td class="px-3 py-1.5">
                  <input
                    v-model.number="diaBolsas.bolsas[r.clave]"
                    type="number"
                    min="0"
                    class="w-full px-2 py-1 rounded border border-border bg-background text-right font-mono text-xs outline-none focus:border-primary"
                    @input="proponerPiezasDia(r)"
                  />
                </td>
                <td class="px-3 py-1.5">
                  <input
                    v-model.number="diaBolsas.piezas[r.clave]"
                    type="number"
                    min="0"
                    class="w-full px-2 py-1 rounded border border-border bg-background text-right font-mono text-xs outline-none focus:border-primary"
                  />
                </td>
                <td class="px-3 py-1.5">
                  <input
                    v-model.number="diaBolsas.pesoKg[r.clave]"
                    type="number"
                    step="0.001"
                    min="0"
                    class="w-full px-2 py-1 rounded border border-border bg-background text-right font-mono text-xs outline-none focus:border-primary"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </VentanaOBS>

    <ConfirmationDialog
      :show="!!confirmEliminar"
      :title="confirmEliminar?.titulo ?? ''"
      :message="confirmEliminar?.mensaje ?? ''"
      confirmText="Eliminar"
      confirmButtonClass="bg-error hover:bg-error/90 shadow-error/20"
      @close="confirmEliminar = null"
      @confirm="ejecutarEliminar"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import DatePicker from '@/components/common/DatePicker.vue';
import SearchableSelect from '@/components/common/SearchableSelect.vue';
import SelectInput from '@/components/common/SelectInput.vue';
import { CODIGO_LANGOSTINO } from '../domain/muestra';
import {
  CATEGORIAS_TRONCO,
  categoriasDeProducto,
  esProduccionEnBolsas,
  pesoDeCajasG,
  piezasDeBolsas,
  resumenPorCategoria,
  validarRegistroBolsas,
  validarRegistroLangostino,
  validarRegistroProduccion,
} from '../domain/produccion';
import datosMareaService from '../services/datos-marea.service';
import { fmtFecha, fmtFechaUI, fmtKg } from '../types/correccion.types';
import ListaOBS, { type ColumnaOBS } from './obs/ListaOBS.vue';
import VentanaOBS from './obs/VentanaOBS.vue';

const props = defineProps<{
  lote: any;
  catalogos: any;
  esPropietario: boolean;
  fechaFiltroInicial?: string | null;
}>();

const emit = defineEmits<{ (e: 'actualizado'): void }>();

const contenedor = ref<HTMLElement | null>(null);
const prodSeleccionadaId = ref<string | null>(null);
const guardando = ref(false);
const cargandoControl = ref(false);
const controlData = ref<any | null>(null);

const combinacionesAbiertas = ref(true);
const resumenAbierto = ref(false);

const CLAVE_ANCHO = 'sigma.obs.produccion.lateral';
const ANCHO_MINIMO = 320;
const ANCHO_INICIAL = 480;
const limitar = (px: number) => Math.round(Math.min(Math.max(ANCHO_MINIMO, px), (contenedor.value?.clientWidth ?? 1300) * 0.6));
const anchoLateral = ref(Math.max(ANCHO_MINIMO, Number(localStorage.getItem(CLAVE_ANCHO)) || ANCHO_INICIAL));
watch(anchoLateral, (v) => localStorage.setItem(CLAVE_ANCHO, String(Math.round(v))));

function arrastrarDivisor(e: PointerEvent) {
  const divisor = e.currentTarget as HTMLElement;
  if (!contenedor.value) return;
  const caja = contenedor.value.getBoundingClientRect();
  divisor.setPointerCapture(e.pointerId);
  const mover = (m: PointerEvent) => {
    anchoLateral.value = limitar(caja.right - m.clientX);
  };
  divisor.addEventListener('pointermove', mover);
  divisor.addEventListener('pointerup', () => divisor.removeEventListener('pointermove', mover), { once: true });
}

function teclasDivisor(e: KeyboardEvent) {
  const paso = e.key === 'ArrowLeft' ? 32 : e.key === 'ArrowRight' ? -32 : 0;
  if (!paso) return;
  e.preventDefault();
  anchoLateral.value = limitar(anchoLateral.value + paso);
}

const modalProdAbierto = ref(false);
const prodEditId = ref<string | null>(null);
const modalCombAbierto = ref(false);
const modalDiaLangostinoAbierto = ref(false);
const modalDiaBolsasAbierto = ref(false);
const confirmEliminar = ref<{ tabla: string; id: string; titulo: string; mensaje: string } | null>(null);

const formProd = reactive({
  fecha: '' as string | null,
  mareaProductoId: '' as string | null,
  lanceId: null as string | null,
  categoria: '',
  cajas: null as number | null,
  bolsas: null as number | null,
  piezas: null as number | null,
  operarios: null as number | null,
  pesoKg: 0,
  comentarios: '',
});

const formComb = reactive({
  especieId: null as string | null,
  productoId: null as string | null,
  factor: 1.0,
});

const diaLangostino = reactive({
  fecha: '' as string | null,
  lanceId: null as string | null,
  cajas: {} as Record<string, number | null>,
});

const diaBolsas = reactive({
  fecha: '' as string | null,
  lanceId: null as string | null,
  bolsas: {} as Record<string, number | null>,
  piezas: {} as Record<string, number | null>,
  pesoKg: {} as Record<string, number | null>,
});

const esPalangre = computed(() => props.lote.mareaDatos?.tipoArte === 'palangre');
const mareaProductos = computed(() => props.lote.productos ?? props.lote.mareaProductos ?? []);

const combinaciones = computed(() =>
  mareaProductos.value.map((mp: any) => {
    const esp = (props.catalogos.especies ?? []).find((e: any) => e.id === mp.especieId);
    const prod = (props.catalogos.productos ?? []).find((p: any) => p.id === mp.productoId);
    const codigoInidep = esp?.codigoInidep ?? '';
    const productoCodigo = prod?.codigo ?? '';
    const porCajas = codigoInidep === CODIGO_LANGOSTINO;
    const porBolsas = esProduccionEnBolsas(codigoInidep, productoCodigo);
    const categorias = porBolsas
      ? productoCodigo === 'TRONCO'
        ? CATEGORIAS_TRONCO.map((x) => x.categoria)
        : []
      : categoriasDeProducto(porCajas, productoCodigo);
    const enUso =
      (props.lote.producciones ?? []).some((p: any) => p.mareaProductoId === mp.id) ||
      (props.lote.muestras ?? []).some((m: any) => m.mareaProductoId === mp.id);
    return {
      id: mp.id,
      especieId: mp.especieId,
      especieNombre: esp?.nombreVulgar ?? 'Sin especie',
      productoCodigo,
      factorX100: mp.factorConversionX100 ?? 100,
      porCajas,
      porBolsas,
      categorias: categorias ? [...categorias] : null,
      enUso,
    };
  }),
);

const hayLangostino = computed(() => combinaciones.value.some((c: any) => c.porCajas));
const hayBolsas = computed(() => combinaciones.value.some((c: any) => c.porBolsas));
const mpSeleccionado = computed(() => combinaciones.value.find((c: any) => c.id === formProd.mareaProductoId) ?? null);

const produccionesEnriquecidas = computed(() => {
  const mpMap = new Map<string, any>();
  for (const c of combinaciones.value) mpMap.set(c.id, c);
  const lancesMap = new Map<string, number>();
  for (const l of props.lote.lances ?? []) lancesMap.set(l.id, l.nroLance);

  return [...(props.lote.producciones ?? [])]
    .sort((a: any, b: any) => String(a.fecha).localeCompare(String(b.fecha)))
    .map((p: any) => {
      const mp = mpMap.get(p.mareaProductoId);
      const fX100 = mp?.factorX100 ?? 100;
      const equivG = p.pesoG != null ? Math.round((p.pesoG * fX100) / 100) : null;
      return {
        ...p,
        nroLance: p.lanceId ? (lancesMap.get(p.lanceId) ?? '') : '',
        especieNombre: mp?.especieNombre ?? '—',
        productoCodigo: mp?.productoCodigo ?? '—',
        factorX100: fX100,
        equivG,
      };
    });
});

const sumar = (xs: (number | null | undefined)[]) => xs.reduce<number>((a, x) => a + (x ?? 0), 0);

const columnas = computed<ColumnaOBS<any>[]>(() => [
  { titulo: 'Fecha', valor: (r) => fmtFechaUI(r.fecha) },
  { titulo: 'Lance', valor: (r) => r.nroLance, numerica: true },
  { titulo: 'Especie', valor: (r) => r.especieNombre, clase: 'max-w-44 truncate' },
  { titulo: 'Producto', valor: (r) => r.productoCodigo },
  { titulo: 'Categoría', valor: (r) => r.categoria ?? '' },
  ...(hayLangostino.value ? [{ titulo: 'Cajas', valor: (r: any) => r.cajas ?? '', numerica: true }] : []),
  ...(hayBolsas.value
    ? [
        { titulo: 'Bolsas', valor: (r: any) => r.bolsas ?? '', numerica: true, total: (rs: any[]) => String(sumar(rs.map((x) => x.bolsas))) },
        { titulo: 'Piezas', valor: (r: any) => r.piezas ?? '', numerica: true, total: (rs: any[]) => String(sumar(rs.map((x) => x.piezas))) },
      ]
    : []),
  { titulo: 'Producido kg', valor: (r) => fmtKg(r.pesoG), numerica: true, total: (rs) => fmtKg(sumar(rs.map((x) => x.pesoG))) },
  { titulo: 'Factor', valor: (r) => fmtFactor(r.factorX100), numerica: true },
  { titulo: 'Equiv. kg', valor: (r) => fmtKg(r.equivG), numerica: true, total: (rs) => fmtKg(sumar(rs.map((x) => x.equivG))) },
]);

const resumenMerluzaNegra = computed(() => {
  const ids = new Set(combinaciones.value.filter((c: any) => c.porBolsas).map((c: any) => c.id));
  const regs = produccionesEnriquecidas.value
    .filter((r: any) => ids.has(r.mareaProductoId))
    .map((r: any) => ({
      producto: r.productoCodigo,
      categoria: r.categoria ?? null,
      bolsas: r.bolsas ?? null,
      piezas: r.piezas ?? null,
      pesoG: r.pesoG ?? null,
    }));
  return resumenPorCategoria(regs);
});

const balanceFilas = computed(() => controlData.value?.dias ?? controlData.value?.balance ?? []);

const opcionesMareaProducto = computed(() =>
  combinaciones.value.map((c: any) => ({ value: c.id, label: `${c.especieNombre} · ${c.productoCodigo}` })),
);

const opcionesEspecies = computed(() =>
  (props.catalogos.especies ?? []).map((e: any) => ({
    value: e.id,
    label: e.nombreCientifico ? `${e.nombreVulgar} (${e.nombreCientifico})` : e.nombreVulgar,
  })),
);

const opcionesLances = computed(() =>
  [...(props.lote.lances ?? [])]
    .sort((a: any, b: any) => Number(a.nroLance) - Number(b.nroLance))
    .map((l: any) => ({ value: l.id, label: `Lance #${l.nroLance} (${fmtFechaUI(l.fecha)})` })),
);

const opcionesCategoriaFija = computed(() => {
  const mp = mpSeleccionado.value;
  if (!mp?.categorias) return [];
  return mp.categorias.map((c: string) => {
    const desc = mp.porBolsas ? CATEGORIAS_TRONCO.find((x) => x.categoria === c)?.descripcion : undefined;
    return { value: c, label: desc ? `${c} · ${desc}` : c };
  });
});

const hallazgosProd = computed(() => {
  const mp = mpSeleccionado.value;
  if (!mp) return [];
  const pesoG = mp.porCajas && formProd.cajas && formProd.cajas > 0
    ? pesoDeCajasG(formProd.cajas)
    : Math.round((formProd.pesoKg || 0) * 1000);
  const reg = {
    fecha: fmtFecha(formProd.fecha) || '',
    mareaProductoId: mp.id,
    categoria: formProd.categoria || null,
    cajas: mp.porCajas ? formProd.cajas : null,
    bolsas: mp.porBolsas ? formProd.bolsas : null,
    piezas: mp.porBolsas ? formProd.piezas : null,
    pesoG,
  };
  return [
    ...validarRegistroProduccion(reg),
    ...(mp.porCajas ? validarRegistroLangostino(reg, mp.productoCodigo) : []),
    ...(mp.porBolsas ? validarRegistroBolsas(reg, mp.productoCodigo) : []),
  ];
});

const renglonesLangostino = computed(() =>
  combinaciones.value
    .filter((c: any) => c.porCajas)
    .sort((a: any, b: any) => Number(b.productoCodigo === 'ENTERO') - Number(a.productoCodigo === 'ENTERO'))
    .flatMap((c: any) =>
      (c.categorias ?? []).map((categoria: string) => ({
        clave: `${c.id}|${categoria}`,
        mareaProductoId: c.id,
        productoCodigo: c.productoCodigo,
        categoria,
      })),
    ),
);

const totalDiaCajas = computed(() =>
  renglonesLangostino.value.reduce((acc: number, r: any) => acc + (Number(diaLangostino.cajas[r.clave]) || 0), 0),
);

const renglonesBolsas = computed(() =>
  combinaciones.value
    .filter((c: any) => c.porBolsas)
    .sort((a: any, b: any) => Number(b.productoCodigo === 'TRONCO') - Number(a.productoCodigo === 'TRONCO'))
    .flatMap((c: any) =>
      (c.categorias?.length ? c.categorias : [null]).map((categoria: string | null) => ({
        clave: `${c.id}|${categoria ?? ''}`,
        mareaProductoId: c.id,
        productoCodigo: c.productoCodigo,
        categoria,
        rotulo: categoria === null ? c.productoCodigo : `Cat. ${categoria}`,
        descripcion: CATEGORIAS_TRONCO.find((x) => x.categoria === categoria)?.descripcion ?? '',
      })),
    ),
);

function fmtFactor(x100: number | null | undefined): string {
  return x100 != null ? (x100 / 100).toFixed(2).replace('.', ',') : '1,00';
}

function alCambiarCombinacion() {
  formProd.categoria = '';
  formProd.cajas = null;
  formProd.bolsas = null;
  formProd.piezas = null;
}

function recalcularPesoCajas() {
  if (formProd.cajas != null && formProd.cajas > 0) {
    formProd.pesoKg = pesoDeCajasG(formProd.cajas) / 1000;
  }
}

function alCambiarCategoriaBolsas(cat: string) {
  formProd.categoria = cat;
  proponerPiezas();
}

function proponerPiezas() {
  if (formProd.bolsas != null && formProd.bolsas >= 0) {
    const p = piezasDeBolsas(formProd.categoria, formProd.bolsas);
    if (p !== null) formProd.piezas = p;
  }
}

function proponerPiezasDia(r: any) {
  const b = diaBolsas.bolsas[r.clave];
  if (b != null && b >= 0) {
    const p = piezasDeBolsas(r.categoria, b);
    if (p !== null) diaBolsas.piezas[r.clave] = p;
  }
}

async function cargarControl() {
  cargandoControl.value = true;
  try {
    controlData.value = await datosMareaService.obtenerControlProduccion(props.lote.id);
  } catch {
    // Silencioso en carga inicial
  } finally {
    cargandoControl.value = false;
  }
}

onMounted(() => void cargarControl());
watch(() => [props.lote.producciones?.length, props.lote.remanentes?.length], () => void cargarControl());

async function guardarRemanenteInline(b: any, e: Event) {
  const val = Number((e.target as HTMLInputElement).value);
  const g = Number.isFinite(val) && val >= 0 ? Math.round(val * 1000) : 0;
  try {
    const existente = (props.lote.remanentes ?? []).find(
      (r: any) => String(r.fecha).slice(0, 10) === String(b.fecha).slice(0, 10) && r.especieId === b.especieId,
    );
    if (existente) {
      await datosMareaService.actualizarRegistro(props.lote.id, 'imp_remanentes_produccion', existente.id, {
        cantidadEstimadaG: g,
      });
    } else {
      await datosMareaService.crearRegistro(props.lote.id, 'imp_remanentes_produccion', {
        fecha: String(b.fecha).slice(0, 10),
        especieId: b.especieId,
        cantidadEstimadaG: g,
      });
    }
    toast.success('Remanente actualizado.');
    emit('actualizado');
  } catch (err: any) {
    toast.error(err.message || 'No se pudo guardar el remanente.');
  }
}

function abrirNuevaProd() {
  prodEditId.value = null;
  const ultima = produccionesEnriquecidas.value.at(-1);
  formProd.fecha = fmtFecha(ultima?.fecha ?? '') || null;
  formProd.mareaProductoId = ultima?.mareaProductoId ?? mareaProductos.value[0]?.id ?? null;
  formProd.lanceId = null;
  formProd.categoria = '';
  formProd.cajas = null;
  formProd.bolsas = null;
  formProd.piezas = null;
  formProd.operarios = null;
  formProd.pesoKg = 0;
  formProd.comentarios = '';
  modalProdAbierto.value = true;
}

function abrirEditarProd(p: any) {
  prodEditId.value = p.id;
  formProd.fecha = fmtFecha(p.fecha) || null;
  formProd.mareaProductoId = p.mareaProductoId;
  formProd.lanceId = p.lanceId ?? null;
  formProd.categoria = p.categoria ?? '';
  formProd.cajas = p.cajas ?? null;
  formProd.bolsas = p.bolsas ?? null;
  formProd.piezas = p.piezas ?? null;
  formProd.operarios = p.operarios ?? null;
  formProd.pesoKg = (p.pesoG ?? 0) / 1000;
  formProd.comentarios = p.comentarios ?? '';
  modalProdAbierto.value = true;
}

async function intentarGuardarProd() {
  const errores = hallazgosProd.value.filter((h) => h.nivel === 'error');
  if (errores.length > 0) {
    toast.error(errores[0].mensaje);
    return;
  }
  const mp = mpSeleccionado.value;
  if (!mp) {
    toast.error('Seleccione especie y producto.');
    return;
  }
  guardando.value = true;
  const cajas = mp.porCajas ? formProd.cajas : null;
  const bolsas = mp.porBolsas ? formProd.bolsas : null;
  const piezas = mp.porBolsas ? formProd.piezas : null;
  const pesoG = mp.porCajas && cajas && cajas > 0 ? pesoDeCajasG(cajas) : Math.round((formProd.pesoKg || 0) * 1000);
  const payload = {
    fecha: fmtFecha(formProd.fecha),
    mareaProductoId: formProd.mareaProductoId,
    lanceId: formProd.lanceId,
    categoria: formProd.categoria || null,
    cajas,
    bolsas,
    piezas,
    operarios: formProd.operarios,
    pesoG,
    comentarios: formProd.comentarios || null,
  };
  try {
    if (prodEditId.value) {
      await datosMareaService.actualizarRegistro(props.lote.id, 'imp_producciones', prodEditId.value, payload);
      toast.success('Producción actualizada.');
    } else {
      await datosMareaService.crearRegistro(props.lote.id, 'imp_producciones', {
        ...payload,
        numeroOrden: (props.lote.producciones?.length ?? 0) + 1,
      });
      toast.success('Producción agregada.');
    }
    modalProdAbierto.value = false;
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar.');
  } finally {
    guardando.value = false;
  }
}

function abrirNuevaComb() {
  formComb.especieId = props.catalogos.especies?.[0]?.id ?? null;
  formComb.productoId = props.catalogos.productos?.[0]?.id ?? null;
  formComb.factor = 1.0;
  modalCombAbierto.value = true;
}

async function guardarComb() {
  if (!formComb.especieId || !formComb.productoId) {
    toast.error('Seleccione especie y producto.');
    return;
  }
  guardando.value = true;
  try {
    await datosMareaService.crearRegistro(props.lote.id, 'imp_mareas_productos', {
      especieId: formComb.especieId,
      productoId: formComb.productoId,
      factorConversionX100: Math.round((formComb.factor || 1) * 100),
    });
    modalCombAbierto.value = false;
    toast.success('Combinación agregada.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo agregar.');
  } finally {
    guardando.value = false;
  }
}

function abrirDiaLangostino() {
  diaLangostino.fecha = fmtFecha(produccionesEnriquecidas.value.at(-1)?.fecha ?? '') || null;
  diaLangostino.lanceId = null;
  diaLangostino.cajas = {};
  modalDiaLangostinoAbierto.value = true;
}

async function guardarDiaLangostino() {
  const fecha = fmtFecha(diaLangostino.fecha);
  if (!fecha) {
    toast.error('Ingrese la fecha.');
    return;
  }
  const items = renglonesLangostino.value
    .map((r: any) => ({
      mareaProductoId: r.mareaProductoId,
      categoria: r.categoria,
      cajas: Number(diaLangostino.cajas[r.clave]) || 0,
    }))
    .filter((x: any) => x.cajas > 0);
  if (!items.length) {
    toast.error('Cargue al menos una cantidad de cajas.');
    return;
  }
  guardando.value = true;
  try {
    await datosMareaService.guardarProduccionDia(props.lote.id, {
      fecha,
      lanceId: diaLangostino.lanceId,
      items: items.map((x: any) => ({
        mareaProductoId: x.mareaProductoId,
        categoria: x.categoria,
        cajas: x.cajas,
        pesoG: pesoDeCajasG(x.cajas),
      })),
    });
    modalDiaLangostinoAbierto.value = false;
    toast.success('Producción del día guardada.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar.');
  } finally {
    guardando.value = false;
  }
}

function abrirDiaBolsas() {
  diaBolsas.fecha = fmtFecha(produccionesEnriquecidas.value.at(-1)?.fecha ?? '') || null;
  diaBolsas.lanceId = null;
  diaBolsas.bolsas = {};
  diaBolsas.piezas = {};
  diaBolsas.pesoKg = {};
  modalDiaBolsasAbierto.value = true;
}

async function guardarDiaBolsas() {
  const fecha = fmtFecha(diaBolsas.fecha);
  if (!fecha) {
    toast.error('Ingrese la fecha.');
    return;
  }
  const items = renglonesBolsas.value
    .map((r: any) => ({
      mareaProductoId: r.mareaProductoId,
      categoria: r.categoria,
      bolsas: diaBolsas.bolsas[r.clave] ?? null,
      piezas: diaBolsas.piezas[r.clave] ?? null,
      pesoG: Math.round((Number(diaBolsas.pesoKg[r.clave]) || 0) * 1000),
    }))
    .filter((x: any) => (x.bolsas ?? 0) > 0 || (x.piezas ?? 0) > 0 || x.pesoG > 0);
  if (!items.length) {
    toast.error('Cargue al menos un renglón.');
    return;
  }
  guardando.value = true;
  try {
    await datosMareaService.guardarProduccionDia(props.lote.id, {
      fecha,
      lanceId: diaBolsas.lanceId,
      items,
    });
    modalDiaBolsasAbierto.value = false;
    toast.success('Producción del día guardada.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo guardar.');
  } finally {
    guardando.value = false;
  }
}

function pedirEliminarProd(p: any) {
  confirmEliminar.value = {
    tabla: 'imp_producciones',
    id: p.id,
    titulo: 'Eliminar Producción',
    mensaje: `¿Confirma que desea eliminar el registro del ${fmtFechaUI(p.fecha)} (${p.especieNombre})?`,
  };
}

function pedirEliminarComb(c: any) {
  confirmEliminar.value = {
    tabla: 'imp_mareas_productos',
    id: c.id,
    titulo: 'Quitar Combinación',
    mensaje: `¿Confirma que desea quitar «${c.especieNombre} · ${c.productoCodigo}»?`,
  };
}

async function ejecutarEliminar() {
  const item = confirmEliminar.value;
  confirmEliminar.value = null;
  if (!item) return;
  try {
    await datosMareaService.eliminarRegistro(props.lote.id, item.tabla, item.id);
    toast.success('Registro eliminado.');
    emit('actualizado');
  } catch (e: any) {
    toast.error(e.message || 'No se pudo eliminar.');
  }
}
</script>
