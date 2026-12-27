<script setup lang="ts">
// Lance de calamar, como en OBS 2027: una noche de poteras, con sus horas, posiciones, ambiente, blocks y otras especies.
// La captura de calamar no se carga: se calcula con los blocks, la muestra biológica y el descarte de producción.
import { computed, onMounted } from 'vue';
import { toast } from 'vue-sonner';
import {
  calcularCapturas,
  capturaCalamarG,
  finDePotera,
  nombreDeBlock,
  pesoMuestraCalamarG,
  sumarDias,
  validarCapturas,
  validarEsfuerzoPotera,
  validarEspeciesRepetidas,
  validarFechaEnEtapa,
  validarLance,
  validarLancesDelDia,
  validarTiemposLance,
  type DatoCaptura,
  type Hallazgo,
} from '../../domain';
import { ambienteDelAnterior, OPCIONES_MAR, opcionesDeEstado } from '../../obs-ui/ambiente';
import { blocksDeLance, clasificacionesDe, illexDe, type ClasificacionBlock } from '../../obs-ui/calamar';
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
  campoInicial?: string | null;
  registroInicial?: string | null;
}>();

const emit = defineEmits<{ (e: 'cerrar'): void; (e: 'actualizado'): void }>();

const illex = illexDe(props.catalogos);
const clasificaciones = computed<ClasificacionBlock[]>(() => clasificacionesDe(props.lote, props.catalogos));
const claveBlock = (b: { mareaProductoId: string; categoria: string }) => `${b.mareaProductoId}|${b.categoria}`;
const productos = computed(() =>
  [...new Map(clasificaciones.value.map((c) => [c.mareaProductoId, c.producto])).entries()].map(([id, nombre]) => ({
    id,
    nombre,
    clases: clasificaciones.value.filter((c) => c.mareaProductoId === id),
  })),
);

/** Un lance con las fechas como texto, sus datos de poteras, sus blocks y sus capturas. */
function armarLance(l: any) {
  const p = (props.lote.lancesPotera ?? []).find((x: any) => x.lanceId === l.id);
  const lance = { ...l, fecha: fmtFecha(l.fecha) };
  return {
    ...lance,
    ...finDePotera(lance, p?.minutosPesca),
    potera: {
      numeroLineas: p?.numeroLineas ?? null,
      minutosPesca: p?.minutosPesca ?? null,
      profundidadLineaX10: p?.profundidadLineaX10 ?? null,
      descarteProduccionG: l.descarteTotalG ?? null,
      blocks: blocksDeLance(props.lote, clasificaciones.value, l.id),
    },
    capturas: (props.lote.capturas ?? []).filter((c: any) => c.lanceId === l.id && c.especieId !== illex),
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
    otrasFechas: otros.map((l: any) => l.fecha as string),
  };
}

/** Cambia con el alta continua: el lance recién guardado pasa a ser el anterior. */
let ctx = contextoDe(props.lance ? (lances.find((l: any) => l.id === props.lance.id) ?? null) : null);

const artesMarea: string[] = (props.lote.artes ?? []).map((a: any) => a.arteId);
const artes = (props.catalogos.artes ?? []).filter((a: any) => artesMarea.includes(a.id));
const opcionesArte = artes.map((a: any) => ({ valor: a.id as string | null, texto: a.nombre as string }));
const etapas = (props.lote.etapas ?? []).map((e: any) => ({ ...e, fechaZarpada: fmtFecha(e.fechaZarpada), fechaArribo: fmtFecha(e.fechaArribo) || null }));
const jornadas: string[] = (props.lote.jornadasSinPesca ?? []).map((j: any) => fmtFecha(j.fecha));

const especie = (id: string) => props.catalogos.especies.find((e: any) => e.id === id);
const nombreEspecie = (id: string) => especie(id)?.nombreVulgar;
const codigoEspecie = (id: string) => especie(id)?.codigoInidep;

const frecuentes = (() => {
  const conteo = new Map<string, number>();
  for (const c of props.lote.capturas ?? []) if (c.especieId && c.especieId !== illex) conteo.set(c.especieId, (conteo.get(c.especieId) ?? 0) + 1);
  return [...conteo.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
})();

const opcionesTiempo = opcionesDeEstado(props.catalogos.estadosTiempo ?? []);

function inicial() {
  const l = ctx.lance;
  const p = l?.potera;
  const a = ctx.anterior;
  const amb = l ? null : ambienteDelAnterior(a, a?.fecha ?? '');
  // Se sale a pescar todas las noches: en un alta se propone el día siguiente al anterior, si cae en una etapa
  const siguiente = !l && a?.fecha ? sumarDias(a.fecha, 1) : '';
  const propuesta = siguiente && etapas.some((e: any) => !validarFechaEnEtapa(siguiente, e).length) ? siguiente : '';
  return {
    nroLance: String(l?.nroLance ?? ctx.nroLance),
    arteId: (l?.arteId ?? a?.arteId ?? artesMarea[0] ?? null) as string | null,
    presenciado: (l?.presenciado ?? true) as boolean,
    fecha: (l?.fecha ?? propuesta) as string,
    horaIni: textoHora((l ? l.horaIni : a?.horaIni) ?? null),
    latIni: textoCoordenada(l?.gradosLatIni ?? null, l?.minutosLatIniX100 ?? null),
    lonIni: textoCoordenada(l?.gradosLonIni ?? null, l?.minutosLonIniX100 ?? null),
    latFin: textoCoordenada(l?.gradosLatFin ?? null, l?.minutosLatFinX100 ?? null),
    lonFin: textoCoordenada(l?.gradosLonFin ?? null, l?.minutosLonFinX100 ?? null),
    // Esfuerzo
    profundidadIniX10: textoEscalado(l?.profundidadIniX10, 1),
    profundidadLineaX10: textoEscalado(p?.profundidadLineaX10, 1),
    numeroLineas: textoEntero(l ? p?.numeroLineas : a?.potera?.numeroLineas),
    minutosPesca: textoHora((l ? p?.minutosPesca : a?.potera?.minutosPesca) ?? null),
    // Ambiente
    estadoTiempoCodigo: amb?.estadoTiempoCodigo ?? textoEntero(l?.estadoTiempoCodigo),
    estadoMarCodigo: amb?.estadoMarCodigo ?? textoEntero(l?.estadoMarCodigo),
    vientoDireccion: textoEntero(l?.vientoDireccion),
    vientoVelocidadX10: textoEscalado(l?.vientoVelocidadX10, 1),
    temperaturaAireX10: amb?.temperaturaAireX10 ?? textoEscalado(l?.temperaturaAireX10, 1),
    temperaturaSuperficieX10: amb?.temperaturaSuperficieX10 ?? textoEscalado(l?.temperaturaSuperficieX10, 1),
    temperaturaFondoX10: amb?.temperaturaFondoX10 ?? textoEscalado(l?.temperaturaFondoX10, 1),
    presion: amb?.presion ?? textoEscalado(l?.presionX10, 1),
    descarteProduccion: textoEscalado(p?.descarteProduccionG, 3),
    comentarios: (l?.comentarios ?? '') as string,
    blocks: Object.fromEntries((p?.blocks ?? []).map((b: any) => [claveBlock(b), textoEntero(b.cajas)])) as Record<string, string>,
    /** Peso del block de cada producto en este lance, si no es el de la marea */
    pesos: Object.fromEntries(
      (p?.blocks ?? []).flatMap((b: any) => (b.pesoBlockG === null ? [] : [[b.mareaProductoId, textoEscalado(b.pesoBlockG, 3)]])),
    ) as Record<string, string>,
    capturas: (l?.capturas ?? []).map(
      (c: any): FilaCaptura => ({
        id: c.id,
        especieId: c.especieId,
        tipoDatoCaptura: 0,
        dato: textoEscalado(c.datoCapturaX100, 2),
        tipoDatoDescarte: 0,
        descarte: textoEscalado(c.datoDescarteX100, 2),
        individuos: textoEntero(c.piezas),
      }),
    ) as FilaCaptura[],
  };
}
type Valores = ReturnType<typeof inicial>;

/** Del formulario a los datos del lance, con los campos que no se pudieron leer. */
function leer(f: Valores) {
  const invalidos: Invalido[] = []
  const num = (campo: keyof Valores, decimales = 0) => {
    const v = numero(f[campo] as string, decimales)
    if (v !== null && Number.isNaN(v)) {
      invalidos.push({ campo, mensaje: decimales ? `Número no válido (hasta ${decimales} decimales)` : 'Número entero no válido' })
      return null
    }
    return v
  }
  const hr = (campo: 'horaIni' | 'minutosPesca') => {
    const v = hora(f[campo])
    if (v !== null && Number.isNaN(v)) {
      invalidos.push({ campo, mensaje: 'La hora no es válida (HH:MM)' })
      return null
    }
    return v
  }
  const coord = (campo: 'latIni' | 'lonIni' | 'latFin' | 'lonFin') => {
    const v = leerCoordenada(f[campo])
    if (v === 'incompleta') {
      invalidos.push({ campo, mensaje: 'Coordenada incompleta' })
      return null
    }
    return v
  }
  const latIni = coord('latIni')
  const lonIni = coord('lonIni')
  const latFin = coord('latFin')
  const lonFin = coord('lonFin')
  const presion = num('presion', 1)
  const horaIni = hr('horaIni')
  const minutosPesca = hr('minutosPesca')

  const completas = datosDe(f.capturas)
  completas.forEach((c, i) => {
    if (c) return
    const fila = f.capturas[i]!
    const nombre = fila.especieId ? nombreEspecie(fila.especieId) : undefined
    if (!nombre) invalidos.push({ campo: `especie-${i}`, mensaje: `Falta elegir la especie del renglón ${i + 1}` })
    else if (!fila.dato.trim()) invalidos.push({ campo: `dato-${i}`, mensaje: `Faltan los kg de ${nombre} (especie ${i + 1})` })
    else invalidos.push({ campo: `dato-${i}`, mensaje: `Los kg, las piezas o el descarte de ${nombre} (especie ${i + 1}) no son un número válido` })
  })
  const capturas = completas.flatMap((c, i) => (c ? [{ ...c, id: f.capturas[i]!.id }] : [])) as (DatoCaptura & { id?: string })[]

  const positivo = (campo: string, texto: string | undefined, decimales: number) => {
    const v = numero(texto ?? '', decimales)
    // Cero blocks es no haber producido de esa clasificación
    if (v === 0 && !decimales) return null
    if (v !== null && !(v > 0)) {
      invalidos.push({ campo, mensaje: decimales ? 'Peso de block no válido' : 'Cantidad de blocks no válida' })
      return null
    }
    return v
  }
  const pesos = Object.fromEntries(Object.entries(f.pesos).map(([id, texto]) => [id, positivo(`peso-${id}`, texto, 3)]))
  const blocks = Object.entries(f.blocks).flatMap(([clave, texto]) => {
    const [mareaProductoId = '', categoria = ''] = clave.split('|')
    const cajas = positivo(`block-${clave}`, texto, 0)
    return cajas === null ? [] : [{ mareaProductoId, categoria, cajas, pesoBlockG: pesos[mareaProductoId] ?? null }]
  })

  return {
    invalidos,
    datos: {
      nroLance: num('nroLance') ?? 0,
      arteId: f.arteId,
      presenciado: f.presenciado,
      fecha: f.fecha,
      horaIni,
      // Calculados: la base guarda nulos
      ...finDePotera({ fecha: f.fecha, horaIni }, minutosPesca),
      gradosLatIni: latIni?.grados ?? null,
      minutosLatIniX100: latIni?.minutosX100 ?? null,
      gradosLonIni: lonIni?.grados ?? null,
      minutosLonIniX100: lonIni?.minutosX100 ?? null,
      gradosLatFin: latFin?.grados ?? null,
      minutosLatFinX100: latFin?.minutosX100 ?? null,
      gradosLonFin: lonFin?.grados ?? null,
      minutosLonFinX100: lonFin?.minutosX100 ?? null,
      profundidadIniX10: num('profundidadIniX10', 1),
      profundidadFinX10: null,
      rumboGrados: null,
      estadoTiempoCodigo: num('estadoTiempoCodigo'),
      estadoMarCodigo: num('estadoMarCodigo'),
      vientoDireccion: num('vientoDireccion'),
      vientoVelocidadX10: num('vientoVelocidadX10', 1),
      temperaturaAireX10: num('temperaturaAireX10', 1),
      temperaturaSuperficieX10: num('temperaturaSuperficieX10', 1),
      temperaturaFondoX10: num('temperaturaFondoX10', 1),
      presionX10: presion,
      capturaTotalG: capturas.length ? calcularCapturas(capturas, null).capturaG : null,
      comentarios: f.comentarios.trim() || null,
      potera: {
        numeroLineas: num('numeroLineas'),
        minutosPesca,
        profundidadLineaX10: num('profundidadLineaX10', 1),
        descarteProduccionG: num('descarteProduccion', 3),
        blocks
      },
      capturas
    }
  }
}

type Leido = ReturnType<typeof leer>;

/** Dónde se marca cada hallazgo en el formulario. */
const CAMPO: Record<string, string> = {
  posicionInicial: 'latIni', posicionFinal: 'latFin', presionX10: 'presion', especieId: 'capturas', datoDescarteX100: 'capturas',
  tipoDatoDescarte: 'capturas', descarteTotalG: 'capturas', capturaTotalG: 'capturas', gradosLatIni: 'latIni', minutosLatIniX100: 'latIni',
  gradosLonIni: 'lonIni', minutosLonIniX100: 'lonIni', gradosLatFin: 'latFin', minutosLatFinX100: 'latFin', gradosLonFin: 'lonFin',
  minutosLonFinX100: 'lonFin',
};
const campoDe = (h: { campo?: string }) => (h.campo ? (CAMPO[h.campo] ?? h.campo) : 'capturas');

function revisar({ datos: d }: Leido): Hallazgo[] {
  const etapa = d.fecha ? etapas.find((e: any) => !validarFechaEnEtapa(d.fecha, e).length) : undefined;
  const filas = f.capturas.flatMap((c, i) => (c.especieId ? [{ id: c.especieId, renglon: i + 1 }] : []));
  return [
    ...(d.fecha && !etapa
      ? [{ codigo: 'BR-MAR-008', nivel: 'error' as const, mensaje: 'La fecha no cae dentro de ninguna etapa de la marea', campo: 'fecha' }]
      : []),
    ...(jornadas.includes(d.fecha)
      ? [{ codigo: 'BR-CAL-014', nivel: 'error' as const, mensaje: 'Ese día está cargado como día sin pesca. Elimínelo antes de cargar el lance.', campo: 'fecha' }]
      : []),
    ...validarLance(d, {
      otrosNumeros: ctx.otrosNumeros,
      anterior: ctx.anterior,
      artesMarea,
      arriboEtapa: etapa?.fechaArribo ?? null,
      hoy: hoy(),
    }).filter((h) => h.codigo !== 'BR-LAN-005'),
    ...validarTiemposLance(d, d.potera.minutosPesca),
    ...validarEsfuerzoPotera(d, d.potera),
    ...validarLancesDelDia(d.fecha, ctx.otrasFechas),
    ...validarCapturas(d.capturas, {
      capturaTotalG: d.capturaTotalG,
      tipoArte: 'poteras',
      nombreEspecie,
      codigoEspecie,
      renglones: datosDe(f.capturas).flatMap((c, i) => (c ? [i + 1] : [])),
    }).filter((h) => h.codigo !== 'BR-CAP-002'),
    ...validarEspeciesRepetidas(
      filas.map((x) => x.id),
      { nombreEspecie, renglones: filas.map((x) => x.renglon) },
    ),
  ];
}

const { f, errores, aviso, ocupado, iniciar, guardar, cancelar, editado } = useFormulario({
  inicial,
  esAlta: () => !ctx.lance,
  foco: () => 'fecha',
  preparar: (f) => {
    const leido = leer(f);
    const problemas = [
      ...leido.invalidos,
      ...revisar(leido)
        .filter((h) => h.nivel === 'error')
        .map((h) => ({ campo: campoDe(h), mensaje: h.mensaje })),
    ];
    const actual = ctx.lance;
    return {
      problemas,
      guardar: async () => {
        const { capturas, potera, capturaTotalG: _calculada, fechaFin: _fin, horaFin: _hora, profundidadFinX10: _prof, rumboGrados: _rumbo, ...lance } = leido.datos;
        const { blocks, descarteProduccionG, ...extension } = potera;
        // El registro de calamar lo calcula el servidor: se manda el que había para no quitarlo
        const calamar = (props.lote.capturas ?? []).filter((c: any) => c.lanceId === actual?.id && c.especieId === illex).map((c: any) => ({ id: c.id }));
        await datosMareaService.guardar(props.lote.id, 'imp_lances', {
          id: actual?.id,
          datos: {
            ...lance,
            descarteTotalG: descarteProduccionG,
            // La unidad que eligió el observador se conserva; solo se completa si no había presión
            ...(lance.presionX10 !== null && !actual?.unidadPresion ? { unidadPresion: 'hPa' } : {}),
            potera: { ...extension, blocks },
            capturas: [...calamar, ...capturas],
          },
        });
        toast.success(actual ? 'Lance actualizado.' : 'Lance creado.');
        if (!actual) {
          const nuevo = { ...leido.datos, id: `nuevo-${leido.datos.nroLance}` };
          lances.push(nuevo);
          ctx = { ...contextoDe(null), anterior: nuevo };
        }
        emit('actualizado');
      },
    };
  },
  // BR-GEN-001: las advertencias dejan guardar, después de avisar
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
  const destino = buscar(campo) ?? buscar('capturas');
  destino?.scrollIntoView({ block: 'center' });
  destino?.focus();
}

const cambio = editado;

/** El peso de las muestras biológicas de calamar del lance, que entra en la captura. */
function pesoDeMuestras(lanceId: string): number | null {
  const pesos = (props.lote.muestras ?? [])
    .filter((m: any) => m.lanceId === lanceId && m.especieId === illex && m.origen === 0)
    .flatMap((m: any) => pesoMuestraCalamarG((props.lote.submuestras ?? []).filter((e: any) => e.muestraId === m.id), m.pesoMuestraG) ?? []);
  return pesos.length ? pesos.reduce((s: number, p: number) => s + p, 0) : null;
}

const calculos = computed(() => {
  const d = leer(f).datos;
  const p = d.potera;
  const captura = calcularCapturas(d.capturas, null);
  const blocks = p.blocks.map((b) => {
    const c = clasificaciones.value.find((x) => claveBlock(x) === claveBlock(b));
    const factor = (props.lote.productos ?? []).find((x: any) => x.id === b.mareaProductoId)?.factorConversionX100 ?? null;
    return { producto: c?.producto ?? '', factorConversionX100: factor, pesoG: b.cajas * (b.pesoBlockG ?? c?.pesoBlockG ?? 0), cajas: b.cajas };
  });
  const muestraG = ctx.lance ? pesoDeMuestras(ctx.lance.id) : null;
  return {
    blocks: blocks.reduce((s, b) => s + b.cajas, 0),
    produccion: textoKg(blocks.reduce((s, b) => s + b.pesoG, 0)),
    muestra: muestraG === null ? '—' : textoKg(muestraG),
    calamar: textoKg(capturaCalamarG({ produccion: blocks, pesoMuestraG: muestraG, descarteProduccionG: p.descarteProduccionG }) ?? 0),
    fin: d.fechaFin && d.horaFin != null ? `${d.fechaFin.slice(8, 10)}/${d.fechaFin.slice(5, 7)} ${textoHora(d.horaFin)}` : '—',
    // Esfuerzo: líneas por horas de pesca
    esfuerzo: p.numeroLineas && p.minutosPesca ? ((p.numeroLineas * p.minutosPesca) / 60).toFixed(1).replace('.', ',') : '—',
    otras: textoKg(captura.capturaG ?? 0),
    descarte: textoKg(captura.descarteG ?? 0),
  };
});

const titulo = computed(() => `Lance ${f.nroLance || ''}`);

const idLance = computed(() => ctx.lance?.id ?? 'nuevo');
/** Este lance con las posiciones que se están escribiendo, más los otros como referencia. */
const lancesDelMinimapa = computed(() => [
  ...lances.filter((l: any) => l.id !== idLance.value),
  { ...leer(f).datos, id: idLance.value, nroLance: Number(f.nroLance) || 0 },
]);

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) setTimeout(() => irAlCampo(props.campoInicial!.startsWith('dato') ? 'capturas' : campoDe({ campo: props.campoInicial! })));
});
</script>

<template>
  <div ref="raiz">
    <Ventana :titulo="titulo" :es-alta="!ctx.lance" :aviso="aviso" :ocupado="ocupado" :solo-lectura="!esPropietario" ancho="max-w-7xl" @guardar="guardar" @cancelar="cancelar">
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <div class="min-w-0 space-y-3">
          <div class="compacto">
            <!-- En el orden de las columnas del parte de pesca, para copiarlo de corrido -->
            <fieldset class="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 xl:grid-cols-[4.5rem_9.5rem_5.5rem_minmax(0,1fr)_minmax(0,1fr)_6.5rem_5rem_7rem]" data-parte-de-pesca>
              <legend class="eyebrow mb-1">Parte de pesca</legend>
              <Campo v-model="f.nroLance" nombre="nroLance" etiqueta="Nº de lance" tipo="numero" :maximo="5" :error="errores.nroLance"
                :aviso="avisos.nroLance" @editado="cambio('nroLance')" />
              <CampoFecha v-model="f.fecha" nombre="fecha" etiqueta="Fecha" :error="errores.fecha" @editado="cambio('fecha')" />
              <Campo v-model="f.horaIni" nombre="horaIni" etiqueta="Hora inicial" tipo="hora" :maximo="5" :error="errores.horaIni"
                :aviso="avisos.horaIni" @editado="cambio('horaIni')" />
              <CampoCoordenada v-model="f.latIni" nombre="latIni" etiqueta="Latitud" hemisferio="S" :error="errores.latIni" @editado="cambio('latIni')" />
              <CampoCoordenada v-model="f.lonIni" nombre="lonIni" etiqueta="Longitud" hemisferio="O" :error="errores.lonIni" @editado="cambio('lonIni')" />
              <Campo v-model="f.minutosPesca" nombre="minutosPesca" etiqueta="Pesca (h:min)" tipo="hora" :maximo="5"
                :error="errores.minutosPesca" :aviso="avisos.minutosPesca" @editado="cambio('minutosPesca')" />
              <Campo v-model="f.numeroLineas" nombre="numeroLineas" etiqueta="Líneas" tipo="numero" :maximo="4"
                :error="errores.numeroLineas" @editado="cambio('numeroLineas')" />
              <Campo v-model="f.temperaturaSuperficieX10" nombre="temperaturaSuperficieX10" etiqueta="T. mar sup." tipo="numero" sufijo="°C"
                :maximo="5" :decimales="1" :error="errores.temperaturaSuperficieX10" :aviso="avisos.temperaturaSuperficieX10"
                @editado="cambio('temperaturaSuperficieX10')" />
            </fieldset>
          </div>

          <fieldset data-produccion-blocks>
            <legend class="eyebrow mb-1">Producción (cantidad de blocks)</legend>
            <p v-if="!productos.length" class="text-text-muted mb-2 text-xs">
              Para cargar la producción, defina antes en Producción las clasificaciones y el peso de sus blocks.
            </p>
            <div class="flex flex-wrap items-end gap-x-8 gap-y-2">
              <div v-for="p in productos" :key="p.id" class="flex flex-wrap items-end gap-x-2">
                <span class="w-14 pb-2 text-sm font-medium">{{ nombreDeBlock(p.nombre) }}</span>
                <Campo v-for="c in p.clases" :key="c.categoria" :model-value="f.blocks[claveBlock(c)] ?? ''"
                  class="w-22 [&_input]:pr-1.5 [&_input]:pl-7 [&_input]:text-base!" :nombre="`block-${claveBlock(c)}`" :etiqueta="c.categoria" tipo="numero"
                  :maximo="5" :error="errores[`block-${claveBlock(c)}`]" @update:model-value="f.blocks[claveBlock(c)] = $event"
                  @editado="cambio(`block-${claveBlock(c)}`)" />
                <Campo :model-value="f.pesos[p.id] ?? ''" class="ml-2 w-32" :nombre="`peso-${p.id}`" etiqueta="Otro peso de block" tipo="numero" sufijo="kg"
                  ayuda="Si ese día el block pesó distinto: vale para todas las clasificaciones del producto" :maximo="7" :decimales="3"
                  :error="errores[`peso-${p.id}`]" @update:model-value="f.pesos[p.id] = $event" @editado="cambio(`peso-${p.id}`)" />
              </div>
              <Campo v-model="f.descarteProduccion" class="w-44" nombre="descarteProduccion" etiqueta="Descarte de producción" tipo="numero" sufijo="kg"
                :maximo="8" :decimales="3" :error="errores.descarteProduccion" @editado="cambio('descarteProduccion')" />
            </div>
          </fieldset>

          <fieldset class="min-w-0">
            <legend class="eyebrow mb-1">Otras especies (la captura de calamar se calcula sola)</legend>
            <div class="overflow-x-auto"><GrillaCaptura v-model="f.capturas" class="min-w-[40rem]" palangre :especies="catalogos.especies" :captura-total-g="null" :frecuentes="frecuentes"
              :error="errores.capturas ?? Object.entries(errores).find(([c]) => /^(especie|dato|individuos|descarte)-/.test(c))?.[1]"
              :aviso="avisos.capturas" @editado="cambio('capturas')" /></div>
          </fieldset>

          <div class="compacto space-y-2">
            <fieldset class="grid min-w-0 grid-cols-2 items-start md:grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-x-3 gap-y-2">
              <legend class="eyebrow mb-1">Otros datos del lance</legend>
              <CampoCoordenada v-model="f.latFin" nombre="latFin" etiqueta="Latitud final" hemisferio="S" :error="errores.latFin" @editado="cambio('latFin')" />
              <CampoCoordenada v-model="f.lonFin" nombre="lonFin" etiqueta="Longitud final" hemisferio="O" :error="errores.lonFin" @editado="cambio('lonFin')" />
              <Campo v-model="f.profundidadIniX10" nombre="profundidadIniX10" etiqueta="Prof. del fondo" tipo="numero" sufijo="m" :maximo="6"
                :decimales="1" :error="errores.profundidadIniX10" @editado="cambio('profundidadIniX10')" />
              <Campo v-model="f.profundidadLineaX10" nombre="profundidadLineaX10" etiqueta="Prof. de las líneas" tipo="numero" sufijo="m" :maximo="6"
                :decimales="1" :error="errores.profundidadLineaX10" :aviso="avisos.profundidadLineaX10" @editado="cambio('profundidadLineaX10')" />
              <div class="flex items-end gap-x-3 pt-5">
                <CampoOpciones v-if="artes.length > 1" v-model="f.arteId" class="min-w-32" nombre="arteId" etiqueta="Arte" :opciones="opcionesArte"
                  :error="errores.arteId" @editado="cambio('arteId')" />
                <label class="flex items-center gap-2 pb-2" title="Desmarcar si los datos salen de los registros del buque (BR-LAN-017)">
                  <input v-model="f.presenciado" type="checkbox" class="size-4" data-campo="presenciado" @change="cambio('presenciado')" />
                  <span>Presenciado</span>
                </label>
              </div>
            </fieldset>

            <fieldset class="grid min-w-0 grid-cols-2 gap-x-2 gap-y-2 sm:grid-cols-4 xl:grid-cols-[repeat(2,minmax(0,1.6fr))_repeat(5,minmax(0,1fr))]">
              <legend class="eyebrow mb-1">Tiempo y mar</legend>
              <CampoOpciones v-model="f.estadoTiempoCodigo" nombre="estadoTiempoCodigo" etiqueta="Tiempo" :opciones="opcionesTiempo"
                @editado="cambio('estadoTiempoCodigo')" />
              <CampoOpciones v-model="f.estadoMarCodigo" nombre="estadoMarCodigo" etiqueta="Mar (Beaufort)" :opciones="OPCIONES_MAR"
                @editado="cambio('estadoMarCodigo')" />
              <Campo v-model="f.vientoDireccion" nombre="vientoDireccion" etiqueta="Dir. viento" tipo="numero" sufijo="°" :maximo="3"
                :error="errores.vientoDireccion" @editado="cambio('vientoDireccion')" />
              <Campo v-model="f.vientoVelocidadX10" nombre="vientoVelocidadX10" etiqueta="Viento" tipo="numero" sufijo="kn" :maximo="5" :decimales="1"
                :error="errores.vientoVelocidadX10" :aviso="avisos.vientoVelocidadX10" @editado="cambio('vientoVelocidadX10')" />
              <Campo v-model="f.temperaturaAireX10" nombre="temperaturaAireX10" etiqueta="T. aire" tipo="numero" sufijo="°C" :maximo="5" :decimales="1"
                :error="errores.temperaturaAireX10" :aviso="avisos.temperaturaAireX10" @editado="cambio('temperaturaAireX10')" />
              <Campo v-model="f.temperaturaFondoX10" nombre="temperaturaFondoX10" etiqueta="T. fondo" tipo="numero" sufijo="°C" :maximo="5" :decimales="1"
                :error="errores.temperaturaFondoX10" :aviso="avisos.temperaturaFondoX10" @editado="cambio('temperaturaFondoX10')" />
              <Campo v-model="f.presion" nombre="presion" etiqueta="Presión" tipo="numero" sufijo="hPa" :maximo="6" :decimales="1" :error="errores.presion" :aviso="avisos.presion" @editado="cambio('presion')" />
            </fieldset>
          </div>

          <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Comentarios" tipo="area" :maximo="500" @editado="cambio('comentarios')" />
        </div>

        <aside class="flex flex-col self-start rounded-lg bg-surface-muted/60 p-4 text-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-11rem)]"
          aria-label="Cálculos y validación del lance">
          <p class="eyebrow mb-3">Cálculos</p>
          <dl class="grid grid-cols-2 gap-x-3 gap-y-1.5 text-text [&_dd]:leading-tight [&_dt]:mb-0 [&_dt]:leading-tight" data-calculos-potera>
            <div><dt class="field-label">Fin del lance</dt><dd class="font-mono" data-fin-lance>{{ calculos.fin }}</dd></div>
            <div><dt class="field-label">Líneas × hora</dt><dd class="font-mono">{{ calculos.esfuerzo }}</dd></div>
            <div><dt class="field-label">Blocks</dt><dd class="font-mono">{{ calculos.blocks }}</dd></div>
            <div><dt class="field-label">Producción</dt><dd class="font-mono">{{ calculos.produccion }} kg</dd></div>
            <div><dt class="field-label">Muestra</dt><dd class="font-mono">{{ calculos.muestra }} kg</dd></div>
            <div><dt class="field-label">Captura calamar</dt><dd class="font-mono font-semibold" data-captura-calamar>{{ calculos.calamar }} kg</dd></div>
            <div><dt class="field-label">Otras especies</dt><dd class="font-mono">{{ calculos.otras }} kg</dd></div>
            <div><dt class="field-label">Desc. de otras</dt><dd class="font-mono">{{ calculos.descarte }} kg</dd></div>
          </dl>

          <div class="mt-3 h-44 shrink-0 overflow-hidden rounded-lg" data-minimapa>
            <MapaLances :lances="lancesDelMinimapa" :elegido="idLance" mini />
          </div>

          <div class="border-border mt-3 flex min-h-0 flex-1 flex-col border-t pt-3">
            <PanelValidacion :hallazgos="hallazgos" registro="el lance" @ir="irAlCampo" />
          </div>
        </aside>
      </div>
    </Ventana>
  </div>
</template>
