<template>
  <div ref="raiz">
    <Ventana
      :titulo="titulo"
      :es-alta="!ctx.lance"
      :aviso="aviso"
      :ocupado="ocupado"
      :solo-lectura="!esPropietario"
      ancho="max-w-7xl"
      @guardar="guardar"
      @cancelar="cancelar"
    >
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <div class="min-w-0 space-y-3">
          <!-- Cabecera en el orden de la planilla, como en OBS 2027 -->
          <div class="compacto space-y-2">
            <fieldset class="min-w-0 space-y-2">
              <legend class="eyebrow mb-1">Lance</legend>
              <div
                class="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 xl:grid-cols-[9.5rem_9.5rem_5rem_5.5rem_5.5rem_minmax(0,1fr)_minmax(0,1fr)]"
              >
                <CampoFecha v-model="f.fecha" nombre="fecha" etiqueta="Fecha" :error="errores.fecha" @editado="cambio('fecha')" />
                <CampoFecha v-model="f.fechaFin" nombre="fechaFin" etiqueta="Fecha de fin" :error="errores.fechaFin" @editado="cambio('fechaFin')" />
                <Campo v-model="f.nroLance" nombre="nroLance" etiqueta="Nº de lance" tipo="numero" :maximo="5" :error="errores.nroLance" :aviso="avisos.nroLance" @editado="cambio('nroLance')" />
                <Campo v-model="f.horaIni" nombre="horaIni" etiqueta="Hora inicial" tipo="hora" :maximo="5" :error="errores.horaIni" ayuda="Red estabilizada" @editado="cambio('horaIni')" />
                <Campo v-model="f.horaFin" nombre="horaFin" etiqueta="Hora final" tipo="hora" :maximo="5" :error="errores.horaFin" :aviso="avisos.horaFin" ayuda="Inicio de la virada" @editado="cambio('horaFin')" />
                <CampoOpciones v-model="f.estadoTiempoCodigo" nombre="estadoTiempoCodigo" etiqueta="Tiempo" :opciones="opcionesTiempo" @editado="cambio('estadoTiempoCodigo')" />
                <CampoOpciones v-model="f.estadoMarCodigo" nombre="estadoMarCodigo" etiqueta="Mar (Beaufort)" :opciones="OPCIONES_MAR" @editado="cambio('estadoMarCodigo')" />
              </div>
              <div class="grid grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-4">
                <CampoCoordenada v-model="f.latIni" nombre="latIni" etiqueta="Latitud inicial" hemisferio="S" :error="errores.latIni" @editado="cambio('latIni')" />
                <CampoCoordenada v-model="f.lonIni" nombre="lonIni" etiqueta="Longitud inicial" hemisferio="O" :error="errores.lonIni" @editado="cambio('lonIni')" />
                <CampoCoordenada v-model="f.latFin" nombre="latFin" etiqueta="Latitud final" hemisferio="S" :error="errores.latFin" @editado="cambio('latFin')" />
                <CampoCoordenada v-model="f.lonFin" nombre="lonFin" etiqueta="Longitud final" hemisferio="O" :error="errores.lonFin" @editado="cambio('lonFin')" />
              </div>
            </fieldset>

            <fieldset class="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 xl:grid-cols-[repeat(7,minmax(0,1fr))_11rem]">
              <legend class="eyebrow mb-1">Profundidad, viento, temperatura y presión</legend>
              <Campo v-model="f.profundidadIniX10" nombre="profundidadIniX10" etiqueta="Prof. inicial" tipo="numero" sufijo="m" :maximo="6" :decimales="1" :error="errores.profundidadIniX10" @editado="cambio('profundidadIniX10')" />
              <Campo v-model="f.profundidadFinX10" nombre="profundidadFinX10" etiqueta="Prof. final" tipo="numero" sufijo="m" :maximo="6" :decimales="1" :error="errores.profundidadFinX10" :aviso="avisos.profundidadFinX10" @editado="cambio('profundidadFinX10')" />
              <Campo v-model="f.vientoDireccion" nombre="vientoDireccion" etiqueta="Dir. viento" tipo="numero" sufijo="°" :maximo="3" :error="errores.vientoDireccion" @editado="cambio('vientoDireccion')" />
              <Campo v-model="f.vientoVelocidadX10" nombre="vientoVelocidadX10" etiqueta="Viento" tipo="numero" sufijo="kn" :maximo="5" :decimales="1" :error="errores.vientoVelocidadX10" :aviso="avisos.vientoVelocidadX10" @editado="cambio('vientoVelocidadX10')" />
              <Campo v-model="f.temperaturaAireX10" nombre="temperaturaAireX10" etiqueta="T. aire" tipo="numero" sufijo="°C" :maximo="5" :decimales="1" :error="errores.temperaturaAireX10" :aviso="avisos.temperaturaAireX10" @editado="cambio('temperaturaAireX10')" />
              <Campo v-model="f.temperaturaSuperficieX10" nombre="temperaturaSuperficieX10" etiqueta="T. superficie" tipo="numero" sufijo="°C" :maximo="5" :decimales="1" :error="errores.temperaturaSuperficieX10" :aviso="avisos.temperaturaSuperficieX10" @editado="cambio('temperaturaSuperficieX10')" />
              <Campo v-model="f.temperaturaFondoX10" nombre="temperaturaFondoX10" etiqueta="T. fondo" tipo="numero" sufijo="°C" :maximo="5" :decimales="1" :error="errores.temperaturaFondoX10" :aviso="avisos.temperaturaFondoX10" @editado="cambio('temperaturaFondoX10')" />
              <Campo v-model="f.presion" nombre="presion" etiqueta="Presión" tipo="numero" sufijo="hPa" :maximo="6" :decimales="1" :error="errores.presion" :aviso="avisos.presion" @editado="cambio('presion')" />
            </fieldset>

            <div class="flex flex-wrap items-start gap-3">
              <Campo v-model="f.capturaTotal" class="w-52" nombre="capturaTotalG" etiqueta="Total pozo / bolsa" tipo="numero" sufijo="kg" :maximo="10" :decimales="2" :error="errores.capturaTotalG" :aviso="avisos.capturaTotalG" @editado="cambio('capturaTotalG')" />
              <button
                v-if="sumaDelDetalle && esPropietario"
                type="button"
                class="btn-secondary btn-dense mt-5 text-xs"
                data-usar-suma-detalle
                title="Pone como total del lance la suma de las capturas por especie"
                @click="usarSumaDelDetalle"
              >
                <CornerLeftUp class="size-3.5" aria-hidden="true" />Usar la suma del detalle ({{ sumaDelDetalle }} kg)
              </button>
            </div>

            <fieldset class="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 xl:grid-cols-9">
              <legend class="eyebrow mb-1">Arrastre</legend>
              <Campo v-model="f.velocidadX10" nombre="velocidadX10" etiqueta="Velocidad" tipo="numero" sufijo="kn" :maximo="4" :decimales="1" :error="errores.velocidadX10" :aviso="avisos.velocidadX10" @editado="cambio('velocidadX10')" />
              <Campo v-model="f.rumboGrados" nombre="rumboGrados" etiqueta="Rumbo" tipo="numero" sufijo="°" :maximo="3" :error="errores.rumboGrados" :aviso="avisos.rumboGrados" @editado="cambio('rumboGrados')" />
              <CampoOpciones v-model="f.redId" class="col-span-2" nombre="redId" etiqueta="Red" :opciones="opcionesRed" :error="errores.redId" @editado="cambio('redId')" />
              <CampoOpciones v-if="arteObs(arteDelLance(f.redId)) === ARTE_TANGONES" v-model="f.numeroRedes" nombre="numeroRedes" etiqueta="Nº de redes" :error="errores.numeroRedes" :opciones="NUMERO_REDES" @editado="cambio('numeroRedes')" />
              <div v-else class="hidden xl:block" />
              <Campo v-model="f.cableFiladoM" nombre="cableFiladoM" etiqueta="Cable" tipo="numero" sufijo="m" :maximo="5" :error="errores.cableFiladoM" :aviso="avisos.cableFiladoM" @editado="cambio('cableFiladoM')" />
              <Campo v-model="f.aberturaVerticalX10" nombre="aberturaVerticalX10" etiqueta="Abert. vertical" tipo="numero" sufijo="m" :maximo="5" :decimales="1" :error="errores.aberturaVerticalX10" ayuda="La de la red; si el buque la midió, la del lance" @editado="cambio('aberturaVerticalX10')" />
              <Campo v-model="f.distanciaAlasX10" nombre="distanciaAlasX10" etiqueta="Entre alas" tipo="numero" sufijo="m" :maximo="6" :decimales="1" :error="errores.distanciaAlasX10" @editado="cambio('distanciaAlasX10')" />
              <Campo v-model="f.distanciaPortonesX10" nombre="distanciaPortonesX10" etiqueta="Entre portones" tipo="numero" sufijo="m" :maximo="6" :decimales="1" :error="errores.distanciaPortonesX10" @editado="cambio('distanciaPortonesX10')" />
              <Campo v-model="f.profundidadArteX10" nombre="profundidadArteX10" etiqueta="Prof. del arte" tipo="numero" sufijo="m" :tabulacion="arteObs(arteDelLance(f.redId)) === ARTE_FONDO ? -1 : undefined" :maximo="6" :decimales="1" :error="errores.profundidadArteX10" :aviso="avisos.profundidadArteX10" @editado="cambio('profundidadArteX10')" />
              <label class="flex items-end gap-2 pb-2 text-sm text-text">
                <input v-model="f.espantapajaros" type="checkbox" class="size-4" data-campo="espantapajaros" @change="cambio('espantapajaros')" />
                <span>Espantapájaros</span>
              </label>
              <p class="col-span-full text-xs text-text-muted" data-ficha-red>
                <template v-if="fichaRed.length">
                  <span v-for="([rotulo, valor], i) in fichaRed" :key="rotulo">
                    <template v-if="i"> · </template>{{ rotulo }} <span class="font-mono text-text">{{ valor }}</span>
                  </span>
                </template>
                <template v-else-if="!redes.length">La marea no tiene redes cargadas.</template>
                <template v-else>Elija la red para tener sus mallas y medidas.</template>
              </p>
            </fieldset>
          </div>

          <fieldset class="min-w-0">
            <legend class="eyebrow mb-1">Captura</legend>
            <div class="mb-2 flex flex-wrap items-start gap-8">
              <dl class="flex gap-8" data-totales-captura>
                <div>
                  <dt class="field-label">Descarte total</dt>
                  <dd class="font-mono text-lg leading-9 text-text" data-total="descarte">{{ calculos.descarte || '0' }} <span class="text-sm text-text-muted">kg</span></dd>
                </div>
                <div title="Suma de lo cargado como «kg muestra»">
                  <dt class="field-label">Muestra total</dt>
                  <dd class="font-mono text-lg leading-9 text-text" data-total="muestra">{{ calculos.muestra || '0' }} <span class="text-sm text-text-muted">kg</span></dd>
                </div>
              </dl>
              <label class="ml-auto flex items-center gap-2 text-sm text-text" title="Desmarcar si los datos salen de los registros del buque">
                <input v-model="f.presenciado" type="checkbox" class="size-4" data-campo="presenciado" @change="cambio('presenciado')" />
                <span>Presenciado</span>
              </label>
            </div>
            <div class="overflow-x-auto">
              <GrillaCaptura
                v-model="f.capturas"
                class="min-w-[46rem]"
                :especies="catalogos.especies"
                :marea-id="lote.mareaId"
                :captura-total-g="calculos.capturaTotalG"
                :frecuentes="frecuentes"
                :error="errores.capturas ?? Object.entries(errores).find(([c]) => /^(especie|dato|metodo-captura|metodo-descarte)-/.test(c))?.[1]"
                :aviso="avisos.capturas"
                @editado="cambio('capturas')"
              />
            </div>
          </fieldset>

          <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Comentarios" tipo="area" :maximo="500" @editado="cambio('comentarios')" />
        </div>

        <aside class="flex flex-col self-start rounded-lg bg-surface-muted/60 p-4 text-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-11rem)]" aria-label="Cálculos y validación del lance">
          <p class="eyebrow mb-3">Cálculos</p>
          <dl class="space-y-1.5 text-text">
            <div><dt class="field-label">Duración</dt><dd class="font-mono">{{ calculos.duracion }}</dd></div>
            <div><dt class="field-label">Distancia (velocidad × tiempo)</dt><dd class="font-mono">{{ calculos.porVelocidad }}</dd></div>
            <div><dt class="field-label">Distancia (entre posiciones)</dt><dd class="font-mono">{{ calculos.porPosiciones }}</dd></div>
            <div><dt class="field-label">Velocidad entre posiciones</dt><dd class="font-mono">{{ calculos.velocidadImplicita }}</dd></div>
            <div><dt class="field-label">Rumbo entre posiciones</dt><dd class="font-mono">{{ calculos.rumbo }}</dd></div>
          </dl>
          <div class="mt-3 h-44 shrink-0 overflow-hidden rounded-lg" data-minimapa>
            <MapaLances :lances="lancesDelMinimapa" :elegido="idLance" mini />
          </div>
          <div class="mt-3 flex min-h-0 flex-1 flex-col border-t border-border pt-3">
            <PanelValidacion :hallazgos="hallazgos" registro="el lance" @ir="irAlCampo" />
          </div>
        </aside>
      </div>
    </Ventana>
  </div>
</template>

<script setup lang="ts">
// Lance de arrastre, con la misma disposición, teclado y validaciones que el formulario de OBS 2027.
import { computed, onMounted, ref, watch } from 'vue';
import { CornerLeftUp } from 'lucide-vue-next';
import { toast } from 'vue-sonner';
import {
  ARTE_FONDO,
  ARTE_TANGONES,
  calcularCapturas,
  distanciaArrastre,
  duracionMinutos,
  posicionFinal,
  posicionInicial,
  proponerFechaFin,
  rumbo,
  validarArrastre,
  validarCapturas,
  validarEspeciesRepetidas,
  validarFechaEnEtapa,
  validarLance,
  validarNumeroRedes,
  validarRedDelLance,
  velocidadNudos,
  type DatoCaptura,
  type Hallazgo,
} from '../../domain';
import { ambienteDelAnterior, OPCIONES_MAR, opcionesDeEstado, seguirAmbiente } from '../../obs-ui/ambiente';
import Campo from '../../obs-ui/Campo.vue';
import CampoCoordenada from '../../obs-ui/CampoCoordenada.vue';
import CampoFecha from '../../obs-ui/CampoFecha.vue';
import CampoOpciones from '../../obs-ui/CampoOpciones.vue';
import { confirmar } from '../../obs-ui/dialogos';
import { hoy } from '../../obs-ui/formato';
import { useFormulario, type Invalido } from '../../obs-ui/formulario';
import GrillaCaptura from '../../obs-ui/GrillaCaptura.vue';
import {
  datosDe,
  hora,
  leerCoordenada,
  numero,
  textoCoordenada,
  textoEntero,
  textoEscalado,
  textoHora,
  textoKg,
  type FilaCaptura,
} from '../../obs-ui/lance';
import PanelValidacion from '../../obs-ui/PanelValidacion.vue';
import Ventana from '../../obs-ui/Ventana.vue';
import datosMareaService from '../../services/datos-marea.service';
import { fmtFecha } from '../../types/correccion.types';
import MapaLances from './MapaLances.vue';

const props = defineProps<{
  lote: any;
  catalogos: any;
  lance: any | null;
  esPropietario: boolean;
  /** Campo del hallazgo desde el que se llegó (nombre del dato) y el registro que lo tiene. */
  campoInicial?: string | null;
  registroInicial?: string | null;
}>();

const emit = defineEmits<{
  (e: 'cerrar'): void;
  (e: 'actualizado'): void;
}>();

/** Un lance con las fechas como texto, sus datos de arrastre y sus capturas. */
function armarLance(l: any) {
  return {
    ...l,
    fecha: fmtFecha(l.fecha),
    fechaFin: fmtFecha(l.fechaFin) || null,
    arrastre: (props.lote.lancesArrastre ?? []).find((a: any) => a.lanceId === l.id) ?? {},
    capturas: (props.lote.capturas ?? []).filter((c: any) => c.lanceId === l.id),
  };
}

const lances = (props.lote.lances ?? []).map(armarLance).sort((a: any, b: any) => a.nroLance - b.nroLance);

function contextoDe(lance: any | null) {
  const otros = lances.filter((l: any) => l.id !== lance?.id);
  return {
    lance,
    nroLance: (lances.at(-1)?.nroLance ?? 0) + 1,
    anterior: (lance ? otros.filter((l: any) => l.nroLance < lance.nroLance).at(-1) : otros.at(-1)) ?? null,
    otrosNumeros: otros.map((l: any) => Number(l.nroLance)),
  };
}

/** Cambia con el alta continua: el lance recién guardado pasa a ser el anterior. */
let ctx = contextoDe(props.lance ? (lances.find((l: any) => l.id === props.lance.id) ?? null) : null);

const redes: any[] = props.lote.redes ?? [];
const redDe = (id: string | null) => redes.find((r) => r.id === id);
const artesMarea: string[] = (props.lote.artes ?? []).map((a: any) => a.arteId);
const etapas = (props.lote.etapas ?? []).map((e: any) => ({
  ...e,
  fechaZarpada: fmtFecha(e.fechaZarpada),
  fechaArribo: fmtFecha(e.fechaArribo) || null,
}));

const especie = (id: string) => props.catalogos.especies.find((e: any) => e.id === id);
const nombreEspecie = (id: string) => especie(id)?.nombreVulgar;
const codigoEspecie = (id: string) => especie(id)?.codigoInidep;

const frecuentes = (() => {
  const conteo = new Map<string, number>();
  for (const c of props.lote.capturas ?? []) if (c.especieId) conteo.set(c.especieId, (conteo.get(c.especieId) ?? 0) + 1);
  return [...conteo.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
})();

const opcionesTiempo = opcionesDeEstado(props.catalogos.estadosTiempo ?? []);
const NUMERO_REDES: { valor: number | null; texto: string }[] = [
  { valor: null, texto: '—' },
  { valor: 1, texto: '1 red' },
  { valor: 2, texto: '2 redes' },
];

/** Las reglas conocen las artes por su clave de OBS 2027; el lote las guarda con la de SIGMA. */
const arteObs = (id: string | null): string | null => props.catalogos.artes.find((a: any) => a.id === id)?.obsUuid ?? id;

/** El arte del lance sale de su red. Sin red: el único de la marea, o el que ya tenía el lance. */
const arteDelLance = (redId: string | null): string | null =>
  redDe(redId)?.arteId ?? (artesMarea.length === 1 ? artesMarea[0]! : (ctx.lance?.arteId ?? null));

function inicial() {
  const l = ctx.lance;
  const a = ctx.anterior;
  const red = (l ?? a)?.arrastre;
  const redId: string | null = red?.redId ?? null;
  const fecha: string = l?.fecha ?? a?.fechaFin ?? a?.fecha ?? '';
  const amb = l ? null : ambienteDelAnterior(a, fecha);
  return {
    nroLance: String(l?.nroLance ?? ctx.nroLance),
    presenciado: (l?.presenciado ?? true) as boolean,
    fecha,
    horaIni: textoHora(l?.horaIni ?? null),
    fechaFin: l ? (l.fechaFin ?? '') : fecha,
    horaFin: textoHora(l?.horaFin ?? null),
    latIni: textoCoordenada(l?.gradosLatIni ?? null, l?.minutosLatIniX100 ?? null),
    lonIni: textoCoordenada(l?.gradosLonIni ?? null, l?.minutosLonIniX100 ?? null),
    latFin: textoCoordenada(l?.gradosLatFin ?? null, l?.minutosLatFinX100 ?? null),
    lonFin: textoCoordenada(l?.gradosLonFin ?? null, l?.minutosLonFinX100 ?? null),
    profundidadIniX10: textoEscalado(l?.profundidadIniX10, 1),
    profundidadFinX10: textoEscalado(l?.profundidadFinX10, 1),
    rumboGrados: textoEntero(l?.rumboGrados),
    estadoTiempoCodigo: amb?.estadoTiempoCodigo ?? textoEntero(l?.estadoTiempoCodigo),
    estadoMarCodigo: amb?.estadoMarCodigo ?? textoEntero(l?.estadoMarCodigo),
    vientoDireccion: textoEntero(l?.vientoDireccion),
    vientoVelocidadX10: textoEscalado(l?.vientoVelocidadX10, 1),
    temperaturaAireX10: amb?.temperaturaAireX10 ?? textoEscalado(l?.temperaturaAireX10, 1),
    temperaturaSuperficieX10: amb?.temperaturaSuperficieX10 ?? textoEscalado(l?.temperaturaSuperficieX10, 1),
    temperaturaFondoX10: amb?.temperaturaFondoX10 ?? textoEscalado(l?.temperaturaFondoX10, 1),
    presion: amb?.presion ?? textoEscalado(l?.presionX10, 1),
    capturaTotal: l?.capturaTotalG == null ? '' : textoEscalado(Math.round(l.capturaTotalG / 10), 2),
    comentarios: (l?.comentarios ?? '') as string,
    redId,
    numeroRedes: (red?.numeroRedes ?? null) as number | null,
    velocidadX10: textoEscalado(red?.velocidadX10, 1),
    cableFiladoM: textoEntero(red?.cableFiladoM),
    aberturaVerticalX10: textoEscalado(l ? l.arrastre.aberturaVerticalX10 : redDe(redId)?.aberturaVerticalX10, 1),
    distanciaAlasX10: textoEscalado(l ? l.arrastre.distanciaAlasX10 : redDe(redId)?.distanciaAlasX10, 1),
    distanciaPortonesX10: textoEscalado(l ? l.arrastre.distanciaPortonesX10 : redDe(redId)?.distanciaPortonesX10, 1),
    profundidadArteX10: textoEscalado(red?.profundidadArteX10, 1),
    espantapajaros: (red?.espantapajaros ?? false) as boolean,
    capturas: (l?.capturas ?? []).map(
      (c: any): FilaCaptura => ({
        id: c.id,
        especieId: c.especieId,
        tipoDatoCaptura: c.tipoDatoCaptura,
        dato: textoEscalado(c.datoCapturaX100, 2),
        tipoDatoDescarte: c.tipoDatoDescarte,
        descarte: textoEscalado(c.datoDescarteX100, 2),
        individuos: textoEntero(c.piezas),
      }),
    ) as FilaCaptura[],
  };
}
type Valores = ReturnType<typeof inicial>;

const ENTEROS = ['rumboGrados', 'estadoTiempoCodigo', 'estadoMarCodigo', 'vientoDireccion'] as const;
const DECIMALES = [
  'profundidadIniX10',
  'profundidadFinX10',
  'vientoVelocidadX10',
  'temperaturaAireX10',
  'temperaturaSuperficieX10',
  'temperaturaFondoX10',
] as const;
const MEDIDAS_DE_RED = ['aberturaVerticalX10', 'distanciaAlasX10', 'distanciaPortonesX10'] as const;
const RED_DECIMALES = ['velocidadX10', ...MEDIDAS_DE_RED, 'profundidadArteX10'] as const;

/** Del formulario a los datos del lance, con los campos que no se pudieron leer. */
function leer(f: Valores) {
  const invalidos: Invalido[] = [];
  const num = (campo: string, texto: string, decimales = 0) => {
    const v = numero(texto, decimales);
    if (v !== null && Number.isNaN(v)) {
      invalidos.push({
        campo,
        mensaje: decimales ? `Número no válido (hasta ${decimales} decimal${decimales > 1 ? 'es' : ''})` : 'Número entero no válido',
      });
      return null;
    }
    return v;
  };
  const hr = (campo: 'horaIni' | 'horaFin') => {
    const v = hora(f[campo]);
    if (v !== null && Number.isNaN(v)) {
      invalidos.push({ campo, mensaje: 'La hora no es válida (HH:MM)' });
      return null;
    }
    return v;
  };
  const coord = (campo: 'latIni' | 'lonIni' | 'latFin' | 'lonFin') => {
    const v = leerCoordenada(f[campo]);
    if (v === 'incompleta') {
      invalidos.push({ campo, mensaje: 'Coordenada incompleta' });
      return null;
    }
    return v;
  };
  const latIni = coord('latIni');
  const lonIni = coord('lonIni');
  const latFin = coord('latFin');
  const lonFin = coord('lonFin');
  const presionX10 = num('presion', f.presion, 1);
  const capturaKgX100 = num('capturaTotalG', f.capturaTotal, 2);
  const nro = num('nroLance', f.nroLance);

  const comunes = Object.fromEntries([
    ...ENTEROS.map((c) => [c, num(c, f[c])]),
    ...DECIMALES.map((c) => [c, num(c, f[c], 1)]),
  ]) as Record<(typeof ENTEROS)[number] | (typeof DECIMALES)[number], number | null>;
  if (comunes.rumboGrados != null && comunes.rumboGrados > 359) {
    invalidos.push({ campo: 'rumboGrados', mensaje: 'El rumbo va de 0 a 359 grados' });
  }
  const red = Object.fromEntries([
    ['cableFiladoM', num('cableFiladoM', f.cableFiladoM)],
    ...RED_DECIMALES.map((c) => [c, num(c, f[c], 1)]),
  ]) as Record<'cableFiladoM' | (typeof RED_DECIMALES)[number], number | null>;

  const leidas = datosDe(f.capturas);
  leidas.forEach((c, i) => {
    if (c) return;
    const fila = f.capturas[i]!;
    const nombre = fila.especieId ? nombreEspecie(fila.especieId) : undefined;
    const de = `${nombre} (especie ${i + 1})`;
    if (fila.especieId === '') invalidos.push({ campo: `especie-${i}`, mensaje: `Lo escrito en la especie del renglón ${i + 1} no está en la lista: elija una` });
    else if (!fila.especieId) invalidos.push({ campo: `especie-${i}`, mensaje: `Falta elegir la especie del renglón ${i + 1}` });
    else if (!nombre) invalidos.push({ campo: `especie-${i}`, mensaje: `La especie del renglón ${i + 1} no está en la lista` });
    else if (!fila.dato.trim()) invalidos.push({ campo: `dato-${i}`, mensaje: `Falta el dato de captura de ${de}` });
    else if (fila.tipoDatoCaptura === null) invalidos.push({ campo: `metodo-captura-${i}`, mensaje: `Falta elegir el método de captura de ${de}` });
    else if (fila.tipoDatoDescarte === null) invalidos.push({ campo: `metodo-descarte-${i}`, mensaje: `Falta elegir el método de descarte de ${de}` });
    else if (Number.isNaN(numero(fila.individuos, 0))) invalidos.push({ campo: `individuos-${i}`, mensaje: `El número de individuos de ${de} debe ser un entero` });
    else invalidos.push({ campo: `dato-${i}`, mensaje: `El dato de captura o el descarte de ${de} no es un número válido` });
  });
  const capturas = leidas.flatMap((c, i) => (c ? [{ ...c, id: f.capturas[i]!.id }] : []));

  // Si el total no se tocó, vuelve tal como estaba (puede traer gramos que el campo no muestra)
  const original = ctx.lance?.capturaTotalG;
  const sinTocar = original != null && capturaKgX100 === Math.round(original / 10);
  const capturaTotalG = sinTocar ? original : capturaKgX100 === null ? null : capturaKgX100 * 10;

  return {
    invalidos,
    capturas: capturas as (DatoCaptura & { id?: string })[],
    lance: {
      nroLance: nro ?? 0,
      arteId: arteDelLance(f.redId),
      presenciado: f.presenciado,
      fecha: f.fecha,
      horaIni: hr('horaIni'),
      fechaFin: f.fechaFin || null,
      horaFin: hr('horaFin'),
      gradosLatIni: latIni?.grados ?? null,
      minutosLatIniX100: latIni?.minutosX100 ?? null,
      gradosLonIni: lonIni?.grados ?? null,
      minutosLonIniX100: lonIni?.minutosX100 ?? null,
      gradosLatFin: latFin?.grados ?? null,
      minutosLatFinX100: latFin?.minutosX100 ?? null,
      gradosLonFin: lonFin?.grados ?? null,
      minutosLonFinX100: lonFin?.minutosX100 ?? null,
      ...comunes,
      presionX10,
      capturaTotalG,
      comentarios: f.comentarios.trim() || null,
    },
    arrastre: {
      redId: f.redId,
      ...red,
      numeroRedes: arteObs(arteDelLance(f.redId)) === ARTE_TANGONES ? f.numeroRedes : null,
      espantapajaros: f.espantapajaros,
    },
  };
}
type Leido = ReturnType<typeof leer>;

/** Dónde se marca cada hallazgo en el formulario. */
const CAMPO: Record<string, string> = {
  posicionInicial: 'latIni',
  posicionFinal: 'latFin',
  gradosLatIni: 'latIni',
  minutosLatIniX100: 'latIni',
  gradosLonIni: 'lonIni',
  minutosLonIniX100: 'lonIni',
  gradosLatFin: 'latFin',
  minutosLatFinX100: 'latFin',
  gradosLonFin: 'lonFin',
  minutosLonFinX100: 'lonFin',
  presionX10: 'presion',
  especieId: 'capturas',
  datoDescarteX100: 'capturas',
  tipoDatoDescarte: 'capturas',
  descarteTotalG: 'capturas',
  arteId: 'redId',
};
const campoDe = (h: { campo?: string }) => (h.campo ? (CAMPO[h.campo] ?? h.campo) : 'capturas');

function revisar(d: Leido): Hallazgo[] {
  const { lance } = d;
  const etapa = lance.fecha ? etapas.find((e: any) => !validarFechaEnEtapa(lance.fecha, e).length) : undefined;
  const filas = f.capturas.flatMap((c, i) => (c.especieId ? [{ id: c.especieId, renglon: i + 1 }] : []));
  return [
    ...(lance.fecha && !etapa
      ? [{ codigo: 'BR-MAR-008', nivel: 'error' as const, mensaje: 'La fecha no cae dentro de ninguna etapa de la marea', campo: 'fecha' }]
      : []),
    ...validarLance(lance, {
      otrosNumeros: ctx.otrosNumeros,
      anterior: ctx.anterior,
      artesMarea,
      arriboEtapa: etapa?.fechaArribo ?? null,
      hoy: hoy(),
    }).map((h) => (h.codigo === 'BR-LAN-015' && lance.arteId == null ? { ...h, mensaje: 'Elija la red: de ella sale el arte de pesca' } : h)),
    ...validarArrastre(lance, d.arrastre),
    ...validarRedDelLance({ arteId: lance.arteId, redId: d.arrastre.redId }, redes),
    ...validarNumeroRedes(arteObs(lance.arteId), d.arrastre.numeroRedes),
    ...validarCapturas(d.capturas, {
      capturaTotalG: lance.capturaTotalG,
      tipoArte: props.lote.mareaDatos?.tipoArte,
      nombreEspecie,
      codigoEspecie,
      renglones: datosDe(f.capturas).flatMap((c, i) => (c ? [i + 1] : [])),
    }).filter((h) => h.codigo !== 'BR-CAP-002' && !(h.codigo === 'BR-CAP-003' && f.capturas.length > d.capturas.length)),
    ...validarEspeciesRepetidas(
      filas.map((x) => x.id),
      { nombreEspecie, renglones: filas.map((x) => x.renglon) },
    ),
  ];
}

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !ctx.lance,
  foco: () => (ctx.lance ? 'horaIni' : 'fecha'),
  preparar: (f) => {
    const d = leer(f);
    const problemas = [
      ...d.invalidos,
      ...revisar(d)
        .filter((h) => h.nivel === 'error')
        .map((h) => ({ campo: campoDe(h), mensaje: h.mensaje })),
    ];
    const actual = ctx.lance;
    return {
      problemas,
      guardar: async () => {
        await datosMareaService.guardar(props.lote.id, 'imp_lances', {
          id: actual?.id,
          datos: {
            ...d.lance,
            // La unidad que eligió el observador se conserva; solo se completa si no había presión
            ...(d.lance.presionX10 !== null && !actual?.unidadPresion ? { unidadPresion: 'hPa' } : {}),
            arrastre: d.arrastre,
            capturas: d.capturas,
          },
        });
        toast.success(actual ? 'Lance actualizado.' : 'Lance creado.');
        if (!actual) {
          const nuevo = { ...d.lance, id: `nuevo-${d.lance.nroLance}`, arrastre: d.arrastre, capturas: d.capturas };
          lances.push(nuevo);
          ctx = { ...contextoDe(null), anterior: nuevo };
        }
        emit('actualizado');
      },
    };
  },
  confirmarAntes: async (f) => {
    const advertencias = revisar(leer(f)).filter((h) => h.nivel === 'advertencia');
    if (!advertencias.length) return null;
    const lista = advertencias.map((h) => `• ${h.mensaje}`).join('\n');
    const si = await confirmar(`${lista}\n\n¿Guardar igual? El lance quedará señalado.`, {
      titulo: 'Datos incoherentes',
      aceptar: 'Guardar igual',
      cancelar: 'Revisar',
      porDefecto: 'cancelar',
    });
    return si ? null : campoDe(advertencias[0]!);
  },
  continuo: 'Lance guardado.',
  cerrar: () => emit('cerrar'),
});

// En un alta, al cambiar la fecha se ajusta lo propuesto del lance anterior
watch(
  () => f.fecha,
  (nueva, vieja) => {
    if (ctx.lance) return;
    seguirAmbiente(f, ambienteDelAnterior(ctx.anterior, vieja), ambienteDelAnterior(ctx.anterior, nueva));
  },
);

const hallazgos = computed(() => {
  const d = leer(f);
  return [
    ...d.invalidos.map((i) => ({ nivel: 'error' as const, mensaje: i.mensaje, campo: i.campo })),
    ...revisar(d).map((h) => ({ nivel: h.nivel, mensaje: h.mensaje, campo: campoDe(h) })),
  ].sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'error' ? -1 : 1));
});

/** Las advertencias, en vivo, en el campo al que se refieren. */
const avisos = computed(() => {
  const porCampo: Record<string, string> = {};
  for (const h of hallazgos.value) if (h.nivel === 'advertencia') porCampo[h.campo] ??= h.mensaje;
  return porCampo;
});

/** Del panel (o de la lista de validación) al campo. */
function irAlCampo(campo: string) {
  const buscar = (nombre: string) => document.querySelector<HTMLElement>(`[role=dialog] [data-campo="${nombre}"]`);
  const destino = buscar(campo) ?? buscar('capturaTotalG');
  destino?.scrollIntoView({ block: 'center' });
  destino?.focus();
}

// La fecha de fin se propone sola hasta que se cambie
const fechaFinTocada = ref(!!ctx.lance?.fechaFin);
function proponerFin() {
  if (fechaFinTocada.value) return;
  const ini = hora(f.horaIni);
  const fin = hora(f.horaFin);
  const horas = ini !== null && fin !== null && !Number.isNaN(ini) && !Number.isNaN(fin);
  f.fechaFin = f.fecha && horas ? proponerFechaFin(f.fecha, ini, fin) : f.fecha;
}
function cambio(campo: string) {
  editado(campo);
  if (campo === 'fechaFin') fechaFinTocada.value = !!f.fechaFin;
  if (['fecha', 'horaIni', 'horaFin'].includes(campo)) proponerFin();
}

const nombreArte = (id: string) => props.catalogos.artes.find((a: any) => a.id === id)?.nombre ?? '';
const variasArtes = new Set(redes.map((r) => r.arteId)).size > 1;
const opcionesRed = [
  { valor: null as string | null, texto: '—' },
  ...[...redes]
    .sort((a, b) => String(a.arteId).localeCompare(String(b.arteId)) || String(a.nombre).localeCompare(String(b.nombre)))
    .map((r) => ({ valor: r.id as string | null, texto: variasArtes ? `${r.nombre} · ${nombreArte(r.arteId)}` : r.nombre })),
];

// Las medidas de la red siguen a la red mientras no se haya escrito una propia del lance
watch(
  () => f.redId,
  (nueva, vieja) => {
    for (const campo of MEDIDAS_DE_RED) {
      if (!f[campo] || f[campo] === textoEscalado(redDe(vieja ?? null)?.[campo], 1)) f[campo] = textoEscalado(redDe(nueva)?.[campo], 1);
    }
  },
);

/** Mallas y medidas de la red elegida, para tenerlas a la vista. */
const fichaRed = computed(() => {
  const r = redDe(f.redId);
  if (!r) return [];
  const m = (v: number | null) => (v == null ? '—' : `${v} mm`);
  const d = (v: number | null) => (v == null ? '—' : `${textoEscalado(v, 1)} m`);
  return [
    ['Arte', nombreArte(r.arteId)],
    ['Copo', m(r.mallaCopoMm)],
    ['Alas', m(r.mallaAlasMm)],
    ['Sobrecopo', r.sobrecopo ? m(r.mallaSobrecopoMm) : 'no'],
    ['Calcetín', r.calcetin ? 'sí' : 'no'],
    ['Selectividad', r.selectividad ? 'sí' : 'no'],
    ['Entre alas', d(r.distanciaAlasX10)],
    ['Entre portones', d(r.distanciaPortonesX10)],
    ['Relinga sup.', d(r.relingaSuperiorX10)],
  ] as [string, string][];
});

const calculos = computed(() => {
  const d = leer(f);
  const l = d.lance;
  const duracion = duracionMinutos(l);
  const ini = posicionInicial(l);
  const fin = posicionFinal(l);
  const porVelocidad = distanciaArrastre('velocidad', l, d.arrastre);
  const porPosiciones = distanciaArrastre('posiciones', l, d.arrastre);
  const captura = calcularCapturas(d.capturas, l.capturaTotalG);
  return {
    duracion: duracion === null || duracion < 0 ? '—' : `${Math.floor(duracion / 60)} h ${String(duracion % 60).padStart(2, '0')} min`,
    porVelocidad: porVelocidad === null ? '—' : `${porVelocidad.toFixed(2).replace('.', ',')} mn`,
    porPosiciones: porPosiciones === null ? '—' : `${porPosiciones.toFixed(2).replace('.', ',')} mn`,
    velocidadImplicita:
      ini && fin && duracion && duracion > 0 ? `${(velocidadNudos(ini, fin, duracion) ?? 0).toFixed(1).replace('.', ',')} kn` : '—',
    rumbo: ini && fin && porPosiciones ? `${rumbo(ini, fin)}°` : '—',
    capturaTotalG: l.capturaTotalG,
    capturaEspecies: captura.capturaG,
    descarte: textoKg(captura.descarteG),
    muestra: textoKg(captura.items.reduce((s, i) => s + i.muestraG, 0)),
  };
});

/** Lo que suman las especies, si no coincide con el total escrito. */
const sumaDelDetalle = computed(() => {
  const suma = calculos.value.capturaEspecies;
  if (!avisos.value.capturaTotalG?.includes('no coincide') || suma == null) return '';
  return textoEscalado(Math.round(suma / 10), 2);
});
function usarSumaDelDetalle() {
  if (!sumaDelDetalle.value) return;
  f.capturaTotal = sumaDelDetalle.value;
  cambio('capturaTotalG');
}

const titulo = computed(() => `Lance ${f.nroLance || ''}`);

const idLance = computed(() => ctx.lance?.id ?? 'nuevo');
/** Este lance con las posiciones que se están escribiendo, más los otros como referencia. */
const lancesDelMinimapa = computed(() => [
  ...lances.filter((l: any) => l.id !== idLance.value),
  { ...leer(f).lance, id: idLance.value, nroLance: Number(f.nroLance) || 0 },
]);

/** Nombre del campo del formulario donde está el dato señalado por un hallazgo. */
function campoDelHallazgo(campo: string): string {
  const i = f.capturas.findIndex((c) => c.id === props.registroInicial);
  if (i < 0) return campoDe({ campo });
  if (campo.startsWith('tipoDatoDescarte')) return `metodo-descarte-${i}`;
  if (campo.startsWith('datoDescarte') || campo.startsWith('descarte')) return `descarte-${i}`;
  if (campo === 'tipoDatoCaptura') return `metodo-captura-${i}`;
  if (campo === 'piezas') return `individuos-${i}`;
  if (campo === 'especieId') return `especie-${i}`;
  return `dato-${i}`;
}

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) setTimeout(() => irAlCampo(campoDelHallazgo(props.campoInicial!)));
});
</script>
