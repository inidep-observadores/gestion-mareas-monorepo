<script setup lang="ts">
// Mes con sus días para elegir una fecha. No toma el foco: lo maneja el campo de fecha, que le
// pasa el día marcado (por las flechas) y recibe el elegido.
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { computed } from 'vue'
import { DIAS_SEMANA, MESES, semanasDelMes, sumarMeses } from './calendario'

const props = defineProps<{
  /** La fecha del campo (ISO), o vacío. */
  elegida: string
  hoy: string
}>()
/** El día marcado con el teclado; define el mes que se muestra. */
const marcada = defineModel<string>('marcada', { required: true })
const emit = defineEmits<{ elegir: [iso: string] }>()

const semanas = computed(() => semanasDelMes(marcada.value))
const titulo = computed(() => `${MESES[Number(marcada.value.slice(5, 7)) - 1]} ${marcada.value.slice(0, 4)}`)
const cambiarMes = (meses: number) => (marcada.value = sumarMeses(marcada.value, meses))
</script>

<template>
  <div class="calendario">
    <div class="calendario-cabecera">
      <button type="button" tabindex="-1" class="calendario-mes" aria-label="Mes anterior (Re Pág)" @click="cambiarMes(-1)">
        <ChevronLeft class="size-4" aria-hidden="true" />
      </button>
      <span class="calendario-titulo" aria-live="polite">{{ titulo }}</span>
      <button type="button" tabindex="-1" class="calendario-mes" aria-label="Mes siguiente (Av Pág)" @click="cambiarMes(1)">
        <ChevronRight class="size-4" aria-hidden="true" />
      </button>
    </div>
    <div role="grid" :aria-label="titulo" class="calendario-grilla">
      <div role="row" class="contents">
        <span v-for="d in DIAS_SEMANA" :key="d" role="columnheader" class="calendario-semana">{{ d }}</span>
      </div>
      <div v-for="(semana, s) in semanas" :key="s" role="row" class="contents">
        <button
          v-for="d in semana"
          :key="d.iso"
          type="button"
          tabindex="-1"
          role="gridcell"
          class="calendario-dia"
          :class="{ 'calendario-dia-fuera': d.fuera, 'calendario-hoy': d.iso === hoy, 'calendario-marcado': d.iso === marcada }"
          :aria-selected="d.iso === elegida"
          :data-dia="d.iso"
          @click="emit('elegir', d.iso)"
        >
          {{ d.numero }}
        </button>
      </div>
    </div>
    <div class="calendario-pie">
      <button type="button" tabindex="-1" class="btn-ghost btn-dense" @click="emit('elegir', hoy)">Hoy</button>
      <span class="text-caption">←→↑↓ día · Re/Av Pág mes</span>
    </div>
  </div>
</template>
