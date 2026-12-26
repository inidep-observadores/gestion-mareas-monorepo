<template>
  <div class="space-y-4">
    <!-- Botón cerrar -->
    <div class="flex items-start justify-between gap-2 border-b border-border pb-3">
      <div class="min-w-0">
        <span class="text-[10px] font-bold uppercase tracking-wider text-primary">
          {{ viewLabel }}
        </span>
        <h2 class="text-base font-bold text-text break-words">
          {{ title }}
        </h2>
      </div>
      <button
        type="button"
        class="px-2 py-1 text-xs font-semibold rounded-lg border border-border text-text-muted hover:text-text hover:bg-surface-muted transition-colors"
        aria-label="Cerrar ficha"
        @click="emit('close')"
      >
        Cerrar
      </button>
    </div>

    <!-- Detalle de Contacto -->
    <template v-if="view === 'contactos' && isContactoDetalle(detalle)">
      <div class="flex flex-wrap gap-2">
        <button
          v-if="detalle.email"
          type="button"
          class="px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-white hover:opacity-90 transition-opacity"
          @click="emit('copy', detalle.email, 'Correo')"
        >
          Copiar correo
        </button>
        <a
          v-if="detalle.email"
          :href="`mailto:${detalle.email}`"
          class="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-surface-muted hover:bg-surface-muted/80 text-text transition-colors"
        >
          Redactar correo
        </a>
        <button
          v-if="detalle.telefonos"
          type="button"
          class="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-surface hover:bg-surface-muted text-text transition-colors"
          @click="emit('copy', detalle.telefonos, 'Teléfono')"
        >
          Copiar teléfono
        </button>
      </div>

      <!-- Métricas -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          v-if="detalle.total > 0 && (detalle.email || detalle.buquesRefs.length > 0)"
          type="button"
          class="group rounded-xl bg-surface-muted/60 p-2.5 border border-border text-left hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
          :title="detalle.designaciones > 0 ? 'Ver designaciones de este contacto' : 'Ver buques asociados a este contacto'"
          @click="handleContactoMetricClick(detalle)"
        >
          <div class="flex items-center justify-between gap-1 text-[10px] uppercase text-text-muted font-semibold">
            <span>Correos</span>
            <span class="text-primary opacity-70 group-hover:opacity-100">↗</span>
          </div>
          <div class="text-sm font-bold text-primary">{{ detalle.total }}</div>
        </button>
        <div v-else class="rounded-xl bg-surface-muted/60 p-2.5 border border-border">
          <div class="text-[10px] uppercase text-text-muted font-semibold">Correos</div>
          <div class="text-sm font-bold text-text">{{ detalle.total }}</div>
        </div>

        <button
          v-if="(detalle.para > 0 || detalle.cc > 0) && detalle.email"
          type="button"
          class="group rounded-xl bg-surface-muted/60 p-2.5 border border-border text-left hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
          title="Copiar correo electrónico"
          @click="emit('copy', detalle.email, 'Correo')"
        >
          <div class="text-[10px] uppercase text-text-muted font-semibold">Para / CC</div>
          <div class="text-sm font-bold text-text group-hover:text-primary transition-colors">
            {{ detalle.para }} / {{ detalle.cc }}
          </div>
        </button>
        <div v-else class="rounded-xl bg-surface-muted/60 p-2.5 border border-border">
          <div class="text-[10px] uppercase text-text-muted font-semibold">Para / CC</div>
          <div class="text-sm font-bold text-text">{{ detalle.para }} / {{ detalle.cc }}</div>
        </div>

        <button
          v-if="detalle.designaciones > 0 && detalle.email"
          type="button"
          class="group rounded-xl bg-surface-muted/60 p-2.5 border border-border text-left hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
          title="Ver designaciones donde participó este contacto"
          @click="emit('jump-search', 'designaciones', quoteOperator('email', detalle.email))"
        >
          <div class="flex items-center justify-between gap-1 text-[10px] uppercase text-text-muted font-semibold">
            <span>Designaciones</span>
            <span class="text-primary opacity-70 group-hover:opacity-100">↗</span>
          </div>
          <div class="text-sm font-bold text-primary">{{ detalle.designaciones }}</div>
        </button>
        <div v-else class="rounded-xl bg-surface-muted/60 p-2.5 border border-border">
          <div class="text-[10px] uppercase text-text-muted font-semibold">Designaciones</div>
          <div class="text-sm font-bold text-text">{{ detalle.designaciones }}</div>
        </div>

        <button
          v-if="detalle.ultimo && (detalle.designaciones > 0 || detalle.buquesRefs.length > 0)"
          type="button"
          class="group rounded-xl bg-surface-muted/60 p-2.5 border border-border text-left hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
          :title="detalle.designaciones > 0 ? 'Ver designaciones más recientes' : 'Ver buques vinculados'"
          @click="handleContactoMetricClick(detalle)"
        >
          <div class="flex items-center justify-between gap-1 text-[10px] uppercase text-text-muted font-semibold">
            <span>Último envío</span>
            <span class="text-primary opacity-70 group-hover:opacity-100">↗</span>
          </div>
          <div class="text-xs font-bold text-primary">{{ detalle.ultimo }}</div>
        </button>
        <div v-else class="rounded-xl bg-surface-muted/60 p-2.5 border border-border">
          <div class="text-[10px] uppercase text-text-muted font-semibold">Último envío</div>
          <div class="text-xs font-bold text-text">{{ detalle.ultimo || '—' }}</div>
        </div>
      </div>

      <!-- Campos -->
      <dl class="space-y-2 text-xs">
        <div v-if="detalle.email" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Correo electrónico</dt>
          <dd class="font-mono text-primary break-all">{{ detalle.email }}</dd>
        </div>
        <div v-if="detalle.entidad" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Entidad / Organización</dt>
          <dd class="text-text">{{ detalle.entidad }}</dd>
        </div>
        <div v-if="detalle.rol || detalle.tipo" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Tipo / Rol</dt>
          <dd class="text-text">
            {{ [detalle.tipo, detalle.rol].filter(Boolean).join(' · ') }}
          </dd>
        </div>
        <div v-if="detalle.telefonos" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Teléfonos</dt>
          <dd class="text-text">{{ detalle.telefonos }}</dd>
        </div>
        <div v-if="detalle.nombres" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Variantes de nombre</dt>
          <dd class="text-text">{{ detalle.nombres }}</dd>
        </div>
        <div v-if="detalle.alias" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Alias / Otros correos</dt>
          <dd class="font-mono text-text break-all">{{ detalle.alias }}</dd>
        </div>
        <div v-if="detalle.saludo" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Saludo habitual</dt>
          <dd class="text-text">{{ detalle.saludo }}</dd>
        </div>
        <div v-if="detalle.empresasPadron" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Empresas en padrón</dt>
          <dd class="text-text">{{ detalle.empresasPadron }}</dd>
        </div>
        <div v-if="detalle.obsInformados" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Observadores informados</dt>
          <dd class="text-text">{{ detalle.obsInformados }}</dd>
        </div>
        <div v-if="detalle.asuntos" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Asuntos frecuentes</dt>
          <dd class="text-text whitespace-pre-line">{{ detalle.asuntos }}</dd>
        </div>
        <div v-if="detalle.notas" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Notas</dt>
          <dd class="text-text whitespace-pre-line">{{ detalle.notas }}</dd>
        </div>
      </dl>

      <!-- Chips de Buques -->
      <div v-if="detalle.buquesRefs.length > 0" class="space-y-1.5">
        <h3 class="text-xs font-semibold text-text-muted">Buques vinculados</h3>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="b in detalle.buquesRefs"
            :key="b.label"
            type="button"
            class="px-2.5 py-1 text-xs font-medium rounded-lg border border-border bg-surface-muted/60 hover:bg-primary/10 hover:border-primary/40 hover:text-primary text-text transition-colors"
            @click="handleRefClick('buques', b)"
          >
            {{ b.label }}
          </button>
        </div>
      </div>

      <!-- Chips de Co-destinatarios -->
      <div v-if="detalle.coDestinatariosRefs.length > 0" class="space-y-1.5">
        <h3 class="text-xs font-semibold text-text-muted">Co-destinatarios frecuentes</h3>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="c in detalle.coDestinatariosRefs"
            :key="c.label + (c.secondary || '')"
            type="button"
            class="px-2.5 py-1 text-xs font-medium rounded-lg border border-border bg-surface-muted/60 hover:bg-primary/10 hover:border-primary/40 hover:text-primary text-text transition-colors"
            @click="handleRefClick('contactos', c)"
          >
            {{ c.label }}
          </button>
        </div>
      </div>
    </template>

    <!-- Detalle de Buque -->
    <template v-else-if="view === 'buques' && isBuqueDetalle(detalle)">
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          v-if="detalle.matricula"
          type="button"
          class="group rounded-xl bg-surface-muted/60 p-2.5 border border-border text-left hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
          title="Copiar matrícula al portapapeles"
          @click="emit('copy', detalle.matricula, 'Matrícula')"
        >
          <div class="text-[10px] uppercase text-text-muted font-semibold">Matrícula</div>
          <div class="text-xs font-bold font-mono text-text group-hover:text-primary transition-colors">
            {{ detalle.matricula }}
          </div>
        </button>
        <div v-else class="rounded-xl bg-surface-muted/60 p-2.5 border border-border">
          <div class="text-[10px] uppercase text-text-muted font-semibold">Matrícula</div>
          <div class="text-xs font-bold font-mono text-text">—</div>
        </div>

        <button
          v-if="detalle.menciones > 0"
          type="button"
          class="group rounded-xl bg-surface-muted/60 p-2.5 border border-border text-left hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
          title="Ver contactos vinculados a este buque"
          @click="emit('jump-search', 'contactos', quoteOperator('buque', detalle.buque))"
        >
          <div class="flex items-center justify-between gap-1 text-[10px] uppercase text-text-muted font-semibold">
            <span>Menciones</span>
            <span class="text-primary opacity-70 group-hover:opacity-100">↗</span>
          </div>
          <div class="text-sm font-bold text-primary">{{ detalle.menciones }}</div>
        </button>
        <div v-else class="rounded-xl bg-surface-muted/60 p-2.5 border border-border">
          <div class="text-[10px] uppercase text-text-muted font-semibold">Menciones</div>
          <div class="text-sm font-bold text-text">{{ detalle.menciones }}</div>
        </div>

        <button
          v-if="detalle.desig > 0"
          type="button"
          class="group rounded-xl bg-surface-muted/60 p-2.5 border border-border text-left hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
          title="Ver designaciones de este buque"
          @click="emit('jump-search', 'designaciones', quoteOperator('buque', detalle.buque))"
        >
          <div class="flex items-center justify-between gap-1 text-[10px] uppercase text-text-muted font-semibold">
            <span>Designaciones</span>
            <span class="text-primary opacity-70 group-hover:opacity-100">↗</span>
          </div>
          <div class="text-sm font-bold text-primary">{{ detalle.desig }}</div>
        </button>
        <div v-else class="rounded-xl bg-surface-muted/60 p-2.5 border border-border">
          <div class="text-[10px] uppercase text-text-muted font-semibold">Designaciones</div>
          <div class="text-sm font-bold text-text">{{ detalle.desig }}</div>
        </div>

        <button
          v-if="detalle.ultima && (detalle.desig > 0 || detalle.menciones > 0)"
          type="button"
          class="group rounded-xl bg-surface-muted/60 p-2.5 border border-border text-left hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
          :title="detalle.desig > 0 ? 'Ver designaciones de este buque' : 'Ver contactos de este buque'"
          @click="emit('jump-search', detalle.desig > 0 ? 'designaciones' : 'contactos', quoteOperator('buque', detalle.buque))"
        >
          <div class="flex items-center justify-between gap-1 text-[10px] uppercase text-text-muted font-semibold">
            <span>Última mención</span>
            <span class="text-primary opacity-70 group-hover:opacity-100">↗</span>
          </div>
          <div class="text-xs font-bold text-primary">{{ detalle.ultima }}</div>
        </button>
        <div v-else class="rounded-xl bg-surface-muted/60 p-2.5 border border-border">
          <div class="text-[10px] uppercase text-text-muted font-semibold">Última mención</div>
          <div class="text-xs font-bold text-text">{{ detalle.ultima || '—' }}</div>
        </div>
      </div>

      <dl class="space-y-2 text-xs">
        <div v-if="detalle.empresa" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Armador / Empresa</dt>
          <dd class="text-text">{{ detalle.empresa }}</dd>
        </div>
        <div v-if="detalle.propietarios" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Propietarios</dt>
          <dd class="text-text">{{ detalle.propietarios }}</dd>
        </div>
        <div v-if="detalle.agencia" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Agencia marítima</dt>
          <dd class="text-text">{{ detalle.agencia }}</dd>
        </div>
        <div v-if="detalle.tipo || detalle.localidad" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Tipo y Puerto</dt>
          <dd class="text-text">
            {{ [detalle.tipo, detalle.localidad].filter(Boolean).join(' · ') }}
          </dd>
        </div>
        <div v-if="detalle.coincide" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Consistencia con padrón</dt>
          <dd class="text-text">{{ detalle.coincide }}</dd>
        </div>
        <div v-if="detalle.emailsCorreos" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Correos detectados en envíos</dt>
          <dd class="font-mono text-primary break-all">{{ detalle.emailsCorreos }}</dd>
        </div>
        <div v-if="detalle.emailsPadron" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Correos en padrón</dt>
          <dd class="font-mono text-text break-all">{{ detalle.emailsPadron }}</dd>
        </div>
        <div v-if="detalle.telefonos" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Teléfonos</dt>
          <dd class="text-text">{{ detalle.telefonos }}</dd>
        </div>
        <div v-if="detalle.observadores" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Observadores vinculados</dt>
          <dd class="text-text">{{ detalle.observadores }}</dd>
        </div>
        <div v-if="detalle.observacion" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Observación</dt>
          <dd class="text-text whitespace-pre-line">{{ detalle.observacion }}</dd>
        </div>
      </dl>

      <div v-if="detalle.contactosRefs.length > 0" class="space-y-1.5">
        <h3 class="text-xs font-semibold text-text-muted">Contactos asociados</h3>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="c in detalle.contactosRefs"
            :key="c.label + (c.secondary || '')"
            type="button"
            class="px-2.5 py-1 text-xs font-medium rounded-lg border border-border bg-surface-muted/60 hover:bg-primary/10 hover:border-primary/40 hover:text-primary text-text transition-colors"
            @click="handleRefClick('contactos', c)"
          >
            {{ c.label }}
          </button>
        </div>
      </div>
    </template>

    <!-- Detalle de Designación -->
    <template v-else-if="view === 'designaciones' && isDesignacionDetalle(detalle)">
      <dl class="space-y-2.5 text-xs">
        <div class="flex flex-col">
          <dt class="font-semibold text-text-muted">Fecha</dt>
          <dd class="font-mono text-text">{{ detalle.fecha || '—' }}</dd>
        </div>
        <div v-if="detalle.observador" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Observador</dt>
          <dd class="text-text font-semibold">{{ detalle.observador }}</dd>
        </div>
        <div v-if="detalle.asunto" class="flex flex-col">
          <dt class="font-semibold text-text-muted">Asunto</dt>
          <dd class="text-text">{{ detalle.asunto }}</dd>
        </div>
      </dl>

      <div v-if="detalle.buqueRef" class="space-y-1.5">
        <h3 class="text-xs font-semibold text-text-muted">Buque</h3>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border border-border bg-surface-muted/60 hover:bg-primary/10 hover:border-primary/40 hover:text-primary text-text transition-colors cursor-pointer"
          :title="detalle.buqueRef.id ? `Ver ficha del buque ${detalle.buqueRef.label}` : `Buscar buque ${detalle.buqueRef.label}`"
          @click="handleRefClick('buques', detalle.buqueRef)"
        >
          <span>{{ detalle.buqueRef.label }}</span>
          <span v-if="detalle.buqueRef.id" class="text-primary text-[11px]">↗</span>
        </button>
      </div>

      <div v-if="detalle.paraRefs.length > 0" class="space-y-1.5">
        <h3 class="text-xs font-semibold text-text-muted">Destinatarios (Para)</h3>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="p in detalle.paraRefs"
            :key="p.label + (p.secondary || '')"
            type="button"
            class="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-border bg-surface-muted/60 hover:bg-primary/10 hover:border-primary/40 hover:text-primary text-text transition-colors cursor-pointer"
            :title="p.id ? `Ver ficha de ${p.label}` : `Buscar contacto ${p.label}`"
            @click="handleRefClick('contactos', p)"
          >
            <span>{{ p.label }}</span>
            <span v-if="p.id" class="text-primary text-[11px]">↗</span>
          </button>
        </div>
      </div>

      <div v-if="detalle.ccRefs.length > 0" class="space-y-1.5">
        <h3 class="text-xs font-semibold text-text-muted">En copia (CC)</h3>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="c in detalle.ccRefs"
            :key="c.label + (c.secondary || '')"
            type="button"
            class="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-border bg-surface-muted/60 hover:bg-primary/10 hover:border-primary/40 hover:text-primary text-text transition-colors cursor-pointer"
            :title="c.id ? `Ver ficha de ${c.label}` : `Buscar contacto ${c.label}`"
            @click="handleRefClick('contactos', c)"
          >
            <span>{{ c.label }}</span>
            <span v-if="c.id" class="text-primary text-[11px]">↗</span>
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type {
  BuqueDetalleResponse,
  ContactoDetalleResponse,
  ContactosDetalleResponse,
  ContactosViewType,
  DesignacionDetalleResponse,
  RelatedRef,
} from '../interfaces/contactos.interface';

interface Props {
  view: ContactosViewType;
  detalle: ContactosDetalleResponse;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'copy', value: string, label?: string): void;
  (e: 'open-detail', view: ContactosViewType, id: string): void;
  (e: 'jump-search', view: ContactosViewType, q: string): void;
}>();

const isContactoDetalle = (d: ContactosDetalleResponse): d is ContactoDetalleResponse =>
  'email' in d && 'buquesRefs' in d;

const isBuqueDetalle = (d: ContactosDetalleResponse): d is BuqueDetalleResponse =>
  'menciones' in d && 'contactosRefs' in d;

const isDesignacionDetalle = (d: ContactosDetalleResponse): d is DesignacionDetalleResponse =>
  'asunto' in d && 'paraRefs' in d;

const viewLabel = computed(() => {
  if (props.view === 'contactos') return 'Ficha de contacto';
  if (props.view === 'buques') return 'Ficha de buque';
  return 'Designación histórica';
});

const title = computed(() => {
  if (isContactoDetalle(props.detalle)) {
    return props.detalle.nombre || props.detalle.email;
  }
  if (isBuqueDetalle(props.detalle)) {
    return props.detalle.buque;
  }
  return props.detalle.buque || props.detalle.asunto || 'Designación';
});

const quoteOperator = (field: string, value: string): string => {
  const sanitized = value.replace(/"/g, '').trim();
  return sanitized.includes(' ') ? `${field}:"${sanitized}"` : `${field}:${sanitized}`;
};

const handleContactoMetricClick = (contacto: ContactoDetalleResponse) => {
  if (contacto.designaciones > 0 && contacto.email) {
    emit('jump-search', 'designaciones', quoteOperator('email', contacto.email));
    return;
  }
  if (contacto.buquesRefs.length > 0) {
    const query = contacto.email
      ? quoteOperator('email', contacto.email)
      : quoteOperator('buque', contacto.buquesRefs[0].label);
    emit('jump-search', 'buques', query);
    return;
  }
  if (contacto.email) {
    emit('copy', contacto.email, 'Correo');
  }
};

const handleRefClick = (targetView: ContactosViewType, refItem: RelatedRef) => {
  if (refItem.id) {
    emit('open-detail', targetView, refItem.id);
  } else {
    emit('jump-search', targetView, refItem.secondary || refItem.label);
  }
};
</script>
