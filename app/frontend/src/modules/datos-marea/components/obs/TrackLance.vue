<template>
  <div class="absolute bottom-8 left-2 z-[1000] w-64 max-w-[calc(100%-1rem)] space-y-2 text-xs">
    <div class="rounded-lg border border-border bg-surface/95 px-3 py-2 shadow-lg">
      <div class="flex items-center justify-between gap-2">
        <label class="flex items-center gap-1.5 font-semibold text-text">
          <input v-model="visible" type="checkbox" class="accent-primary" />
          Recorrido
        </label>
        <label class="flex items-center gap-1 text-text-muted">
          <span>±</span>
          <select
            v-model.number="horas"
            aria-label="Horas antes y después del lance"
            class="rounded-md border border-border bg-background px-1.5 py-0.5 text-text outline-none focus:border-primary"
          >
            <option v-for="h in VENTANAS" :key="h" :value="h">{{ h }} h</option>
          </select>
        </label>
      </div>
      <button
        v-if="visible && puntos.length"
        type="button"
        class="mt-1 font-semibold text-primary hover:underline"
        @click="acercar"
      >
        Acercar al lance
      </button>
      <p v-if="cargando" class="mt-1 text-text-muted">Cargando el recorrido…</p>
      <p v-else-if="problema" class="mt-1 text-error">{{ problema }}</p>
      <p v-else-if="!puntos.length" class="mt-1 text-text-muted">No hay recorrido del buque para esas horas.</p>
    </div>

    <div v-if="real && elegidoExtremo" class="rounded-lg border border-primary/50 bg-surface/95 px-3 py-2 font-mono shadow-lg" aria-live="polite">
      <p class="font-sans font-bold uppercase tracking-wide text-primary">{{ elegidoExtremo.titulo }}</p>
      <dl class="mt-1 grid grid-cols-[auto_1fr] gap-x-2 text-text">
        <dt class="text-text-muted">Fecha</dt>
        <dd>{{ fecha(real.punto.timestamp) }}</dd>
        <dt class="text-text-muted">Hora</dt>
        <dd>{{ hora(real.punto.timestamp) }}</dd>
        <dt class="text-text-muted">Latitud</dt>
        <dd>{{ coordenada(real.punto.lat, 'S') }}</dd>
        <dt class="text-text-muted">Longitud</dt>
        <dd>{{ coordenada(real.punto.lon, 'O') }}</dd>
        <dt class="text-text-muted">Rumbo</dt>
        <dd>{{ Math.round(real.punto.course) }}°</dd>
        <dt class="text-text-muted">Velocidad</dt>
        <dd>{{ decimal(real.punto.speed) }} nudos</dd>
      </dl>
      <p class="mt-1 border-t border-border pt-1 font-sans text-text-muted">
        Punto a {{ Math.abs(real.minutos) }} min de la hora declarada<template v-if="real.millas !== null">
          y a {{ decimal(real.millas) }} millas de la posición declarada</template
        >.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import L from 'leaflet';
import httpClient from '@/config/http/http.client';
import { gradosDecimales } from '../../domain/posicion';
import { diezMilesimasATexto } from '../../lib/coordenada';
import {
  diferenciaConElTrack,
  extremosDelLance,
  puntoMasCercano,
  rangoDelLance,
  type CualExtremo,
  type PuntoTrack,
} from '../../lib/track';

const props = defineProps<{
  map: L.Map;
  buqueId: string;
  lance: any;
  palangre?: any;
  extremo: CualExtremo | null;
}>();

const emit = defineEmits<{ (e: 'extremo', cual: CualExtremo): void }>();

const VENTANAS = [1, 3, 6, 12, 24];
const ZONA = { timeZone: 'America/Argentina/Buenos_Aires' } as const;

const visible = ref(true);
const horas = ref(3);
const puntos = ref<PuntoTrack[]>([]);
const cargando = ref(false);
const problema = ref('');

// Debajo de los lances, para que sus extremos se puedan seguir tocando
if (!props.map.getPane('recorrido')) props.map.createPane('recorrido').style.zIndex = '390';
const capa = L.layerGroup().addTo(props.map);
let pedido = 0;

const extremos = computed(() => extremosDelLance(props.lance, props.palangre));
const rango = computed(() => rangoDelLance(extremos.value, horas.value));
const elegidoExtremo = computed(() => extremos.value.find((e) => e.cual === props.extremo) ?? null);
const real = computed(() => {
  const e = elegidoExtremo.value;
  const punto = e && puntoMasCercano(puntos.value, e.momento);
  return e && punto ? { punto, ...diferenciaConElTrack(e, punto) } : null;
});

const fecha = (t: string) => new Date(t).toLocaleDateString('es-AR', { ...ZONA, day: '2-digit', month: '2-digit', year: 'numeric' });
const hora = (t: string) => new Date(t).toLocaleTimeString('es-AR', { ...ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const decimal = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const coordenada = (valor: number, hemisferio: 'S' | 'O') => {
  const abs = Math.abs(valor);
  const grados = Math.floor(abs);
  return `${diezMilesimasATexto(grados * 10000 + Math.round((abs - grados) * 6000))} ${hemisferio}`;
};

function iconoBuque(rumbo: number): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [16, 32],
    iconAnchor: [8, 16],
    html: `<svg width="16" height="32" viewBox="0 0 16 32" style="transform: rotate(${rumbo}deg); display:block">
      <path d="M8 1 C13 7 14 11 14 16 L13 30 L3 30 L2 16 C2 11 3 7 8 1 Z" fill="#7c3aed" stroke="#ffffff" stroke-width="1.5"/>
    </svg>`,
  });
}

function dibujar() {
  capa.clearLayers();
  if (visible.value && puntos.value.length) {
    L.polyline(puntos.value.map((p) => [p.lat, p.lon] as [number, number]), { pane: 'recorrido', color: '#7c3aed', weight: 2, opacity: 0.8 }).addTo(capa);
    for (const p of puntos.value) {
      L.circleMarker([p.lat, p.lon], { pane: 'recorrido', radius: 2.5, color: '#7c3aed', fillColor: '#7c3aed', fillOpacity: 1, weight: 1 })
        .bindTooltip(`${fecha(p.timestamp)} ${hora(p.timestamp)} · ${decimal(p.speed)} nudos`)
        .addTo(capa);
    }
  }
  // El inicio y el fin ya los marca el mapa de lances; en palangre faltan los dos del medio
  for (const e of extremos.value) {
    if ((e.cual !== 'finFilado' && e.cual !== 'iniVirado') || !e.posicion) continue;
    L.circleMarker([-gradosDecimales(e.posicion.latitud), -gradosDecimales(e.posicion.longitud)], {
      radius: 4,
      color: '#d97706',
      fillColor: '#ffffff',
      fillOpacity: 1,
      weight: 2,
    })
      .bindTooltip(`${e.titulo} · ${hora(new Date(e.momento).toISOString())}`)
      .on('click', () => emit('extremo', e.cual))
      .addTo(capa);
  }
  if (real.value) {
    const { punto } = real.value;
    L.marker([punto.lat, punto.lon], { icon: iconoBuque(punto.course), zIndexOffset: 1000, interactive: false }).addTo(capa);
  }
}

function acercar() {
  const posiciones = extremos.value.flatMap((e) =>
    e.posicion ? [[-gradosDecimales(e.posicion.latitud), -gradosDecimales(e.posicion.longitud)] as [number, number]] : [],
  );
  const bounds = L.latLngBounds([...puntos.value.map((p) => [p.lat, p.lon] as [number, number]), ...posiciones]);
  if (bounds.isValid()) props.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 13 });
}

watch(
  [() => props.buqueId, () => rango.value?.desde, () => rango.value?.hasta],
  async () => {
    const actual = ++pedido;
    puntos.value = [];
    problema.value = '';
    if (!rango.value) return;
    cargando.value = true;
    try {
      const { data } = await httpClient.get<PuntoTrack[]>(`/tracking/history/${props.buqueId}`, {
        params: { from: rango.value.desde, to: rango.value.hasta },
      });
      if (actual === pedido) puntos.value = data;
    } catch {
      if (actual === pedido) problema.value = 'No se pudo cargar el recorrido del buque.';
    } finally {
      if (actual === pedido) cargando.value = false;
    }
  },
  { immediate: true },
);

watch([puntos, visible, real, extremos], dibujar, { immediate: true });

watch(real, (r) => {
  if (r && !props.map.getBounds().contains([r.punto.lat, r.punto.lon])) props.map.panTo([r.punto.lat, r.punto.lon]);
});

onBeforeUnmount(() => {
  pedido++;
  capa.remove();
});
</script>
