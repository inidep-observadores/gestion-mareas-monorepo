<template>
  <span>
    <template v-for="(seg, idx) in segments" :key="idx">
      <mark
        v-if="seg.match"
        class="bg-amber-200/80 dark:bg-amber-500/30 text-inherit rounded px-0.5 font-medium"
      >{{ seg.text }}</mark>
      <template v-else>{{ seg.text }}</template>
    </template>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { splitHighlight } from '../utils/highlight';

interface Props {
  text?: string | number | null;
  terms: string[];
}

const props = withDefaults(defineProps<Props>(), {
  text: '',
});

const segments = computed(() => splitHighlight(props.text, props.terms));
</script>
