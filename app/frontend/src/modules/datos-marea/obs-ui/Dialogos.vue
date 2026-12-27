<template>
  <Dialog :open="!!dialogo && arriba" :initial-focus="porDefecto" class="obs-ui relative z-[160]" @close="dialogo?.resolver(false)">
    <div class="fixed inset-0 bg-slate-950/60 backdrop-blur-sm" aria-hidden="true" />
    <div class="fixed inset-0 grid place-items-center p-4" @keydown="responderConLetra">
      <DialogPanel v-if="dialogo" class="card w-full max-w-md p-6">
        <DialogTitle class="text-xl font-black text-text">{{ dialogo.titulo }}</DialogTitle>
        <p class="mt-3 text-sm leading-relaxed whitespace-pre-line text-text-muted">{{ dialogo.mensaje }}</p>
        <div class="mt-6 flex justify-end gap-2">
          <button
            v-if="dialogo.cancelar"
            ref="botonCancelar"
            type="button"
            class="btn-secondary btn-dense"
            :aria-keyshortcuts="atajo(dialogo.cancelar)"
            @click="dialogo.resolver(false)"
          >
            {{ dialogo.cancelar }}
          </button>
          <button
            ref="botonAceptar"
            type="button"
            class="btn-primary btn-dense"
            :aria-keyshortcuts="atajo(dialogo.aceptar)"
            @click="dialogo.resolver(true)"
          >
            {{ dialogo.aceptar }}
          </button>
        </div>
      </DialogPanel>
    </div>
  </Dialog>
</template>

<script lang="ts">
import { shallowRef as pilaRef } from 'vue';

// Con dos ventanas apiladas (muestra y submuestra) la pregunta la muestra solo la de arriba
const pila = pilaRef<symbol[]>([]);
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue';
import { dialogo } from './dialogos';

const yo = Symbol();
const arriba = computed(() => pila.value.at(-1) === yo);
onMounted(() => (pila.value = [...pila.value, yo]));
onBeforeUnmount(() => (pila.value = pila.value.filter((x) => x !== yo)));

const botonAceptar = useTemplateRef<HTMLButtonElement>('botonAceptar');
const botonCancelar = useTemplateRef<HTMLButtonElement>('botonCancelar');
const porDefecto = computed(() => (dialogo.value?.porDefecto === 'cancelar' ? botonCancelar.value : botonAceptar.value));

/** Letra que responde a un botón: solo los «Sí» y «No» tienen atajo. */
const atajo = (rotulo: string | null) => (rotulo === 'Sí' ? 's' : rotulo === 'No' ? 'n' : undefined);

function responderConLetra(e: KeyboardEvent) {
  const d = dialogo.value;
  // Una tecla que quedó apretada no debe contestar la pregunta siguiente
  if (!d || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  const letra = e.key.toLowerCase();
  const acepta = letra === atajo(d.aceptar);
  if (!acepta && letra !== atajo(d.cancelar)) return;
  e.preventDefault();
  e.stopPropagation();
  d.resolver(acepta);
}
</script>
