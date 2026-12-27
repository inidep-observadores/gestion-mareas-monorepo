<script setup lang="ts">
// Ejemplares de una muestra con estadío por estadío de madurez y sexo (BR-MUE-010).
defineProps<{ filas: { estadio: number; machos: number; hembras: number }[] }>()
</script>

<template>
  <table class="w-full text-sm" data-estadios-resumen>
    <caption class="eyebrow mb-1.5 text-left">Por estadío</caption>
    <thead>
      <tr class="text-text-muted text-xs">
        <th class="pb-1 text-left font-normal">Estadío</th>
        <th class="pb-1 text-right font-normal">Machos</th>
        <th class="pb-1 text-right font-normal">Hembras</th>
      </tr>
    </thead>
    <tbody class="font-mono">
      <tr v-for="e in filas" :key="e.estadio" :data-estadio="e.estadio">
        <td>{{ e.estadio }}</td>
        <td class="text-right">{{ e.machos || '·' }}</td>
        <td class="text-right">{{ e.hembras || '·' }}</td>
      </tr>
    </tbody>
  </table>
</template>
