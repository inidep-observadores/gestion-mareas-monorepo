<template>
  <BaseModal :show="show" title="Informe final de marea" max-width="2xl" @close="emit('cerrar')">
    <div v-if="cargando" class="py-8 flex justify-center">
      <div class="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
    </div>

    <p v-else-if="problema" class="text-sm text-error">{{ problema }}</p>

    <form v-else class="space-y-4" @submit.prevent="generar">
      <div v-if="avisos.length" class="rounded-lg border border-warning/40 bg-warning/10 p-3">
        <p class="text-sm font-semibold text-text">El informe saldrá con estos faltantes:</p>
        <ul class="mt-1 max-h-40 overflow-y-auto list-disc pl-5 text-sm text-text-muted">
          <li v-for="(aviso, i) in avisos" :key="i">{{ aviso }}</li>
        </ul>
      </div>

      <div>
        <label for="informe-autor" class="block text-xs font-bold text-text-muted mb-1">Preparado por</label>
        <select id="informe-autor" v-model="pedido.preparadoPorId" :class="CAMPO">
          <option v-for="a in autores" :key="a.id" :value="a.id">{{ a.fullName }}</option>
        </select>
      </div>

      <div v-for="p in PREGUNTAS" :key="p.campo">
        <label :for="`informe-${p.campo}`" class="block text-xs font-bold text-text-muted mb-1">{{ p.titulo }}</label>
        <textarea :id="`informe-${p.campo}`" v-model="pedido[p.campo]" rows="2" maxlength="2000" :class="CAMPO"></textarea>
      </div>
      <p class="text-xs text-text-muted">
        Las respuestas se guardan con la marea. Lo que deje en blanco figurará como «{Especificar}» para completarlo en Word.
      </p>

      <div class="flex justify-end gap-3">
        <Button size="sm" variant="outline" type="button" :onClick="() => emit('cerrar')">Cancelar</Button>
        <Button size="sm" variant="primary" type="submit" :disabled="generando">
          {{ generando ? 'Generando…' : 'Generar informe' }}
        </Button>
      </div>
    </form>
  </BaseModal>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import BaseModal from '@/components/common/BaseModal.vue';
import Button from '@/components/ui/Button.vue';
import datosMareaService, { type PedidoInforme, type PreparacionInforme } from '../services/datos-marea.service';

const props = defineProps<{ show: boolean; mareaId: string }>();
const emit = defineEmits<{ (e: 'cerrar'): void }>();

const CAMPO = 'w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-text outline-none focus:border-primary';
const PREGUNTAS = [
  { campo: 'registroAvesMamiferos', titulo: 'Registro de captura incidental de aves y mamíferos marinos' },
  { campo: 'aleteo', titulo: 'Aleteo de tiburones' },
  { campo: 'habitabilidad', titulo: 'Habitabilidad del buque' },
] as const;

const cargando = ref(false);
const generando = ref(false);
const problema = ref('');
const autores = ref<PreparacionInforme['autores']>([]);
const avisos = ref<string[]>([]);
const pedido = reactive<PedidoInforme>({ preparadoPorId: '', registroAvesMamiferos: '', aleteo: '', habitabilidad: '' });

watch(
  () => props.show,
  async (abierto) => {
    if (!abierto) return;
    cargando.value = true;
    problema.value = '';
    try {
      const datos = await datosMareaService.prepararInformeFinal(props.mareaId);
      autores.value = datos.autores;
      avisos.value = datos.avisos;
      Object.assign(pedido, datos.respuestas, { preparadoPorId: datos.autores[0]?.id ?? '' });
    } catch (error: any) {
      problema.value = error?.message || 'No se pudo preparar el informe.';
    } finally {
      cargando.value = false;
    }
  },
);

async function generar() {
  generando.value = true;
  try {
    const fallas = await datosMareaService.generarInformeFinal(props.mareaId, { ...pedido });
    if (fallas.length) toast.warning(`El informe se descargó con faltantes. ${fallas.join(' ')}`);
    else toast.success('Informe descargado.');
    emit('cerrar');
  } catch (error: any) {
    toast.error(error?.message || 'No se pudo generar el informe.');
  } finally {
    generando.value = false;
  }
}
</script>
