import { RelacionLargoPeso } from '../obs-domain';
import { CODIGO_ILLEX } from '../obs-domain/calamar';

/**
 * Control largo-peso del calamar con la curva de cada marea (docs/Propuesta control largo-peso calamar.md). Es propio de
 * SIGMA: la curva única del catálogo marca a un macho de cada tres. Se calcula una vez y queda guardada en la marea.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export const MINIMO_EJEMPLARES = 100;
const EXPONENTE = { desde: 2, hasta: 4 };
const ATIPICO = 0.3;

export interface CurvaSexo {
    sexo: 1 | 2;
    /** Null si no alcanzan los ejemplares o la curva no es creíble: vale la del catálogo. */
    paramA: string | null;
    paramB: string | null;
    usados: number;
    apartados: number;
    /** Cuánto más (o menos) pesa esta curva que la del catálogo, en la mediana de la marea. */
    diferenciaPct: number | null;
}

export type RelacionDeMarea = RelacionLargoPeso & { propia?: boolean };

interface Punto {
    /** Largo de manto en cm y peso en g, como en la relación del catálogo. */
    largo: number;
    peso: number;
}

/** Mínimos cuadrados sobre ln P = ln a + b·ln L. */
function ajustar(puntos: Punto[]): { a: number; b: number } | null {
    if (puntos.length < 2) return null;
    const x = puntos.map((p) => Math.log(p.largo));
    const y = puntos.map((p) => Math.log(p.peso));
    const media = (v: number[]) => v.reduce((s, n) => s + n, 0) / v.length;
    const [mx, my] = [media(x), media(y)];
    const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0);
    if (!sxx) return null;
    const b = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / sxx;
    return { a: Math.exp(my - b * mx), b };
}

const mediana = (v: number[]) => {
    const o = [...v].sort((a, b) => a - b);
    return (o[(o.length - 1) >> 1] + o[o.length >> 1]) / 2;
};

function curvaDe(sexo: 1 | 2, puntos: Punto[], catalogo: RelacionLargoPeso[]): CurvaSexo {
    // Se aparta lo muy atípico y se vuelve a ajustar, para que los errores de carga no muevan la curva
    const primera = ajustar(puntos);
    const limpios = primera ? puntos.filter((p) => Math.abs(p.peso / (primera.a * p.largo ** primera.b) - 1) <= ATIPICO) : puntos;
    const curva = ajustar(limpios);
    const sirve = !!curva && limpios.length >= MINIMO_EJEMPLARES && curva.b >= EXPONENTE.desde && curva.b <= EXPONENTE.hasta;

    const r = catalogo.find((c) => c.sexo === sexo) ?? catalogo.find((c) => c.sexo === 0);
    const diferenciaPct = sirve && r ? Math.round((mediana(puntos.map((p) => (curva!.a * p.largo ** curva!.b) / (Number(r.paramA) * p.largo ** Number(r.paramB)))) - 1) * 100) : null;

    return {
        sexo,
        paramA: sirve ? curva!.a.toPrecision(6) : null,
        paramB: sirve ? curva!.b.toFixed(4) : null,
        usados: limpios.length,
        apartados: puntos.length - limpios.length,
        diferenciaPct,
    };
}

/** Las curvas de machos y hembras de la marea, a partir de las filas del área de corrección. Null si no hay calamar. */
export function calcularCurvas(filas: (modelo: string) => any[], illexId: string, catalogo: RelacionLargoPeso[]): CurvaSexo[] | null {
    const poteras = filas('ImpMareaDatos')[0]?.tipoArte === 'poteras';
    // Las mismas muestras que controla BR-SUB-012: las biológicas y las medidas con el largo habitual
    const muestras = new Set(
        filas('ImpMuestra')
            .filter((m) => m.especieId === illexId && m.origen !== 2)
            .filter((m) => poteras || m.modoMedicion === 0 || (m.cargaPorEjemplares && m.unidadTalla === 'mm' && m.origen === 0))
            .map((m) => m.id),
    );
    const ejemplares = filas('ImpSubmuestra').filter((e) => muestras.has(e.muestraId) && e.largoTotalMm > 0 && e.pesoTotalGX10 > 0);
    if (!ejemplares.length) return null;
    return ([1, 2] as const).map((sexo) =>
        curvaDe(sexo, ejemplares.filter((e) => e.sexo === sexo).map((e) => ({ largo: e.largoTotalMm / 10, peso: e.pesoTotalGX10 / 10 })), catalogo),
    );
}

/** Las curvas guardadas, como relaciones largo-peso: ganan a la del catálogo porque son del sexo. */
export function relacionesDeMarea(guardadas: string | null | undefined, codigoEspecie: string): RelacionDeMarea[] {
    if (!guardadas || codigoEspecie !== CODIGO_ILLEX) return [];
    return (JSON.parse(guardadas) as CurvaSexo[]).flatMap((c) =>
        c.paramA && c.paramB ? [{ sexo: c.sexo, paramA: c.paramA, paramB: c.paramB, tipoMedida: 'LM', propia: true }] : [],
    );
}
