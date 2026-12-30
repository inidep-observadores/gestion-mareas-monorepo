<template>
  <div
    :class="[
      'mb-6 px-1 transition-all duration-300',
      !isExpanded && !isHovered ? 'lg:opacity-0 lg:h-0 overflow-hidden' : 'opacity-100',
    ]"
  >
    <div class="flex flex-col gap-1.5 p-3 rounded-xl bg-surface-muted/50 border border-border">
      <label
        for="operating-year-select"
        class="text-[10px] font-bold uppercase tracking-wider text-text-muted"
      >
        Año Operativo
      </label>
      <div class="relative flex items-center group">
        <div
          class="absolute left-0 pl-3 flex items-center pointer-events-none text-text-muted group-hover:text-primary transition-colors"
        >
          <CalenderIcon class="w-4 h-4" />
        </div>
        <select
          id="operating-year-select"
          :value="configStore.selectedYear"
          @change="handleYearChange"
          class="w-full pl-10 pr-10 py-2.5 bg-background border border-border rounded-lg text-sm font-semibold text-text outline-none focus:border-primary transition-all appearance-none cursor-pointer"
        >
          <option
            v-for="option in availableYearsOptions"
            :key="option.value"
            :value="option.value"
            class="bg-surface text-text"
          >
            {{ option.label }}
          </option>
        </select>
        <span
          class="absolute right-0 pr-3 flex items-center pointer-events-none text-text-muted group-hover:text-primary transition-colors"
        >
          <svg class="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
            <path
              fill-rule="evenodd"
              d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
              clip-rule="evenodd"
            />
          </svg>
        </span>
      </div>
    </div>

    <ConfirmationDialog
      :show="showNextYearConfirm"
      title="Confirmar Cambio de Año Operativo"
      :message="`Está por seleccionar el año ${pendingYear} como Año Operativo, el cual corresponde al próximo año calendario. Esta opción debe utilizarse únicamente si necesita registrar designaciones anticipadas. ¿Desea continuar?`"
      confirm-text="Sí, cambiar año"
      cancel-text="Cancelar"
      @confirm="confirmNextYear"
      @close="cancelNextYear"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalenderIcon } from '@/icons'
import { useSidebar } from '@/composables/useSidebar'
import { useConfigStore } from '@/modules/shared/stores/config.store'
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue'

const MIN_YEAR = 2024

const configStore = useConfigStore()
const { isExpanded, isHovered } = useSidebar()

const showNextYearConfirm = ref(false)
const pendingYear = ref<number | null>(null)

// Incluir el año siguiente al actual para permitir designaciones anticipadas de fin de año
const availableYearsOptions = computed(() => {
  const maxYear = new Date().getFullYear() + 1
  const years = []
  for (let y = maxYear; y >= MIN_YEAR; y--) {
    years.push({ label: y.toString(), value: y })
  }
  return years
})

const handleYearChange = (event: Event) => {
  const target = event.target as HTMLSelectElement
  const newYear = Number(target.value)

  if (Number.isNaN(newYear) || newYear === configStore.selectedYear) {
    return
  }

  const currentYear = new Date().getFullYear()
  if (newYear > currentYear) {
    // Revertir el valor visual del select hasta que el usuario confirme
    target.value = configStore.selectedYear.toString()
    pendingYear.value = newYear
    showNextYearConfirm.value = true
    return
  }

  configStore.setSelectedYear(newYear)
}

const confirmNextYear = () => {
  if (pendingYear.value !== null) {
    configStore.setSelectedYear(pendingYear.value)
  }
  showNextYearConfirm.value = false
  pendingYear.value = null
}

const cancelNextYear = () => {
  showNextYearConfirm.value = false
  pendingYear.value = null
}
</script>
