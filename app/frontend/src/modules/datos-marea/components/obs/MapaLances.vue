<template>
  <div ref="contenedor" class="relative h-full w-full rounded-2xl overflow-hidden border border-border bg-surface-muted">
    <NauticalMap
      :center="[-42.5, -60.2]"
      :zoom="6"
      :show-controls="!mini"
      :show-graticule="!mini"
      :show-scale="!mini"
      @map-ready="onMapReady"
    />
    <TrackLance
      v-if="!mini && mapa && buqueId && lanceElegido"
      :key="lanceElegido.id"
      :map="mapa"
      :buque-id="buqueId"
      :lance="lanceElegido"
      :palangre="palangres.find((p) => p.lanceId === lanceElegido.id)"
      :extremo="extremo?.lanceId === lanceElegido.id ? extremo!.cual : null"
      @extremo="(cual) => (extremo = { lanceId: lanceElegido.id, cual })"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import L from 'leaflet';
import NauticalMap from '@/components/common/NauticalMap.vue';
import { gradosDecimales } from '../../domain/posicion';
import { diezMilesimasATexto } from '../../lib/coordenada';
import { fmtFechaUI, fmtHora } from '../../types/correccion.types';
import type { CualExtremo } from '../../lib/track';
import TrackLance from './TrackLance.vue';

const props = withDefaults(
  defineProps<{
    lances: any[];
    elegido?: string | null;
    mini?: boolean;
    /** Con el buque, el lance elegido muestra su recorrido */
    buqueId?: string | null;
    palangres?: any[];
  }>(),
  {
    elegido: null,
    mini: false,
    buqueId: null,
    palangres: () => [],
  },
);

const emit = defineEmits<{
  (e: 'elegir', id: string): void;
  (e: 'abrir', id: string): void;
}>();

const contenedor = ref<HTMLElement | null>(null);
let map: L.Map | null = null;
const mapa = shallowRef<L.Map | null>(null);
const extremo = ref<{ lanceId: string; cual: CualExtremo } | null>(null);
const lanceElegido = computed(() => (props.lances ?? []).find((l) => l.id === props.elegido) ?? null);
let capaLances: L.LayerGroup | null = null;
let resizeObserver: ResizeObserver | null = null;
let encuadradoInicial = false;

function aLatLng(
  gLat: number | null | undefined,
  mLat: number | null | undefined,
  gLon: number | null | undefined,
  mLon: number | null | undefined,
): [number, number] | null {
  if (gLat == null || mLat == null || gLon == null || mLon == null) return null;
  const lat = -gradosDecimales({ grados: Number(gLat), minutosX100: Number(mLat) });
  const lon = -gradosDecimales({ grados: Number(gLon), minutosX100: Number(mLon) });
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat === 0 || lon === 0) return null;
  return [lat, lon];
}

function fmtCoord(
  g: number | null | undefined,
  m: number | null | undefined,
  hemi: 'S' | 'O',
): string {
  if (g == null || m == null) return '';
  const txt = diezMilesimasATexto(Number(g) * 10000 + Number(m));
  return txt ? `${txt} ${hemi}` : '';
}

function tooltipExtremo(
  nroLance: number | string,
  etiqueta: string,
  fecha: any,
  hora: number | null | undefined,
  gLat: number | null | undefined,
  mLat: number | null | undefined,
  gLon: number | null | undefined,
  mLon: number | null | undefined,
): string {
  const f = fmtFechaUI(fecha);
  const h = fmtHora(hora);
  const fechaHora = [f, h].filter(Boolean).join(' · ');
  const lat = fmtCoord(gLat, mLat, 'S');
  const lon = fmtCoord(gLon, mLon, 'O');
  const pos = [lat, lon].filter(Boolean).join(' · ');
  return [
    `<div style="font-size:11px;line-height:1.35">`,
    `<div style="font-weight:700">Lance ${nroLance} · ${etiqueta}</div>`,
    fechaHora ? `<div>${fechaHora}</div>` : '',
    pos ? `<div style="font-family:monospace">${pos}</div>` : '',
    `</div>`,
  ].join('');
}

function anguloRumbo(ini: [number, number], fin: [number, number]): number {
  const dLat = fin[0] - ini[0];
  const dLon = (fin[1] - ini[1]) * Math.cos(((ini[0] + fin[0]) / 2) * (Math.PI / 180));
  return (Math.atan2(dLon, dLat) * 180) / Math.PI;
}

function crearIconoFlecha(color: string, angulo: number, activo: boolean): L.DivIcon {
  const size = activo ? 16 : 13;
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<svg width="${size}" height="${size}" viewBox="0 0 16 16" style="transform: rotate(${angulo.toFixed(1)}deg); display:block; overflow:visible;">
      <path d="M8 1 L13 12 L8 9.2 L3 12 Z" fill="${color}" stroke="#ffffff" stroke-width="0.9" stroke-linejoin="round"/>
    </svg>`,
  });
}

function crearIconoNumero(nroLance: number | string, color: string): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [28, 14],
    iconAnchor: [14, 16],
    html: `<span style="display:block;text-align:center;font-size:10px;font-weight:800;color:${color};text-shadow:-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff,1px 1px 0 #fff;pointer-events:none;">${nroLance}</span>`,
  });
}

function redibujar(encuadrar = false) {
  if (!map || !capaLances) return;
  capaLances.clearLayers();

  const bounds = L.latLngBounds([]);

  for (const l of props.lances ?? []) {
    const ini = aLatLng(l.gradosLatIni, l.minutosLatIniX100, l.gradosLonIni, l.minutosLonIniX100);
    if (!ini) continue;
    const fin = aLatLng(l.gradosLatFin, l.minutosLatFinX100, l.gradosLonFin, l.minutosLonFinX100);
    const activo = l.id === props.elegido;

    bounds.extend(ini);
    if (fin) bounds.extend(fin);

    const color = activo ? '#d97706' : '#0284c7';
    const weight = activo ? 3 : 1.75;
    const opacity = activo ? 1 : 0.78;
    const tooltipLinea = `Lance #${l.nroLance}${l.fecha ? ' · ' + fmtFechaUI(l.fecha) : ''}`;

    if (fin) {
      const linea = L.polyline([ini, fin], { color, weight, opacity });
      linea.bindTooltip(tooltipLinea, { sticky: true });
      linea.on('click', () => emit('elegir', l.id));
      linea.on('dblclick', () => emit('abrir', l.id));
      linea.addTo(capaLances);
      if (activo) linea.bringToFront();
    }

    // Círculo hueco pequeño en el inicio del lance (apenas más ancho que la línea)
    const marcaIni = L.circleMarker(ini, {
      radius: activo ? 4.2 : 3.0,
      color,
      fillColor: '#ffffff',
      fillOpacity: 1,
      weight: activo ? 2 : 1.5,
    });
    const htmlIni = tooltipExtremo(
      l.nroLance,
      'Inicio del lance',
      l.fecha,
      l.horaIni,
      l.gradosLatIni,
      l.minutosLatIniX100,
      l.gradosLonIni,
      l.minutosLonIniX100,
    );
    marcaIni.bindTooltip(htmlIni, { direction: 'top', offset: [0, -4] });
    marcaIni.on('click', () => {
      extremo.value = { lanceId: l.id, cual: 'inicio' };
      emit('elegir', l.id);
    });
    marcaIni.on('dblclick', () => emit('abrir', l.id));
    marcaIni.addTo(capaLances);
    if (activo) marcaIni.bringToFront();

    // Número del lance sobre el punto de inicio
    if (!props.mini) {
      const etiqueta = L.marker(ini, { icon: crearIconoNumero(l.nroLance, color), interactive: false });
      etiqueta.addTo(capaLances);
    }

    // Flecha pequeña en el fin del lance indicando el sentido
    if (fin) {
      const cruzaMedianoche = l.horaIni != null && l.horaFin != null && l.horaFin < l.horaIni;
      const fechaFinEff = l.fechaFin ?? (cruzaMedianoche ? null : l.fecha);
      const angulo = anguloRumbo(ini, fin);
      const marcaFin = L.marker(fin, {
        icon: crearIconoFlecha(color, angulo, activo),
      });
      const htmlFin = tooltipExtremo(
        l.nroLance,
        'Fin del lance',
        fechaFinEff,
        l.horaFin,
        l.gradosLatFin,
        l.minutosLatFinX100,
        l.gradosLonFin,
        l.minutosLonFinX100,
      );
      marcaFin.bindTooltip(htmlFin, { direction: 'top', offset: [0, -4] });
      marcaFin.on('click', () => {
        extremo.value = { lanceId: l.id, cual: 'fin' };
        emit('elegir', l.id);
      });
      marcaFin.on('dblclick', () => emit('abrir', l.id));
      marcaFin.addTo(capaLances);
    }
  }

  if ((encuadrar || !encuadradoInicial) && bounds.isValid()) {
    map.fitBounds(bounds, { padding: [24, 24], maxZoom: props.mini ? 10 : 12 });
    encuadradoInicial = true;
  }
}

function onMapReady(m: L.Map) {
  map = m;
  mapa.value = m;
  capaLances = L.layerGroup().addTo(map);
  redibujar(true);
}

watch(
  () => props.lances,
  () => {
    redibujar(props.mini);
  },
  { deep: false },
);

watch(
  () => props.elegido,
  () => {
    redibujar(false);
    if (!map || !props.elegido) return;
    const l = (props.lances ?? []).find((x) => x.id === props.elegido);
    if (!l) return;
    const ini = aLatLng(l.gradosLatIni, l.minutosLatIniX100, l.gradosLonIni, l.minutosLonIniX100);
    if (ini && !map.getBounds().contains(ini)) {
      map.panTo(ini, { animate: true });
    }
  },
);

onMounted(() => {
  if (contenedor.value) {
    resizeObserver = new ResizeObserver(() => {
      map?.invalidateSize({ pan: false });
    });
    resizeObserver.observe(contenedor.value);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
});
</script>
