/** Texto del apartado «Resumen», portado de ControlMareas (MareaSummaryNarrativeBuilder). */
import { porcentaje, type EspecieResumen, type EtapaResumen, type ResumenMarea, type Viaje } from './calculos';
import type { EspecieInforme } from './tipos';

export interface Tramo {
    texto: string;
    negrita?: boolean;
    cursiva?: boolean;
}
/** Un párrafo vacío es un renglón en blanco. */
export type Parrafo = Tramo[];

const normal = (texto: string): Tramo => ({ texto });
const negrita = (texto: string): Tramo => ({ texto, negrita: true });
const cursiva = (texto: string): Tramo => ({ texto, cursiva: true });

export const numero = (valor: number, decimales = 0) =>
    valor.toLocaleString('es-AR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales, useGrouping: 'always' });
export const fecha = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const diaMes = (iso: string) => fecha(iso).slice(0, 5);

const plural = (cantidad: number, uno: string, varios: string) => `${numero(cantidad)} ${cantidad === 1 ? uno : varios}`;
const lances = (n: number) => plural(n, 'lance', 'lances');

const ORDINALES = ['1er', '2do', '3er', '4to', '5to', '6to', '7mo', '8vo', '9no', '10mo'];
const ordinal = (n: number) => ORDINALES[n - 1] ?? `${n}°`;

const enumerar = (partes: string[]) =>
    partes.length < 2 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;

/** «descartándose en su totalidad», «con un 12,50% de descarte» o «sin descarte». */
function descarte(captura: number, descartado: number): string {
    const pct = porcentaje(descartado, captura);
    if (pct >= 99.9) return 'descartándose en su totalidad';
    return pct > 0 ? `con un ${numero(pct, 2)}% de descarte` : 'sin descarte';
}

const nombre = (e: EspecieInforme) => e.nombreVulgar || e.nombreCientifico;

function parrafoObjetivo({ especie, capturaKg, descarteKg }: EspecieResumen, inicio: string): Parrafo {
    return [
        normal(inicio),
        negrita(`${nombre(especie)} `),
        cursiva(`(${especie.nombreCientifico})`),
        normal(`, ${numero(capturaKg)} kg de captura, ${numero(porcentaje(descarteKg, capturaKg), 2)}% de descarte.`),
    ];
}

/** «, siendo el de mayor cantidad de operaciones de pesca…»; vacío si operó en un solo cuadrado. */
function cuadradosDestacados({ cuadrados, masLances, mayorCaptura }: EtapaResumen): string {
    if (cuadrados.length < 2 || !masLances || !mayorCaptura) return '';
    if (masLances.cuadrado === mayorCaptura.cuadrado) {
        return `, siendo el de mayor cantidad de operaciones de pesca y captura el ${masLances.cuadrado} con ${numero(masLances.capturaKg)} kg en ${lances(masLances.lances)}`;
    }
    return `, siendo el de mayor cantidad de operaciones de pesca el ${masLances.cuadrado} (${lances(masLances.lances)}) y el de mayor captura el ${mayorCaptura.cuadrado} (${numero(mayorCaptura.capturaKg)} kg)`;
}

function parrafoViaje(e: EtapaResumen, viaje: number, totalViajes: number): Parrafo {
    const varios = totalViajes > 1;
    const prospeccion = e.etapa.tipo === 'EP';
    const p: Parrafo = [];
    if (varios) p.push(negrita(`${ordinal(viaje)} viaje${prospeccion ? ' (Prospección)' : ''}: `));

    if (e.cuadrados.length) {
        const sujeto = varios ? 'el buque ' : prospeccion ? 'En modalidad de prospección, el buque ' : 'El buque ';
        const donde =
            e.cuadrados.length === 1
                ? `el cuadrado estadístico ${e.cuadrados[0]}`
                : `los siguientes cuadrados estadísticos: ${enumerar(e.cuadrados)}`;
        p.push(normal(`${sujeto}operó en ${donde}${cuadradosDestacados(e)}. `));
    }

    const total = porcentaje(e.descarteKg, e.capturaKg) >= 99.9;
    const operacion = total ? '' : ` en ${lances(e.lances)} durante ${plural(e.dias, 'día', 'días')}`;
    p.push(normal(`La captura del viaje fue de ${numero(e.capturaKg)} kg ${descarte(e.capturaKg, e.descarteKg)}${operacion}. `));

    if (e.objetivo) {
        const o = e.objetivo;
        p.push(normal(`La captura de ${nombre(o.especie)} fue de ${numero(o.capturaKg)} kg ${descarte(o.capturaKg, o.descarteKg)}. `));
    }
    for (const s of e.secundarias) {
        p.push(
            normal(`Se observó una captura de ${nombre(s.especie)} `),
            cursiva(`(${s.especie.nombreCientifico})`),
            normal(` de ${numero(s.capturaKg)} kg ${descarte(s.capturaKg, s.descarteKg)}. `),
        );
    }
    return p;
}

/** Viaje de varias etapas: un párrafo con el total y una viñeta por etapa. */
function parrafosViajeConEtapas(viaje: Viaje, totalViajes: number): Parrafo[] {
    const captura = viaje.etapas.reduce((s, e) => s + e.capturaKg, 0);
    const descartado = viaje.etapas.reduce((s, e) => s + e.descarteKg, 0);
    const cantidad = viaje.etapas.reduce((s, e) => s + e.lances, 0);
    const titulo: Parrafo = [
        negrita(totalViajes > 1 ? `${ordinal(viaje.numero)} viaje: ` : 'El viaje: '),
        normal(`La captura total del viaje fue de ${numero(captura)} kg ${descarte(captura, descartado)} en ${lances(cantidad)}. Desglose de operaciones:`),
    ];

    const vinetas = viaje.etapas.map((e): Parrafo => {
        const { numero: n, tipo, fechaZarpada, fechaArribo } = e.etapa;
        const p: Parrafo = [
            normal('    • '),
            negrita(`Etapa ${n} (${tipo === 'EP' ? 'Prospección' : 'Comercial'} - ${diaMes(fechaZarpada)} al ${diaMes(fechaArribo ?? fechaZarpada)}): `),
        ];
        if (e.cuadrados.length) {
            const donde =
                e.cuadrados.length === 1
                    ? `el cuadrado estadístico ${e.cuadrados[0]}`
                    : `los cuadrados estadísticos: ${enumerar(e.cuadrados)}`;
            p.push(normal(`operó en ${donde}${cuadradosDestacados(e)}. `));
        }
        p.push(normal(`Captura: ${numero(e.capturaKg)} kg ${descarte(e.capturaKg, e.descarteKg)} en ${lances(e.lances)} durante ${plural(e.dias, 'día', 'días')}.`));
        return p;
    });
    return [titulo, ...vinetas];
}

function parrafoMuestras({ muestras }: ResumenMarea): Parrafo {
    const total = muestras.reduce((s, m) => s + m.captura + m.descarte, 0);
    const p: Parrafo = [normal(`Cantidad de muestras realizadas: ${plural(total, 'muestra total', 'muestras totales')}. `)];
    muestras.forEach((m, i) => {
        const partes = [m.captura ? `${numero(m.captura)} de captura` : '', m.descarte ? `${numero(m.descarte)} de descarte` : ''];
        p.push(
            normal(`${i ? ' – ' : ''}${nombre(m.especie)} `),
            cursiva(`(${m.especie.nombreCientifico})`),
            normal(`: ${partes.filter(Boolean).join(' y ')}`),
        );
    });
    p.push(normal('.'));
    return p;
}

export function redactarResumen(resumen: ResumenMarea): Parrafo[] {
    const { viajes, objetivos } = resumen;
    if (!viajes.length) return [];
    const periodos = viajes.map((v) => `desde el ${fecha(v.fechaInicio)} al ${fecha(v.fechaFin)}`);
    const pctDescarte = porcentaje(resumen.descarteKg, resumen.capturaKg);
    const textoDescarte = pctDescarte >= 99.9 ? '100' : pctDescarte <= 0 ? '0' : numero(pctDescarte, 2);

    const parrafos: Parrafo[] = [
        [normal(`El buque realizó ${viajes.length === 1 ? 'un viaje' : `${viajes.length} viajes`}, ${enumerar(periodos)}.`)],
        [
            normal(
                `Captura total de marea: ${numero(resumen.capturaKg)} kg, ${textoDescarte}% descarte, ${lances(resumen.lances)}, ${plural(resumen.dias, 'día pesca', 'días pesca')}.`,
            ),
        ],
    ];

    if (objetivos.length === 1) parrafos.push(parrafoObjetivo(objetivos[0], 'Especie objetivo: '), []);
    else if (objetivos.length > 1) {
        parrafos.push([normal('Especies objetivo:')], ...objetivos.map((o) => parrafoObjetivo(o, '    ')), []);
    }

    for (const viaje of viajes) {
        if (viaje.etapas.length === 1) parrafos.push(parrafoViaje(viaje.etapas[0], viaje.numero, viajes.length));
        else parrafos.push(...parrafosViajeConEtapas(viaje, viajes.length));
    }

    if (resumen.muestras.length) parrafos.push(parrafoMuestras(resumen));
    return parrafos;
}
