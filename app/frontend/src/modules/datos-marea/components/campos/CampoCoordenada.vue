<template>
  <label class="block min-w-0">
    <span class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">{{ etiqueta }}</span>
    <span class="flex items-center gap-2">
      <input
        ref="campo"
        type="text"
        autocomplete="off"
        spellcheck="false"
        inputmode="numeric"
        class="w-full px-4 py-2.5 rounded-lg border font-mono text-sm whitespace-pre bg-background text-text outline-none transition-all disabled:opacity-50 disabled:bg-surface-muted disabled:cursor-not-allowed"
        :class="[
          error
            ? 'border-error bg-error/5 focus:border-error'
            : aviso
              ? 'border-warning bg-warning/5 focus:border-warning'
              : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10',
          !modelo ? 'text-text-muted/60' : '',
        ]"
        :value="mostrar(cifras)"
        :data-campo="nombre"
        :disabled="deshabilitado"
        :aria-invalid="!!error"
        title="Teclee solo las cifras: grados y minutos"
        @focus="entrar"
        @blur="salir"
        @mousedown="alPresionar"
        @mouseup="alSoltar"
        @beforeinput="antesDeEscribir"
        @keydown="teclas"
      />
      <span class="px-2 py-1 rounded-md bg-surface-muted border border-border text-xs font-mono font-bold text-text-muted shrink-0">
        {{ hemisferio }}
      </span>
    </span>
    <span
      v-if="error || aviso"
      class="mt-1 block text-[10px] font-bold uppercase leading-snug"
      :class="error ? 'text-error' : 'text-warning'"
      role="status"
    >
      {{ error || aviso }}
    </span>
  </label>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue';
import { cifrasDesde, completar, escribir, incompleta, lugares, mostrar, rechazo, textoDesde } from '../../lib/coordenada';

const props = defineProps<{
  nombre: string;
  etiqueta: string;
  hemisferio: string;
  sinDecimales?: boolean;
  deshabilitado?: boolean;
  error?: string;
}>();

const modelo = defineModel<string>({ required: true });
const emit = defineEmits<{ editado: [] }>();

const campo = useTemplateRef<HTMLInputElement>('campo');
const cursor = ref<number | null>(null);
const conFoco = ref(false);
const rechazado = ref('');

const decimales = computed(() => !props.sinDecimales);
const cifras = computed(() => cifrasDesde(modelo.value, decimales.value));
const posiciones = computed(() => lugares(decimales.value));
const aviso = computed(() => {
  if (rechazado.value) return rechazado.value;
  return !conFoco.value && modelo.value && incompleta(modelo.value) ? 'Coordenada incompleta' : '';
});

async function marcar(en: number | null) {
  cursor.value = en;
  await nextTick();
  const el = campo.value;
  if (!el || document.activeElement !== el) return;
  if (en === null) el.select();
  else {
    const desde = posiciones.value[en] ?? el.value.length;
    el.setSelectionRange(desde, Math.min(desde + 1, el.value.length));
  }
}

function cambiar(nuevas: string[]) {
  modelo.value = textoDesde(nuevas);
  emit('editado');
}

function teclear(texto: string) {
  let nuevas = cursor.value === null ? cifrasDesde('', decimales.value) : [...cifras.value];
  let en = cursor.value ?? 0;
  let cambio = false;
  for (const c of texto) {
    if (!/\d/.test(c) || en >= nuevas.length) continue;
    const motivo = rechazo(nuevas, en, c);
    if (motivo) {
      rechazado.value = motivo;
      break;
    }
    rechazado.value = '';
    nuevas = escribir(nuevas, en++, c);
    cambio = true;
  }
  if (!cambio) return void marcar(cursor.value);
  cambiar(nuevas);
  void marcar(en);
}

function antesDeEscribir(e: Event) {
  const evento = e as InputEvent;
  evento.preventDefault();
  const tipo = evento.inputType;
  if (tipo.startsWith('insert')) {
    teclear(evento.data ?? evento.dataTransfer?.getData('text/plain') ?? '');
  } else if (tipo === 'deleteContentForward' || tipo === 'deleteByCut' || cursor.value === null) {
    rechazado.value = '';
    cambiar(cifrasDesde('', decimales.value));
    void marcar(0);
  } else if (cursor.value > 0) {
    const en = cursor.value - 1;
    rechazado.value = '';
    cambiar(cifras.value.map((c, i) => (i === en ? '_' : c)));
    void marcar(en);
  }
}

function teclas(e: KeyboardEvent) {
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
  const ultima = posiciones.value.length;
  let destino: number | null = null;
  if (e.key === 'Home') destino = 0;
  else if (e.key === 'End') destino = ultima;
  else if (e.key === 'ArrowLeft') {
    if (cursor.value === 0) return; // En el borde izquierdo deja actuar a v-form-nav
    destino = cursor.value === null ? 0 : cursor.value - 1;
  } else if (e.key === 'ArrowRight') {
    if (cursor.value === ultima) return; // En el borde derecho deja actuar a v-form-nav
    destino = cursor.value === null ? ultima : cursor.value + 1;
  } else return;
  e.preventDefault();
  e.stopPropagation();
  void marcar(destino);
}

function entrar() {
  conFoco.value = true;
  cursor.value = null;
  campo.value?.select();
}

function salir() {
  conFoco.value = false;
  rechazado.value = '';
  modelo.value = completar(modelo.value, decimales.value);
}

let ubicar = false;
function alPresionar() {
  ubicar = document.activeElement === campo.value;
}
function alSoltar(e: MouseEvent) {
  e.preventDefault();
  if (!ubicar) return void marcar(null);
  const x = campo.value?.selectionStart ?? 0;
  const en = posiciones.value.findIndex((p) => p >= x);
  void marcar(en === -1 ? posiciones.value.length : en);
}
</script>
