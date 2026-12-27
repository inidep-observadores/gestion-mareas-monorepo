<template>
  <figure v-if="barras" class="min-w-0 bg-surface p-4 rounded-2xl border border-border shadow-theme-xs">
    <div class="border-b border-border flex items-end gap-px" :style="{ height: `${alto ?? 120}px` }">
      <div
        v-for="b in barras.lista"
        :key="b.talla"
        class="flex h-full min-w-0 flex-1 flex-col-reverse"
        :title="ayuda(b)"
      >
        <template v-if="porSexo">
          <div class="bg-primary w-full" :style="{ height: altura(b.machos) }" />
          <div class="bg-error w-full" :style="{ height: altura(b.hembras) }" />
        </template>
        <div class="bg-text-muted/50 w-full" :style="{ height: altura(b.indeterminados) }" />
      </div>
    </div>
    <figcaption class="text-text-muted mt-1.5 flex justify-between font-mono text-[11px]">
      <span>{{ talla(barras.desde) }}</span>
      <span>máx. {{ barras.mayor }}</span>
      <span>{{ talla(barras.hasta) }}</span>
    </figcaption>
    <p v-if="porSexo" class="text-text-muted mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold">
      <span class="flex items-center gap-1.5"><span class="bg-primary size-2.5 rounded-sm inline-block" />Machos</span>
      <span class="flex items-center gap-1.5"><span class="bg-error size-2.5 rounded-sm inline-block" />Hembras</span>
      <span class="flex items-center gap-1.5"><span class="bg-text-muted/50 size-2.5 rounded-sm inline-block" />Indeterminados</span>
    </p>
  </figure>
  <p v-else class="text-text-muted text-xs italic">Sin frecuencias cargadas para graficar.</p>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ejemplaresDe, type Frecuencia } from '../domain/muestra';

const props = defineProps<{
  frecuencias: Frecuencia[];
  intervaloX10: number;
  unidad: string;
  porSexo: boolean;
  alto?: number;
}>();

const MAXIMO = 300;

const barras = computed(() => {
  const datos = props.frecuencias.filter((f) => ejemplaresDe(f) > 0);
  if (!datos.length) return null;
  const desde = Math.min(...datos.map((d) => d.tallaX10));
  const hasta = Math.max(...datos.map((d) => d.tallaX10));
  const porTalla = new Map(datos.map((d) => [d.tallaX10, d]));
  const paso = props.intervaloX10 > 0 ? props.intervaloX10 : 10;
  const completas =
    (hasta - desde) / paso + 1 <= MAXIMO && datos.every((d) => (d.tallaX10 - desde) % paso === 0);
  const tallas = completas
    ? Array.from({ length: (hasta - desde) / paso + 1 }, (_, i) => desde + i * paso)
    : datos.map((d) => d.tallaX10).sort((a, b) => a - b);

  return {
    desde,
    hasta,
    mayor: Math.max(...datos.map(ejemplaresDe)),
    lista: tallas.map((t) => {
      const f = porTalla.get(t);
      return {
        talla: t,
        machos: f?.machos ?? 0,
        hembras: f?.hembras ?? 0,
        indeterminados: f?.indeterminados ?? 0,
      };
    }),
  };
});

const talla = (x10: number) => `${(x10 / 10).toFixed(1)} ${props.unidad}`;
const ayuda = (b: { talla: number; machos: number; hembras: number; indeterminados: number }) => {
  const total = b.machos + b.hembras + b.indeterminados;
  return props.porSexo
    ? `${talla(b.talla)}: ${total} (${b.machos} M · ${b.hembras} H${b.indeterminados ? ` · ${b.indeterminados} I` : ''})`
    : `${talla(b.talla)}: ${total} ejemplares`;
};
const altura = (n: number) => `${(n / (barras.value?.mayor || 1)) * 100}%`;
</script>
