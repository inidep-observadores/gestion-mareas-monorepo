<template>
  <div class="space-y-3">
    <div class="relative flex items-center">
      <div class="absolute left-3.5 flex items-center pointer-events-none text-text-muted">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.1 5.1a7.5 7.5 0 0011.55 11.55z"
          />
        </svg>
      </div>

      <input
        ref="inputRef"
        :value="modelValue"
        type="text"
        :placeholder="placeholder"
        class="w-full pl-11 pr-28 py-3 bg-surface border border-border rounded-xl text-sm text-text placeholder:text-text-muted/70 shadow-xs outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all"
        @input="onInput"
      />

      <div class="absolute right-2.5 flex items-center gap-1.5">
        <kbd
          v-if="!modelValue"
          class="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-medium text-text-muted bg-surface-muted border border-border rounded"
          title="Presione / para enfocar el buscador"
        >
          /
        </kbd>
        <button
          v-else
          type="button"
          class="px-2.5 py-1 text-xs font-semibold text-text-muted hover:text-text bg-surface-muted hover:bg-surface-muted/80 border border-border rounded-lg transition-colors"
          @click="emitClear"
        >
          Limpiar
        </button>
      </div>
    </div>

    <!-- Atajos de operadores -->
    <div class="flex flex-wrap items-center gap-1.5">
      <span class="text-[11px] font-semibold uppercase tracking-wider text-text-muted mr-1">
        Operadores:
      </span>
      <button
        v-for="chip in operatorChips"
        :key="chip.prefix"
        type="button"
        class="px-2.5 py-1 text-xs font-mono rounded-lg border border-border bg-surface-muted/60 hover:bg-primary/10 hover:border-primary/40 hover:text-primary text-text-muted transition-colors"
        :title="chip.hint"
        @click="appendOperator(chip.prefix)"
      >
        {{ chip.prefix }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';

interface Props {
  modelValue: string;
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  placeholder:
    'Busque por nombre, correo, buque, empresa, agencia, observador o use operadores (ej. buque:atlántico)...',
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'clear'): void;
}>();

const inputRef = ref<HTMLInputElement | null>(null);

const operatorChips = [
  { prefix: 'buque:', hint: 'Filtrar por nombre de buque' },
  { prefix: 'empresa:', hint: 'Filtrar por armador o empresa' },
  { prefix: 'agencia:', hint: 'Filtrar por agencia marítima' },
  { prefix: 'obs:', hint: 'Filtrar por observador' },
  { prefix: 'tel:', hint: 'Filtrar por teléfono' },
  { prefix: 'email:', hint: 'Filtrar por dirección de correo' },
  { prefix: 'dominio:', hint: 'Filtrar por dominio' },
  { prefix: 'tipo:', hint: 'Filtrar por tipo de contacto o buque' },
];

const onInput = (event: Event) => {
  const target = event.target as HTMLInputElement;
  emit('update:modelValue', target.value);
};

const emitClear = () => {
  emit('update:modelValue', '');
  emit('clear');
  inputRef.value?.focus();
};

const appendOperator = (prefix: string) => {
  const current = props.modelValue.trim();
  const next = current ? `${current} ${prefix}` : prefix;
  emit('update:modelValue', next);
  inputRef.value?.focus();
};

const handleKeydown = (e: KeyboardEvent) => {
  const target = e.target as HTMLElement | null;
  const isTyping =
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable);

  if (e.key === '/' && !isTyping) {
    e.preventDefault();
    inputRef.value?.focus();
  }
};

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>
