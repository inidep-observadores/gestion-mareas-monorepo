<template>
  <section class="bg-surface rounded-2xl border border-border shadow-theme-xs overflow-hidden">
    <div class="px-5 py-3.5 border-b border-border bg-surface-muted flex flex-wrap items-center justify-between gap-2">
      <div>
        <h4 class="text-xs font-black uppercase tracking-widest text-text">
          Frecuencias de Talla ({{ filas.length }})
        </h4>
        <p class="text-[11px] text-text-muted mt-0.5">
          Presione <kbd class="px-1.5 py-0.5 rounded bg-surface border border-border font-mono text-[10px]">Enter</kbd> para avanzar; al final de la fila propone la talla siguiente según el intervalo.
        </p>
      </div>
      <div class="flex items-center gap-2" v-if="esPropietario && !bloqueado">
        <Button size="xs" variant="soft" :onClick="entrar">
          + Agregar Talla
        </Button>
      </div>
    </div>

    <div ref="contenedor" class="max-h-80 overflow-auto">
      <table class="min-w-full divide-y divide-border text-xs">
        <thead class="bg-surface-muted/90 text-text-muted uppercase sticky top-0 z-10 text-[11px]">
          <tr>
            <th class="px-3 py-2.5 text-left w-28 font-bold">Talla ({{ unidad }})</th>
            <th
              v-for="c in columnas"
              :key="c.clave"
              :title="c.ayuda"
              :class="[
                'px-3 py-2.5 text-right font-bold',
                esColMacho(c.clave) ? 'bg-primary/5 text-primary' : esColHembra(c.clave) ? 'bg-error/5 text-error' : '',
              ]"
            >
              {{ c.titulo }}
            </th>
            <th class="px-3 py-2.5 text-right w-20 font-bold">Total</th>
            <th class="px-2 py-2.5 w-12" v-if="esPropietario && !bloqueado" />
          </tr>
        </thead>
        <tbody class="divide-y divide-border bg-surface">
          <tr v-for="(f, i) in filas" :key="i" class="hover:bg-surface-muted/40 transition-colors">
            <td class="px-2 py-1.5">
              <input
                v-model="f.talla"
                :disabled="!esPropietario || bloqueado"
                :data-celda="`${i}-talla`"
                type="text"
                inputmode="decimal"
                class="w-full px-2.5 py-1.5 rounded-lg border bg-background text-right font-mono text-sm text-text outline-none focus:border-primary"
                :class="repetida(f) ? 'border-error bg-error/5' : 'border-border'"
                @focus="alEnfocar($event)"
                @input="emit('editado')"
                @keydown="teclas($event, i, 'talla')"
              />
            </td>
            <td
              v-for="c in columnas"
              :key="c.clave"
              :class="[
                'px-2 py-1.5',
                esColMacho(c.clave) ? 'bg-primary/5' : esColHembra(c.clave) ? 'bg-error/5' : '',
              ]"
            >
              <input
                v-model="f[c.clave]"
                :disabled="!esPropietario || bloqueado"
                :data-celda="`${i}-${c.clave}`"
                type="text"
                inputmode="numeric"
                class="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-right font-mono text-sm text-text outline-none focus:border-primary"
                @focus="alEnfocar($event)"
                @input="emit('editado')"
                @keydown="teclas($event, i, c.clave)"
              />
            </td>
            <td class="px-3 py-1.5 text-right font-mono font-black text-text">
              {{ totalDe(f) || '' }}
            </td>
            <td class="px-2 py-1.5 text-right" v-if="esPropietario && !bloqueado">
              <button
                type="button"
                tabindex="-1"
                @click="quitar(i)"
                class="px-2 py-1 rounded text-error hover:bg-error/10 font-bold"
                title="Quitar fila"
              >
                ✕
              </button>
            </td>
          </tr>
          <tr v-if="filas.length === 0">
            <td :colspan="columnas.length + 3" class="px-4 py-6 text-center text-text-muted">
              Sin tallas cargadas. Haga clic en «+ Agregar Talla» para comenzar.
            </td>
          </tr>
        </tbody>
        <tfoot class="bg-surface-muted/90 sticky bottom-0 border-t border-border text-xs">
          <tr>
            <td class="px-3 py-2 font-black uppercase text-text-muted">Totales</td>
            <td
              v-for="c in columnas"
              :key="c.clave"
              class="px-3 py-2 text-right font-mono font-bold text-text"
            >
              {{ totales[c.clave] }}
            </td>
            <td class="px-3 py-2 text-right font-mono font-black text-primary">{{ totalGeneral }}</td>
            <td v-if="esPropietario && !bloqueado" />
          </tr>
        </tfoot>
      </table>
    </div>
    <p v-if="repetidas.size" class="px-4 py-2 text-xs font-bold text-error border-t border-border bg-error/5">
      Talla repetida: {{ [...repetidas].map((t) => (t / 10).toFixed(1)).join(', ') }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue';
import Button from '@/components/ui/Button.vue';

export type ConteoClave =
  | 'machos'
  | 'hembras'
  | 'indeterminados'
  | 'langostinoMachosMaduros'
  | 'langostinoHembrasMaduras'
  | 'langostinoHembrasImpregnadas';

export type FilaTallaUI = { talla: string } & Record<ConteoClave, string>;

const props = defineProps<{
  columnas: Array<{ clave: ConteoClave; titulo: string; ayuda?: string }>;
  intervaloX10: number;
  unidad: string;
  esPropietario: boolean;
  bloqueado?: boolean;
}>();

const filas = defineModel<FilaTallaUI[]>({ required: true });
const emit = defineEmits<{ editado: [] }>();
const contenedor = useTemplateRef<HTMLElement>('contenedor');

const claves = computed(() => ['talla', ...props.columnas.map((c) => c.clave)]);
const esColMacho = (c: ConteoClave) => /^(machos|langostinoMachos)/.test(c);
const esColHembra = (c: ConteoClave) => /^(hembras|langostinoHembras)/.test(c);

const parseEntero = (t: string) => {
  const n = Number(t);
  return t.trim() !== '' && Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
};

const parseTallaX10 = (t: string): number | null => {
  const norm = t.replace(',', '.').trim();
  if (!norm) return null;
  const n = Number(norm);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10) : null;
};

const totalDe = (f: FilaTallaUI) =>
  parseEntero(f.machos) + parseEntero(f.hembras) + parseEntero(f.indeterminados);

const totales = computed(() =>
  Object.fromEntries(
    props.columnas.map((c) => [c.clave, filas.value.reduce((s, f) => s + parseEntero(f[c.clave]), 0)]),
  ),
);

const totalGeneral = computed(() => filas.value.reduce((s, f) => s + totalDe(f), 0));

const repetidas = computed(() => {
  const vistas = new Set<number>();
  const reps = new Set<number>();
  for (const f of filas.value) {
    const t = parseTallaX10(f.talla);
    if (t !== null) {
      if (vistas.has(t)) reps.add(t);
      else vistas.add(t);
    }
  }
  return reps;
});

const repetida = (f: FilaTallaUI) => {
  const t = parseTallaX10(f.talla);
  return t !== null && repetidas.value.has(t);
};

function alEnfocar(e: FocusEvent) {
  (e.target as HTMLInputElement).select();
}

async function enfocar(fila: number, columna: string) {
  await nextTick();
  const el = contenedor.value?.querySelector<HTMLInputElement>(`[data-celda="${fila}-${columna}"]`);
  el?.focus();
  el?.select();
  el?.scrollIntoView({ block: 'nearest' });
}

function siguienteTalla(): string {
  for (let i = filas.value.length - 1; i >= 0; i--) {
    const t = parseTallaX10(filas.value[i].talla);
    if (t !== null && props.intervaloX10 > 0) {
      return ((t + props.intervaloX10) / 10).toFixed(1).replace(/\.0$/, '');
    }
  }
  return '';
}

function agregar() {
  filas.value.push({
    talla: siguienteTalla(),
    machos: '',
    hembras: '',
    indeterminados: '',
    langostinoMachosMaduros: '',
    langostinoHembrasMaduras: '',
    langostinoHembrasImpregnadas: '',
  });
  emit('editado');
}

async function entrar() {
  agregar();
  const ultima = filas.value.length - 1;
  await enfocar(ultima, filas.value[ultima].talla ? (claves.value[1] ?? 'talla') : 'talla');
}

async function teclas(e: KeyboardEvent, i: number, columna: string) {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const j = claves.value.indexOf(columna);
  if (e.key === 'Enter') {
    e.preventDefault();
    if (j < claves.value.length - 1) return enfocar(i, claves.value[j + 1]);
    if (i === filas.value.length - 1) agregar();
    return enfocar(i + 1, filas.value[i + 1]?.talla ? (claves.value[1] ?? 'talla') : 'talla');
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (i === filas.value.length - 1) agregar();
    return enfocar(i + 1, columna);
  }
  if (e.key === 'ArrowUp' && i > 0) {
    e.preventDefault();
    return enfocar(i - 1, columna);
  }
  if (e.key === 'Insert') {
    e.preventDefault();
    await entrar();
  }
}

function quitar(i: number) {
  filas.value.splice(i, 1);
  emit('editado');
}
</script>
