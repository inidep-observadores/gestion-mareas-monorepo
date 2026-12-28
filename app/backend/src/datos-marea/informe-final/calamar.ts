/** Lo propio del informe de calamar (poteras), que ControlMareas no contempla: propuesta a validar. */
import { ESTADIO_MAXIMO_CALAMAR, NOTAS_JORNADA } from '../../obs-domain';
import { numero, type Parrafo } from './narrativa';
import type { ArtePoterasInforme, BlockInforme, EspecieInforme, EtapaInforme, LanceInforme } from './tipos';

const suma = <T>(filas: T[], valor: (f: T) => number) => filas.reduce((s, f) => s + valor(f), 0);
const enumerar = (p: string[]) => (p.length < 2 ? (p[0] ?? '') : `${p.slice(0, -1).join(', ')} y ${p[p.length - 1]}`);
const cuantas = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`;

/** Máquinas, poteras y lámparas en una frase por tema; null si no se cargó la ficha. */
export function describirPoteras(a: ArtePoterasInforme | null | undefined): string | null {
    if (!a) return null;
    const frases: string[] = [];
    const maquinas = [
        a.maquinasSimples ? cuantas(a.maquinasSimples, 'máquina simple', 'máquinas simples') : '',
        a.maquinasDobles ? cuantas(a.maquinasDobles, 'máquina doble', 'máquinas dobles') : '',
    ].filter(Boolean);
    if (maquinas.length) frases.push(`El buque operó con ${enumerar(maquinas)}.`);
    if (a.poterasPorLinea) {
        const distancia = a.distanciaM ? `, separadas ${numero(a.distanciaM, a.distanciaM % 1 ? 2 : 0)} m entre sí` : '';
        frases.push(`Cada línea llevó ${cuantas(a.poterasPorLinea, 'potera', 'poteras')}${distancia}.`);
    }
    for (const ubicacion of ['cubierta', 'submarina'] as const) {
        const lamparas = a.lamparas
            .filter((l) => l.ubicacion === ubicacion)
            .map((l) =>
                [
                    l.cantidad === null ? '' : numero(l.cantidad),
                    l.color ?? '',
                    l.potenciaKw === null ? '' : `de ${numero(l.potenciaKw, l.potenciaKw % 1 ? 2 : 0)} kW`,
                ]
                    .filter(Boolean)
                    .join(' '),
            )
            .filter(Boolean);
        if (lamparas.length) frases.push(`Lámparas ${ubicacion === 'cubierta' ? 'de cubierta' : 'submarinas'}: ${lamparas.join('; ')}.`);
    }
    return frases.join(' ') || null;
}

/** Horas de pesca de la marea y días sin pesca por motivo. */
export function parrafoEsfuerzo(etapas: EtapaInforme[]): Parrafo {
    const horas = suma(etapas.flatMap((e) => e.lances), (l) => l.horas);
    const dias = etapas.flatMap((e) => e.diasSinPesca ?? []);
    const motivos = NOTAS_JORNADA.map((n) => ({ texto: n.texto, dias: dias.filter((d) => d.nota === n.codigo).length }))
        .filter((m) => m.dias)
        .map((m) => `${m.texto.toLowerCase()}: ${numero(m.dias)}`);
    const sinPesca = dias.length
        ? ` Hubo ${cuantas(dias.length, 'día', 'días')} sin pesca${motivos.length ? ` (${motivos.join(', ')})` : ''}.`
        : '';
    return [{ texto: `Horas de pesca: ${numero(horas, 2)}.${sinPesca}` }];
}

export interface FilaMadurez {
    estadio: number;
    machos: number;
    hembras: number;
}

export interface Madurez {
    especie: EspecieInforme;
    filas: FilaMadurez[];
    total: { machos: number; hembras: number };
}

/** Ejemplares por estadío y sexo de las muestras biológicas, por especie. */
export function madurez(lances: LanceInforme[]): Madurez[] {
    const porEspecie = new Map<string, { especie: EspecieInforme; ejemplares: { sexo: number; estadio: number }[] }>();
    for (const m of lances.flatMap((l) => l.muestras)) {
        if (!m.estadios?.length) continue;
        const grupo = porEspecie.get(m.especie.id) ?? { especie: m.especie, ejemplares: [] };
        grupo.ejemplares.push(...m.estadios);
        porEspecie.set(m.especie.id, grupo);
    }
    const maximo = Math.max(ESTADIO_MAXIMO_CALAMAR.macho, ESTADIO_MAXIMO_CALAMAR.hembra);
    return [...porEspecie.values()].map(({ especie, ejemplares }) => {
        const de = (sexo: number, estadio?: number) =>
            ejemplares.filter((e) => e.sexo === sexo && (estadio === undefined || e.estadio === estadio)).length;
        return {
            especie,
            filas: Array.from({ length: maximo }, (_, i) => ({ estadio: i + 1, machos: de(1, i + 1), hembras: de(2, i + 1) })),
            total: { machos: de(1), hembras: de(2) },
        };
    });
}

export interface FilaBlocks {
    producto: string;
    categoria: string | null;
    blocks: number;
    ejemplares: number;
    media: number;
    minimo: number;
    maximo: number;
}

/** Muestreo de blocks: largo de manto (cm) por producto y clasificación, sin separar sexos. */
export function resumenBlocks(blocks: BlockInforme[]): FilaBlocks[] {
    const grupos = new Map<string, BlockInforme[]>();
    for (const b of blocks) {
        const clave = JSON.stringify([b.producto, b.categoria]);
        grupos.set(clave, [...(grupos.get(clave) ?? []), b]);
    }
    return [...grupos.values()].map((grupo) => {
        const tallas = grupo.flatMap((b) => b.tallas).filter((t) => t.cantidad > 0);
        const ejemplares = suma(tallas, (t) => t.cantidad);
        return {
            producto: grupo[0].producto,
            categoria: grupo[0].categoria,
            blocks: grupo.length,
            ejemplares,
            media: ejemplares ? suma(tallas, (t) => t.talla * t.cantidad) / ejemplares : 0,
            minimo: ejemplares ? Math.min(...tallas.map((t) => t.talla)) : 0,
            maximo: ejemplares ? Math.max(...tallas.map((t) => t.talla)) : 0,
        };
    });
}
