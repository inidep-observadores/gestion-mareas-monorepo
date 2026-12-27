<script setup lang="ts">
// Lance de palangre, con la misma disposición, teclado y validaciones que el formulario de OBS 2027:
// filado y virado como en la planilla, ambiente, aparejo y captura con piezas.
import { computed, onMounted, ref, watch } from 'vue';
import { Plus } from 'lucide-vue-next';
import { toast } from 'vue-sonner';
import {
  calcularCapturas,
  distanciaMillas,
  instante,
  momentosPalangre,
  porTramos,
  posicionesPalangre,
  proponerFechaFin,
  reposoMinutos,
  validarCapturas,
  validarEspeciesRepetidas,
  validarFechaEnEtapa,
  validarLance,
  validarPalangre,
  validarPalangreDelLance,
  type DatoCaptura,
  type Hallazgo,
  type Momento,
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
import FormPalangre from './FormPalangre.vue';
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

/** Un lance con las fechas como texto, sus datos de palangre y sus capturas. */
function armarLance(l: any) {
  const p = (props.lote.lancesPalangre ?? []).find((x: any) => x.lanceId === l.id);
  return {
    ...l,
    fecha: fmtFecha(l.fecha),
    fechaFin: fmtFecha(l.fechaFin) || null,
    palangre: p ? { ...p, fechaFinFilado: fmtFecha(p.fechaFinFilado) || null, fechaVirado: fmtFecha(p.fechaVirado) || null } : null,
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

const artesMarea: string[] = (props.lote.artes ?? []).map((a: any) => a.arteId);
const opcionesArte = (props.catalogos.artes ?? [])
  .filter((a: any) => artesMarea.includes(a.id))
  .map((a: any) => ({ valor: a.id as string | null, texto: a.nombre as string }));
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

// Los palangres de la marea; se puede cargar uno sin salir del lance
const palangres = computed<any[]>(() => props.lote.palangres ?? []);
const palangreDe = (id: string | null | undefined) => palangres.value.find((x) => x.id === id);
const palangreAbierto = ref(false);

function inicial() {
  const l = ctx.lance;
  const p = l?.palangre;
  // El aparejo y la carnada suelen repetirse de un lance a otro
  const aparejo = (l ?? ctx.anterior)?.palangre;
  const elegido = palangreDe(aparejo?.palangreId);
  const amb = l ? null : ambienteDelAnterior(ctx.anterior, '');
  return {
    nroLance: String(l?.nroLance ?? ctx.nroLance),
    arteId: (l?.arteId ?? ctx.anterior?.arteId ?? artesMarea[0] ?? null) as string | null,
    presenciado: (l?.presenciado ?? true) as boolean,
    // Filado. Sin fecha propuesta: el lance se carga después del virado, y una fecha puesta sola puede quedar sin corregir
    fecha: (l?.fecha ?? '') as string,
    horaIni: textoHora(l?.horaIni ?? null),
    fechaFinFilado: (p?.fechaFinFilado ?? '') as string,
    horaFinFilado: textoHora(p?.horaFinFilado ?? null),
    profundidadIniX10: textoEscalado(l?.profundidadIniX10, 1),
    profundidadFinFiladoM: textoEntero(p?.profundidadFinFiladoM),
    latIni: textoCoordenada(l?.gradosLatIni ?? null, l?.minutosLatIniX100 ?? null),
    lonIni: textoCoordenada(l?.gradosLonIni ?? null, l?.minutosLonIniX100 ?? null),
    latFinFilado: textoCoordenada(p?.gradosLatFinFilado ?? null, p?.minutosLatFinFiladoX100 ?? null),
    lonFinFilado: textoCoordenada(p?.gradosLonFinFilado ?? null, p?.minutosLonFinFiladoX100 ?? null),
    // Virado
    fechaVirado: (p?.fechaVirado ?? '') as string,
    horaIniVirado: textoHora(p?.horaIniVirado ?? null),
    fechaFin: (l?.fechaFin ?? '') as string,
    horaFin: textoHora(l?.horaFin ?? null),
    profundidadIniViradoM: textoEntero(p?.profundidadIniViradoM),
    profundidadFinX10: textoEscalado(l?.profundidadFinX10, 1),
    latIniVirado: textoCoordenada(p?.gradosLatIniVirado ?? null, p?.minutosLatIniViradoX100 ?? null),
    lonIniVirado: textoCoordenada(p?.gradosLonIniVirado ?? null, p?.minutosLonIniViradoX100 ?? null),
    latFin: textoCoordenada(l?.gradosLatFin ?? null, l?.minutosLatFinX100 ?? null),
    lonFin: textoCoordenada(l?.gradosLonFin ?? null, l?.minutosLonFinX100 ?? null),
    rumboViradoGrados: textoEntero(p?.rumboViradoGrados),
    // Ambiente
    estadoTiempoCodigo: amb?.estadoTiempoCodigo ?? textoEntero(l?.estadoTiempoCodigo),
    estadoMarCodigo: amb?.estadoMarCodigo ?? textoEntero(l?.estadoMarCodigo),
    vientoDireccion: textoEntero(l?.vientoDireccion),
    vientoVelocidadX10: textoEscalado(l?.vientoVelocidadX10, 1),
    temperaturaAireX10: amb?.temperaturaAireX10 ?? textoEscalado(l?.temperaturaAireX10, 1),
    temperaturaSuperficieX10: amb?.temperaturaSuperficieX10 ?? textoEscalado(l?.temperaturaSuperficieX10, 1),
    temperaturaFondoX10: amb?.temperaturaFondoX10 ?? textoEscalado(l?.temperaturaFondoX10, 1),
    presion: amb?.presion ?? textoEscalado(l?.presionX10, 1),
    // Aparejo: del lance anterior se toman el palangre, los tramos y la carnada
    palangreId: (aparejo?.palangreId ?? null) as string | null,
    tramosLineaMadre: textoEntero(aparejo?.tramosLineaMadre),
    largoLineaMadreM: textoEntero(p ? p.largoLineaMadreM : (porTramos(aparejo?.tramosLineaMadre, elegido?.largoTramoM) ?? aparejo?.largoLineaMadreM)),
    anzuelosTotal: textoEntero(p ? p.anzuelosTotal : (porTramos(aparejo?.tramosLineaMadre, elegido?.anzuelosPorTramo) ?? aparejo?.anzuelosTotal)),
    anzuelosConCarnada: textoEntero(p?.anzuelosConCarnada),
    anzuelosSinCarnada: textoEntero(p?.anzuelosSinCarnada),
    carnada: (aparejo?.carnada ?? '') as string,
    comentarios: (l?.comentarios ?? '') as string,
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

/** Del formulario a los datos del lance, con los campos que no se pudieron leer. */
function leer(f: Valores) {
  const invalidos: Invalido[] = [];
  const num = (campo: keyof Valores, decimales = 0) => {
    const v = numero(f[campo] as string, decimales);
    if (v !== null && Number.isNaN(v)) {
      invalidos.push({ campo, mensaje: decimales ? `Número no válido (hasta ${decimales} decimal)` : 'Número entero no válido' });
      return null;
    }
    return v;
  };
  const hr = (campo: 'horaIni' | 'horaFinFilado' | 'horaIniVirado' | 'horaFin') => {
    const v = hora(f[campo]);
    if (v !== null && Number.isNaN(v)) {
      invalidos.push({ campo, mensaje: 'La hora no es válida (HH:MM)' });
      return null;
    }
    return v;
  };
  const coord = (campo: 'latIni' | 'lonIni' | 'latFinFilado' | 'lonFinFilado' | 'latIniVirado' | 'lonIniVirado' | 'latFin' | 'lonFin') => {
    const v = leerCoordenada(f[campo]);
    if (v === 'incompleta') {
      invalidos.push({ campo, mensaje: 'Coordenada incompleta' });
      return null;
    }
    return v;
  };
  const texto = (t: string) => t.trim() || null;
  const latIni = coord('latIni');
  const lonIni = coord('lonIni');
  const latFF = coord('latFinFilado');
  const lonFF = coord('lonFinFilado');
  const latIV = coord('latIniVirado');
  const lonIV = coord('lonIniVirado');
  const latFin = coord('latFin');
  const lonFin = coord('lonFin');
  const rumbo = num('rumboViradoGrados');
  if (rumbo != null && rumbo > 359) invalidos.push({ campo: 'rumboViradoGrados', mensaje: 'El rumbo va de 0 a 359 grados' });

  const leidas = datosDe(f.capturas);
  leidas.forEach((c, i) => {
    if (c) return;
    const fila = f.capturas[i]!;
    const nombre = fila.especieId ? nombreEspecie(fila.especieId) : undefined;
    if (!nombre) invalidos.push({ campo: `especie-${i}`, mensaje: `Falta elegir la especie del renglón ${i + 1}` });
    else if (!fila.dato.trim()) invalidos.push({ campo: `dato-${i}`, mensaje: `Faltan los kg de ${nombre} (especie ${i + 1})` });
    else invalidos.push({ campo: `dato-${i}`, mensaje: `Los kg, las piezas o el descarte de ${nombre} (especie ${i + 1}) no son un número válido` });
  });
  const capturas = leidas.flatMap((c, i) => (c ? [{ ...c, id: f.capturas[i]!.id }] : [])) as (DatoCaptura & { id?: string })[];

  return {
    invalidos,
    capturas,
    lance: {
      nroLance: num('nroLance') ?? 0,
      arteId: f.arteId,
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
      profundidadIniX10: num('profundidadIniX10', 1),
      profundidadFinX10: num('profundidadFinX10', 1),
      rumboGrados: null,
      estadoTiempoCodigo: num('estadoTiempoCodigo'),
      estadoMarCodigo: num('estadoMarCodigo'),
      vientoDireccion: num('vientoDireccion'),
      vientoVelocidadX10: num('vientoVelocidadX10', 1),
      temperaturaAireX10: num('temperaturaAireX10', 1),
      temperaturaSuperficieX10: num('temperaturaSuperficieX10', 1),
      temperaturaFondoX10: num('temperaturaFondoX10', 1),
      presionX10: num('presion', 1),
      // En palangre no se estima un total aparte: es la suma de las especies
      capturaTotalG: capturas.length ? calcularCapturas(capturas, null).capturaG : null,
      comentarios: texto(f.comentarios),
    },
    palangre: {
      fechaFinFilado: f.fechaFinFilado || null,
      horaFinFilado: hr('horaFinFilado'),
      gradosLatFinFilado: latFF?.grados ?? null,
      minutosLatFinFiladoX100: latFF?.minutosX100 ?? null,
      gradosLonFinFilado: lonFF?.grados ?? null,
      minutosLonFinFiladoX100: lonFF?.minutosX100 ?? null,
      profundidadFinFiladoM: num('profundidadFinFiladoM'),
      fechaVirado: f.fechaVirado || null,
      horaIniVirado: hr('horaIniVirado'),
      gradosLatIniVirado: latIV?.grados ?? null,
      minutosLatIniViradoX100: latIV?.minutosX100 ?? null,
      gradosLonIniVirado: lonIV?.grados ?? null,
      minutosLonIniViradoX100: lonIV?.minutosX100 ?? null,
      profundidadIniViradoM: num('profundidadIniViradoM'),
      rumboViradoGrados: rumbo,
      palangreId: f.palangreId,
      largoLineaMadreM: num('largoLineaMadreM'),
      tramosLineaMadre: num('tramosLineaMadre'),
      anzuelosTotal: num('anzuelosTotal'),
      anzuelosConCarnada: num('anzuelosConCarnada'),
      anzuelosSinCarnada: num('anzuelosSinCarnada'),
      carnada: texto(f.carnada),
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
  gradosLatFinFilado: 'latFinFilado',
  minutosLatFinFiladoX100: 'latFinFilado',
  gradosLonFinFilado: 'lonFinFilado',
  minutosLonFinFiladoX100: 'lonFinFilado',
  gradosLatIniVirado: 'latIniVirado',
  minutosLatIniViradoX100: 'latIniVirado',
  gradosLonIniVirado: 'lonIniVirado',
  minutosLonIniViradoX100: 'lonIniVirado',
  presionX10: 'presion',
  especieId: 'capturas',
  datoDescarteX100: 'capturas',
  tipoDatoDescarte: 'capturas',
  descarteTotalG: 'capturas',
  capturaTotalG: 'capturas',
};
const campoDe = (h: { campo?: string }) => (h.campo ? (CAMPO[h.campo] ?? h.campo) : 'capturas');

function revisar(d: Leido): Hallazgo[] {
  const { lance, palangre } = d;
  const etapa = lance.fecha ? etapas.find((e: any) => !validarFechaEnEtapa(lance.fecha, e).length) : undefined;
  const filas = f.capturas.flatMap((c, i) => (c.especieId ? [{ id: c.especieId, renglon: i + 1 }] : []));
  const anterior = ctx.anterior?.palangre ? { lance: ctx.anterior, palangre: ctx.anterior.palangre } : null;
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
      palangre: true,
    }),
    ...validarPalangre(lance, palangre, anterior),
    ...validarPalangreDelLance(palangre, palangreDe(palangre.palangreId)),
    ...validarCapturas(d.capturas, {
      capturaTotalG: lance.capturaTotalG,
      tipoArte: 'palangre',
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
            palangre: d.palangre,
            capturas: d.capturas,
          },
        });
        toast.success(actual ? 'Lance actualizado.' : 'Lance creado.');
        if (!actual) {
          const nuevo = { ...d.lance, id: `nuevo-${d.lance.nroLance}`, palangre: d.palangre, capturas: d.capturas };
          lances.push(nuevo);
          ctx = { ...contextoDe(null), anterior: nuevo };
          filadoTocado.value = finTocado.value = false;
          aMano.clear();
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

// Cada fecha de fin sale de la de inicio y las horas, hasta que se cambie. Las de inicio se cargan a mano
const filadoTocado = ref(!!ctx.lance?.palangre?.fechaFinFilado);
const finTocado = ref(!!ctx.lance?.fechaFin);
/** La fecha de fin de una maniobra: la de inicio, o la siguiente si la hora de fin es menor. */
function fechaDeFin(fechaIni: string, horaIni: string, horaFin: string): string {
  const ini = hora(horaIni);
  const fin = hora(horaFin);
  const horas = ini !== null && fin !== null && !Number.isNaN(ini) && !Number.isNaN(fin);
  return fechaIni && horas ? proponerFechaFin(fechaIni, ini, fin) : fechaIni;
}
function proponerFechas() {
  if (!filadoTocado.value) f.fechaFinFilado = fechaDeFin(f.fecha, f.horaIni, f.horaFinFilado);
  if (!finTocado.value) f.fechaFin = fechaDeFin(f.fechaVirado, f.horaIniVirado, f.horaFin);
}
// En un alta, al cambiar la fecha se ajusta lo propuesto del lance anterior
watch(
  () => f.fecha,
  (nueva, vieja) => {
    if (ctx.lance) return;
    seguirAmbiente(f, ambienteDelAnterior(ctx.anterior, vieja), ambienteDelAnterior(ctx.anterior, nueva));
  },
);

/** El largo calado y los anzuelos salen de los tramos; lo escrito a mano no se pisa. */
const CALCULADOS = [
  ['largoLineaMadreM', 'largoTramoM'],
  ['anzuelosTotal', 'anzuelosPorTramo'],
] as const;
const aMano = new Set<string>(
  CALCULADOS.filter(([campo, porTramo]) => {
    const l = ctx.lance?.palangre;
    return l?.[campo] != null && l[campo] !== porTramos(l.tramosLineaMadre, palangreDe(l.palangreId)?.[porTramo]);
  }).map(([campo]) => campo),
);
function calcular() {
  for (const [campo, porTramo] of CALCULADOS) {
    const v = textoEntero(porTramos(Number(f.tramosLineaMadre) || null, palangreDe(f.palangreId)?.[porTramo]));
    if (v && !aMano.has(campo)) f[campo] = v;
  }
}

function cambio(campo: string) {
  editado(campo);
  for (const [c] of CALCULADOS) {
    if (campo !== c) continue;
    if (f[c].trim()) aMano.add(c);
    else aMano.delete(c);
  }
  if (campo === 'tramosLineaMadre' || campo === 'palangreId') calcular();
  if (campo === 'fechaFinFilado') filadoTocado.value = !!f.fechaFinFilado;
  if (campo === 'fechaFin') finTocado.value = !!f.fechaFin;
  if (['fecha', 'horaIni', 'fechaFinFilado', 'horaFinFilado', 'fechaVirado', 'horaIniVirado', 'horaFin'].includes(campo)) proponerFechas();
}

// ── Palangre de la marea ──
const opcionesPalangre = computed(() => [
  { valor: null as string | null, texto: '—' },
  ...palangres.value.map((x) => ({ valor: x.id as string | null, texto: x.nombre as string })),
]);
const fichaPalangre = computed(() => {
  const x = palangreDe(f.palangreId);
  if (!x) return [];
  const m = (v: number | null) => (v == null ? null : `${textoEscalado(v, 1)} m`);
  const medidas = [x.largoAnzueloMm, x.anchoAnzueloMm].map((v) => textoEscalado(v, 1)).filter(Boolean).join(' × ');
  const datos: [string, string | null][] = [
    ['Tipo', x.modalidad],
    ['Material', x.materialLineaMadre],
    ['Tramo', x.largoTramoM == null ? null : `${x.largoTramoM} m`],
    ['Anzuelos por tramo', x.anzuelosPorTramo == null ? null : String(x.anzuelosPorTramo)],
    ['Brazolada', m(x.largoBrazoladaMX10)],
    ['Separación', m(x.separacionBrazoladasMX10)],
    ['Anzuelo', [x.tipoAnzuelo, medidas && `${medidas} cm`].filter(Boolean).join(' ') || null],
  ];
  return datos.filter((d): d is [string, string] => !!d[1]);
});

/** El palangre recién cargado se elige cuando llega con el lote actualizado. */
const porElegir = ref<string | null>(null);
function cerrarPalangre(guardado?: string) {
  palangreAbierto.value = false;
  if (guardado) porElegir.value = guardado;
}
watch([porElegir, palangres], () => {
  const nuevo = palangres.value.find((x) => x.nombre === porElegir.value);
  if (!nuevo) return;
  porElegir.value = null;
  f.palangreId = nuevo.id;
  cambio('palangreId');
});

const duracion = (min: number | null) => (min === null || min < 0 ? '—' : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`);
const entre = (a: Momento | null, b: Momento | null) => (a && b ? instante(b) - instante(a) : null);
const millas = (n: number) => `${n.toFixed(2).replace('.', ',')} mn`;

const calculos = computed(() => {
  const d = leer(f);
  const l = d.lance;
  const p = d.palangre;
  const m = momentosPalangre(l, p);
  const { iniFilado: ini, finFilado, iniVirado, finVirado } = posicionesPalangre(l, p);
  const captura = calcularCapturas(d.capturas, null);
  const anzuelos = p.anzuelosTotal;
  return {
    filado: duracion(entre(m.inicioFilado, m.finFilado)),
    reposo: duracion(reposoMinutos(l, p)),
    virado: duracion(entre(m.inicioVirado, m.finVirado)),
    distancia: ini && finFilado ? millas(distanciaMillas(ini, finFilado)) : '—',
    distanciaVirada: iniVirado && finVirado ? millas(distanciaMillas(iniVirado, finVirado)) : '—',
    captura: textoKg(captura.capturaG ?? 0),
    descarte: textoKg(captura.descarteG ?? 0),
    // Rendimiento por unidad de esfuerzo
    cpue: anzuelos && anzuelos > 0 && captura.capturaG != null ? `${((captura.capturaG / 1000 / anzuelos) * 1000).toFixed(1).replace('.', ',')} kg` : '—',
  };
});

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
  if (campo.startsWith('datoDescarte') || campo.startsWith('descarte') || campo === 'tipoDatoDescarte') return `descarte-${i}`;
  if (campo === 'piezas') return `individuos-${i}`;
  if (campo === 'especieId') return `especie-${i}`;
  return `dato-${i}`;
}

onMounted(async () => {
  await iniciar();
  if (props.campoInicial) setTimeout(() => irAlCampo(campoDelHallazgo(props.campoInicial!)));
});
</script>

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
          <div class="compacto space-y-2">
            <fieldset class="min-w-0 space-y-2">
              <legend class="eyebrow mb-1">Filado</legend>
              <div class="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 xl:grid-cols-[5rem_9.5rem_5.5rem_9.5rem_5.5rem_6.5rem_6.5rem_minmax(0,1fr)]">
                <Campo v-model="f.nroLance" nombre="nroLance" etiqueta="Nº de lance" tipo="numero" :maximo="5" :error="errores.nroLance" :aviso="avisos.nroLance" @editado="cambio('nroLance')" />
                <CampoFecha v-model="f.fecha" nombre="fecha" etiqueta="Fecha inicial" :error="errores.fecha" @editado="cambio('fecha')" />
                <Campo v-model="f.horaIni" nombre="horaIni" etiqueta="Hora inicial" tipo="hora" :maximo="5" :error="errores.horaIni" :aviso="avisos.horaIni" @editado="cambio('horaIni')" />
                <CampoFecha v-model="f.fechaFinFilado" nombre="fechaFinFilado" etiqueta="Fecha final" :error="errores.fechaFinFilado" @editado="cambio('fechaFinFilado')" />
                <Campo v-model="f.horaFinFilado" nombre="horaFinFilado" etiqueta="Hora final" tipo="hora" :maximo="5" :error="errores.horaFinFilado" @editado="cambio('horaFinFilado')" />
                <Campo v-model="f.profundidadIniX10" nombre="profundidadIniX10" etiqueta="Prof. inicial" tipo="numero" sufijo="m" :maximo="6" :decimales="1" :error="errores.profundidadIniX10" @editado="cambio('profundidadIniX10')" />
                <Campo v-model="f.profundidadFinFiladoM" nombre="profundidadFinFiladoM" etiqueta="Prof. final" tipo="numero" sufijo="m" :maximo="4" :error="errores.profundidadFinFiladoM" @editado="cambio('profundidadFinFiladoM')" />
                <CampoOpciones v-if="opcionesArte.length > 1" v-model="f.arteId" nombre="arteId" etiqueta="Arte" :opciones="opcionesArte" :error="errores.arteId" @editado="cambio('arteId')" />
                <label v-else class="flex items-end gap-2 pb-2 text-sm text-text" title="Desmarcar si los datos salen de los registros del buque">
                  <input v-model="f.presenciado" type="checkbox" class="size-4" data-campo="presenciado" @change="cambio('presenciado')" />
                  <span>Presenciado</span>
                </label>
              </div>
              <div class="grid grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-4">
                <CampoCoordenada v-model="f.latIni" nombre="latIni" etiqueta="Latitud inicial" hemisferio="S" :error="errores.latIni" @editado="cambio('latIni')" />
                <CampoCoordenada v-model="f.lonIni" nombre="lonIni" etiqueta="Longitud inicial" hemisferio="O" :error="errores.lonIni" @editado="cambio('lonIni')" />
                <CampoCoordenada v-model="f.latFinFilado" nombre="latFinFilado" etiqueta="Latitud final" hemisferio="S" :error="errores.latFinFilado" @editado="cambio('latFinFilado')" />
                <CampoCoordenada v-model="f.lonFinFilado" nombre="lonFinFilado" etiqueta="Longitud final" hemisferio="O" :error="errores.lonFinFilado" @editado="cambio('lonFinFilado')" />
              </div>
            </fieldset>

            <fieldset class="min-w-0 space-y-2">
              <legend class="eyebrow mb-1">Virado</legend>
              <div class="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 xl:grid-cols-[9.5rem_5.5rem_9.5rem_5.5rem_repeat(3,minmax(0,1fr))]">
                <CampoFecha v-model="f.fechaVirado" nombre="fechaVirado" etiqueta="Fecha inicial" :error="errores.fechaVirado" @editado="cambio('fechaVirado')" />
                <Campo v-model="f.horaIniVirado" nombre="horaIniVirado" etiqueta="Hora inicial" tipo="hora" :maximo="5" :error="errores.horaIniVirado" :aviso="avisos.horaIniVirado" @editado="cambio('horaIniVirado')" />
                <CampoFecha v-model="f.fechaFin" nombre="fechaFin" etiqueta="Fecha final" :error="errores.fechaFin" @editado="cambio('fechaFin')" />
                <Campo v-model="f.horaFin" nombre="horaFin" etiqueta="Hora final" tipo="hora" :maximo="5" :error="errores.horaFin" :aviso="avisos.horaFin" @editado="cambio('horaFin')" />
                <Campo v-model="f.profundidadIniViradoM" nombre="profundidadIniViradoM" etiqueta="Prof. inicial" tipo="numero" sufijo="m" :maximo="4" :error="errores.profundidadIniViradoM" @editado="cambio('profundidadIniViradoM')" />
                <Campo v-model="f.profundidadFinX10" nombre="profundidadFinX10" etiqueta="Prof. final" tipo="numero" sufijo="m" :maximo="6" :decimales="1" :error="errores.profundidadFinX10" @editado="cambio('profundidadFinX10')" />
                <Campo v-model="f.rumboViradoGrados" nombre="rumboViradoGrados" etiqueta="Rumbo" tipo="numero" sufijo="°" :maximo="3" :error="errores.rumboViradoGrados" @editado="cambio('rumboViradoGrados')" />
              </div>
              <div class="grid grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-4">
                <CampoCoordenada v-model="f.latIniVirado" nombre="latIniVirado" etiqueta="Latitud inicial" hemisferio="S" :error="errores.latIniVirado" @editado="cambio('latIniVirado')" />
                <CampoCoordenada v-model="f.lonIniVirado" nombre="lonIniVirado" etiqueta="Longitud inicial" hemisferio="O" :error="errores.lonIniVirado" @editado="cambio('lonIniVirado')" />
                <CampoCoordenada v-model="f.latFin" nombre="latFin" etiqueta="Latitud final" hemisferio="S" :error="errores.latFin" @editado="cambio('latFin')" />
                <CampoCoordenada v-model="f.lonFin" nombre="lonFin" etiqueta="Longitud final" hemisferio="O" :error="errores.lonFin" @editado="cambio('lonFin')" />
              </div>
            </fieldset>

            <fieldset class="grid min-w-0 grid-cols-2 gap-x-2 gap-y-2 sm:grid-cols-4 xl:grid-cols-[repeat(2,minmax(0,1.6fr))_repeat(6,minmax(0,1fr))]">
              <legend class="eyebrow mb-1">Tiempo y mar</legend>
              <CampoOpciones v-model="f.estadoTiempoCodigo" nombre="estadoTiempoCodigo" etiqueta="Tiempo" :opciones="opcionesTiempo" @editado="cambio('estadoTiempoCodigo')" />
              <CampoOpciones v-model="f.estadoMarCodigo" nombre="estadoMarCodigo" etiqueta="Mar (Beaufort)" :opciones="OPCIONES_MAR" @editado="cambio('estadoMarCodigo')" />
              <Campo v-model="f.vientoDireccion" nombre="vientoDireccion" etiqueta="Dir. viento" tipo="numero" sufijo="°" :maximo="3" :error="errores.vientoDireccion" @editado="cambio('vientoDireccion')" />
              <Campo v-model="f.vientoVelocidadX10" nombre="vientoVelocidadX10" etiqueta="Viento" tipo="numero" sufijo="kn" :maximo="5" :decimales="1" :error="errores.vientoVelocidadX10" :aviso="avisos.vientoVelocidadX10" @editado="cambio('vientoVelocidadX10')" />
              <Campo v-model="f.temperaturaAireX10" nombre="temperaturaAireX10" etiqueta="T. aire" tipo="numero" sufijo="°C" :maximo="5" :decimales="1" :error="errores.temperaturaAireX10" :aviso="avisos.temperaturaAireX10" @editado="cambio('temperaturaAireX10')" />
              <Campo v-model="f.temperaturaSuperficieX10" nombre="temperaturaSuperficieX10" etiqueta="T. superficie" tipo="numero" sufijo="°C" :maximo="5" :decimales="1" :error="errores.temperaturaSuperficieX10" :aviso="avisos.temperaturaSuperficieX10" @editado="cambio('temperaturaSuperficieX10')" />
              <Campo v-model="f.temperaturaFondoX10" nombre="temperaturaFondoX10" etiqueta="T. fondo" tipo="numero" sufijo="°C" :maximo="5" :decimales="1" :error="errores.temperaturaFondoX10" :aviso="avisos.temperaturaFondoX10" @editado="cambio('temperaturaFondoX10')" />
              <Campo v-model="f.presion" nombre="presion" etiqueta="Presión" tipo="numero" sufijo="hPa" :maximo="6" :decimales="1" :error="errores.presion" :aviso="avisos.presion" @editado="cambio('presion')" />
            </fieldset>

            <fieldset class="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 xl:grid-cols-8">
              <legend class="eyebrow mb-1">Palangre, anzuelos y carnada</legend>
              <div class="col-span-2 flex items-end gap-1 self-start" @keydown.insert.prevent="palangreAbierto = esPropietario">
                <CampoOpciones v-model="f.palangreId" class="min-w-0 flex-1" nombre="palangreId" etiqueta="Palangre" :opciones="opcionesPalangre" :error="errores.palangreId" @editado="cambio('palangreId')" />
                <button v-if="esPropietario" type="button" tabindex="-1" class="btn-ghost btn-dense px-2!" title="Cargar un palangre nuevo (Ins)" aria-label="Cargar un palangre nuevo" @click="palangreAbierto = true">
                  <Plus class="size-4" aria-hidden="true" />
                </button>
              </div>
              <Campo v-model="f.tramosLineaMadre" nombre="tramosLineaMadre" etiqueta="Tramos" tipo="numero" :maximo="4" :error="errores.tramosLineaMadre" @editado="cambio('tramosLineaMadre')" />
              <Campo v-model="f.largoLineaMadreM" nombre="largoLineaMadreM" etiqueta="Largo calado" tipo="numero" sufijo="m" :maximo="6" :error="errores.largoLineaMadreM" :aviso="avisos.largoLineaMadreM" @editado="cambio('largoLineaMadreM')" />
              <Campo v-model="f.anzuelosTotal" nombre="anzuelosTotal" etiqueta="Anzuelos" tipo="numero" :maximo="6" :error="errores.anzuelosTotal" :aviso="avisos.anzuelosTotal" @editado="cambio('anzuelosTotal')" />
              <Campo v-model="f.anzuelosConCarnada" nombre="anzuelosConCarnada" etiqueta="Con carnada" tipo="numero" :maximo="6" :error="errores.anzuelosConCarnada" @editado="cambio('anzuelosConCarnada')" />
              <Campo v-model="f.anzuelosSinCarnada" nombre="anzuelosSinCarnada" etiqueta="Sin carnada" tipo="numero" :maximo="6" :error="errores.anzuelosSinCarnada" @editado="cambio('anzuelosSinCarnada')" />
              <Campo v-model="f.carnada" nombre="carnada" etiqueta="Carnada" :maximo="30" @editado="cambio('carnada')" />
              <p class="col-span-full text-xs text-text-muted" data-ficha-palangre>
                <template v-if="fichaPalangre.length">
                  <span v-for="([rotulo, valor], i) in fichaPalangre" :key="rotulo">
                    <template v-if="i"> · </template>{{ rotulo }} <span class="font-mono text-text">{{ valor }}</span>
                  </span>
                </template>
                <template v-else-if="!palangres.length">La marea no tiene palangres cargados: cargue uno con + (Ins).</template>
                <template v-else-if="!f.palangreId">Elija el palangre para tener sus medidas.</template>
              </p>
            </fieldset>
          </div>

          <fieldset class="min-w-0">
            <legend class="eyebrow mb-1">Captura</legend>
            <div class="overflow-x-auto">
              <GrillaCaptura
                v-model="f.capturas"
                class="min-w-[40rem]"
                palangre
                :especies="catalogos.especies"
                :captura-total-g="null"
                :frecuentes="frecuentes"
                :error="errores.capturas ?? Object.entries(errores).find(([c]) => /^(especie|dato|individuos|descarte)-/.test(c))?.[1]"
                :aviso="avisos.capturas"
                @editado="cambio('capturas')"
              />
            </div>
          </fieldset>

          <Campo v-model="f.comentarios" nombre="comentarios" etiqueta="Comentarios" tipo="area" :maximo="500" @editado="cambio('comentarios')" />
        </div>

        <aside class="flex flex-col self-start rounded-lg bg-surface-muted/60 p-4 text-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-11rem)]" aria-label="Cálculos y validación del lance">
          <p class="eyebrow mb-3">Cálculos</p>
          <dl class="grid grid-cols-2 gap-x-3 gap-y-1.5 text-text" data-calculos-palangre>
            <div><dt class="field-label">Filado</dt><dd class="font-mono">{{ calculos.filado }}</dd></div>
            <div><dt class="field-label">Distancia filada</dt><dd class="font-mono">{{ calculos.distancia }}</dd></div>
            <div><dt class="field-label">Reposo</dt><dd class="font-mono">{{ calculos.reposo }}</dd></div>
            <div><dt class="field-label">Virado</dt><dd class="font-mono">{{ calculos.virado }}</dd></div>
            <div class="col-span-2"><dt class="field-label">Distancia virada</dt><dd class="font-mono">{{ calculos.distanciaVirada }}</dd></div>
            <div><dt class="field-label">Captura</dt><dd class="font-mono">{{ calculos.captura }} kg</dd></div>
            <div><dt class="field-label">Descarte</dt><dd class="font-mono">{{ calculos.descarte }} kg</dd></div>
            <div class="col-span-2"><dt class="field-label">Por 1000 anzuelos</dt><dd class="font-mono">{{ calculos.cpue }}</dd></div>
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
    <FormPalangre
      v-if="palangreAbierto"
      :lote="lote"
      :palangre="null"
      :es-propietario="esPropietario"
      @cerrar="cerrarPalangre"
      @actualizado="emit('actualizado')"
    />
  </div>
</template>
