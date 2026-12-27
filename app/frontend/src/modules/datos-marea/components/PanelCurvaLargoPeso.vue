<template>
  <div v-if="visible" class="flex flex-col gap-3 rounded-xl border border-border bg-surface-muted p-3.5 sm:flex-row sm:items-center sm:justify-between">
    <div class="space-y-1 text-xs">
      <p class="font-bold text-text">Curva largo-peso del calamar (BR-SUB-012)</p>
      <p v-for="f in filas" :key="f.sexo" class="text-text-muted">
        <span class="font-bold text-text">{{ f.sexo }}:</span> {{ f.texto }}
      </p>
      <p v-if="!filas.length" class="text-text-muted">Se compara con la curva del catálogo. Puede ajustar una con los ejemplares de esta marea.</p>
    </div>
    <Button v-if="esPropietario" size="sm" variant="outline" :disabled="ajustando" :onClick="ajustar">
      {{ ajustando ? 'Ajustando…' : filas.length ? 'Volver a ajustar' : 'Ajustar a la marea' }}
    </Button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { toast } from 'vue-sonner';
import Button from '@/components/ui/Button.vue';
import { CODIGO_ILLEX, curvasDe } from '../obs-ui/largoPeso';
import datosMareaService from '../services/datos-marea.service';

const props = defineProps<{ lote: any; catalogos: any; esPropietario: boolean }>();
const emit = defineEmits<{ (e: 'actualizado'): void }>();

const ajustando = ref(false);

const visible = computed(() => {
  const illex = props.catalogos.especies?.find((e: any) => String(e.codigoInidep).trim() === CODIGO_ILLEX)?.id;
  return !!illex && (props.lote.muestras ?? []).some((m: any) => m.especieId === illex);
});

const numero = (v: string | number) => Number(v).toLocaleString('es-AR', { maximumSignificantDigits: 4 });

const filas = computed(() =>
  curvasDe(props.lote).map((c) => ({
    sexo: c.sexo === 1 ? 'Machos' : 'Hembras',
    texto: c.paramA
      ? `curva de la marea, a = ${numero(c.paramA)}, b = ${numero(c.paramB!)}, ${numero(c.usados)} ejemplares (${numero(c.apartados)} apartados)` +
        (c.diferenciaPct === null ? '' : `; ${c.diferenciaPct > 0 ? '+' : ''}${c.diferenciaPct} % respecto del catálogo`)
      : `curva del catálogo (${numero(c.usados)} ejemplares; para una propia se necesitan 100 y un resultado coherente)`,
  })),
);

const ajustar = async () => {
  ajustando.value = true;
  try {
    const { operacionId } = await datosMareaService.ajustarCurvasLargoPeso(props.lote.id);
    toast.success(operacionId ? 'Curva ajustada.' : 'La curva ya estaba ajustada a estos datos.');
    emit('actualizado');
  } catch (error: any) {
    toast.error(error?.message || 'No fue posible ajustar la curva.');
  } finally {
    ajustando.value = false;
  }
};
</script>
