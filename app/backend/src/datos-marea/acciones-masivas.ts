import { BadRequestException, ConflictException } from '@nestjs/common';
import { calcularCapturas, frecuenciasDeEjemplares, pesoEstimadoG, produccionDuplicada } from '../obs-domain';
import { ENTIDADES } from './campos-editables';
import { Fila, MotorCorreccion } from './motor-correccion';

/** Acciones sobre toda la marea (IC-MAS). Cada una es una sola operación: se previsualiza, se registra y se deshace entera. */
type Relaciones = Parameters<typeof pesoEstimadoG>[1];

const DIA = 86_400_000;
const mover = (fecha: Date | null, dias: number) => fecha && new Date(fecha.getTime() + dias * DIA);

/** IC-MAS-01: en todo dato de la marea que sea una especie. */
export function reemplazarEspecie(motor: MotorCorreccion, origenId: string, destinoId: string): void {
    if (origenId === destinoId) throw new BadRequestException('La especie de origen y la de destino no pueden ser la misma.');
    for (const { modelo, campos } of ENTIDADES.values()) {
        for (const campo of ['especieId', 'especieObjetivoId']) {
            if (!(campo in campos)) continue;
            for (const fila of motor.filas(modelo)) if (fila[campo] === origenId) motor.poner(modelo, fila.id, { [campo]: destinoId });
        }
    }
}

/** IC-MAS-02: los lances pasan a usar una sola red (o palangre) y las otras se quitan. Lo medido en cada lance no cambia. */
export function unificarArtes(motor: MotorCorreccion, tipo: 'red' | 'palangre', destinoId: string, origenIds: string[]): void {
    const [modelo, tabla, extension, campo] =
        tipo === 'red' ? (['ImpRed', 'imp_redes', 'ImpLanceArrastre', 'redId'] as const) : (['ImpPalangre', 'imp_palangres', 'ImpLancePalangre', 'palangreId'] as const);
    const destino = motor.exigir(modelo, destinoId);
    if (origenIds.includes(destinoId)) throw new BadRequestException('Lo que se conserva no puede estar entre lo que se reemplaza.');
    for (const id of new Set(origenIds)) {
        const origen = motor.exigir(modelo, id);
        if (tipo === 'red' && origen.arteId !== destino.arteId) {
            throw new ConflictException(`Las redes «${origen.nombre}» y «${destino.nombre}» son de artes distintas: no se pueden unificar.`);
        }
        for (const lance of motor.filas(extension)) if (lance[campo] === id) motor.poner(extension, lance.lanceId, { [campo]: destinoId });
        motor.eliminar(tabla, id);
    }
}

/**
 * IC-MAS-03. Sin `desde` corrige el factor en todo lo cargado. Con `desde`, el producto queda con los dos (BR-PRO-017):
 * lo anterior conserva el suyo y lo de ese día en adelante pasa al nuevo.
 */
export function cambiarFactor(motor: MotorCorreccion, id: string, factores: { factorConversionX100: number; factorBuqueX100?: number | null }, desde: Date | null): void {
    const actual = motor.exigir('ImpMareaProducto', id);
    const { factorConversionX100 } = factores;
    const factorBuqueX100 = factores.factorBuqueX100 === undefined ? actual.factorBuqueX100 : factores.factorBuqueX100;
    const hermanas = motor.filas('ImpMareaProducto').filter((p) => p.especieId === actual.especieId && p.productoId === actual.productoId);
    const mismo = hermanas.find((p) => p.id !== id && p.factorConversionX100 === factorConversionX100);

    if (!desde) {
        if (!mismo) return motor.poner('ImpMareaProducto', id, { factorConversionX100, factorBuqueX100 });
        pasarProduccion(motor, motor.filas('ImpProduccion').filter((r) => r.mareaProductoId === id), mismo);
        const categorias = motor.filas('ImpCategoriaBlock');
        for (const c of categorias.filter((x) => x.mareaProductoId === id)) {
            if (!categorias.some((x) => x.mareaProductoId === mismo.id && x.categoria === c.categoria)) motor.duplicar('ImpCategoriaBlock', c, { mareaProductoId: mismo.id });
        }
        for (const m of motor.filas('ImpMuestra')) if (m.mareaProductoId === id) motor.poner('ImpMuestra', m.id, { mareaProductoId: mismo.id });
        if (!actual.enDesuso) motor.poner('ImpMareaProducto', mismo.id, { enDesuso: false });
        motor.eliminar('imp_mareas_productos', id);
        return;
    }
    if (factorConversionX100 === actual.factorConversionX100) throw new BadRequestException('Es el mismo factor que ya tiene.');
    const destinoId = mismo?.id ?? motor.duplicar('ImpMareaProducto', actual, { factorConversionX100, factorBuqueX100, enDesuso: false });
    if (mismo) motor.poner('ImpMareaProducto', mismo.id, { factorBuqueX100, enDesuso: false });
    else for (const c of motor.filas('ImpCategoriaBlock')) if (c.mareaProductoId === id) motor.duplicar('ImpCategoriaBlock', c, { mareaProductoId: destinoId });
    const anteriores = new Set(hermanas.map((p) => p.id).filter((x) => x !== destinoId));
    pasarProduccion(motor, motor.filas('ImpProduccion').filter((r) => anteriores.has(r.mareaProductoId) && r.fecha && r.fecha >= desde), motor.exigir('ImpMareaProducto', destinoId));
    for (const x of anteriores) motor.poner('ImpMareaProducto', x, { enDesuso: true });
}

function pasarProduccion(motor: MotorCorreccion, registros: Fila[], destino: Fila): void {
    // BR-PRO-004: al juntarse con lo que ya usa ese factor no pueden quedar dos iguales
    const yaHay = motor.filas('ImpProduccion').filter((r) => r.mareaProductoId === destino.id);
    const juntos = [...yaHay, ...registros].map((r) => ({ ...r, fecha: r.fecha?.toISOString() ?? '', mareaProductoId: destino.id }));
    if (produccionDuplicada(juntos as unknown as Parameters<typeof produccionDuplicada>[0]).length) {
        throw new ConflictException('Hay producción del mismo día y categoría con los dos factores. Corríjala antes.');
    }
    for (const r of registros) motor.poner('ImpProduccion', r.id, { mareaProductoId: destino.id });
}

/** IC-MAS-04: el lance con todas sus fechas, las de sus muestras y las de su producción. */
export function desplazarFechas(motor: MotorCorreccion, desde: number, hasta: number, dias: number): void {
    const lances = motor.filas('ImpLance').filter((l) => l.nroLance >= desde && l.nroLance <= hasta);
    const elegidos = new Set(lances.map((l) => l.id));
    const enEtapa = (fila: Fila, fecha: Date | null) => ({ fecha, etapaId: motor.etapaDe(fecha)?.id ?? fila.etapaId });
    for (const l of lances) {
        motor.poner('ImpLance', l.id, { ...enEtapa(l, mover(l.fecha, dias)), fechaFin: mover(l.fechaFin, dias) });
        const palangre = motor.fila('ImpLancePalangre', l.id);
        if (palangre) motor.poner('ImpLancePalangre', l.id, { fechaFinFilado: mover(palangre.fechaFinFilado, dias), fechaVirado: mover(palangre.fechaVirado, dias) });
    }
    for (const m of motor.filas('ImpMuestra')) if (elegidos.has(m.lanceId)) motor.poner('ImpMuestra', m.id, { fechaToma: mover(m.fechaToma, dias) });
    for (const p of motor.filas('ImpProduccion')) if (elegidos.has(p.lanceId)) motor.poner('ImpProduccion', p.id, enEtapa(p, mover(p.fecha, dias)));
}

/**
 * IC-MAS-05: descartes cargados con la unidad equivocada. Con `conservarNumero` solo cambia la unidad (un 20 anotado como
 * kg que era 20 %); sin él, se pasa al valor equivalente.
 */
export function convertirDescartes(motor: MotorCorreccion, lanceIds: string[], tipoDestino: 0 | 1, conservarNumero: boolean): void {
    const pasados: number[] = [];
    for (const lanceId of new Set(lanceIds)) {
        const lance = motor.exigir('ImpLance', lanceId);
        const capturas = motor.filas('ImpCaptura').filter((c) => c.lanceId === lanceId);
        const { items } = calcularCapturas(capturas as unknown as Parameters<typeof calcularCapturas>[0], lance.capturaTotalG);
        capturas.forEach((c, i) => {
            if (c.tipoDatoDescarte === tipoDestino || !c.datoDescarteX100) return;
            const { descarteG, descartePorcentajeX100 } = items[i];
            const equivalente = tipoDestino === 0 ? descarteG != null && Math.round(descarteG / 10) : descartePorcentajeX100;
            const dato = conservarNumero ? c.datoDescarteX100 : equivalente;
            // Sin la captura no hay contra qué calcularlo: queda como está
            if (typeof dato !== 'number') return;
            if (tipoDestino === 1 && dato > 10_000) pasados.push(lance.nroLance);
            motor.poner('ImpCaptura', c.id, { tipoDatoDescarte: tipoDestino, datoDescarteX100: dato });
        });
    }
    if (pasados.length) {
        throw new ConflictException(`El descarte pasaría del 100 % en los lances ${[...new Set(pasados)].join(', ')}. Quítelos de la selección o corríjalos antes.`);
    }
}

export interface PesoDeMuestra {
    muestraId: string;
    especieId: string | null;
    pesoActualG: number | null;
    pesoEstimadoG: number | null;
    regeneraFrecuencias: boolean;
}

/** Peso de las muestras por la relación largo-peso. En las cargadas por ejemplares, además, las tallas que salen de ellos. */
export function recalcularPesos(motor: MotorCorreccion, muestraId: string | undefined, relacionesDe: (especieId: string) => Relaciones): PesoDeMuestra[] {
    const muestras = muestraId ? [motor.exigir('ImpMuestra', muestraId)] : motor.filas('ImpMuestra');
    return muestras.map((m) => {
        const ejemplares = m.cargaPorEjemplares ? motor.filas('ImpSubmuestra').filter((s) => s.muestraId === m.id) : [];
        if (ejemplares.length) {
            const { frecuencias, estadios, hayIndeterminados } = frecuenciasDeEjemplares(ejemplares, m as unknown as Parameters<typeof frecuenciasDeEjemplares>[1]);
            motor.guardar('imp_muestras', m.id, null, {
                frecuencias,
                frecuenciasEstadio: m.conEstadio ? estadios : [],
                ...(m.discriminaSexo ? { hayIndeterminados } : {}),
            });
        }
        const tallas = motor.filas('ImpMuestraDetalleTalla').filter((t) => t.muestraId === m.id);
        const relaciones = m.especieId ? relacionesDe(m.especieId) : [];
        const estimado = relaciones.length ? pesoEstimadoG(tallas as unknown as Parameters<typeof pesoEstimadoG>[0], relaciones, m.unidadTalla) : null;
        if (estimado !== null && Number.isFinite(estimado)) motor.poner('ImpMuestra', m.id, { pesoMuestraG: estimado });
        return { muestraId: m.id, especieId: m.especieId, pesoActualG: m.pesoMuestraG, pesoEstimadoG: estimado, regeneraFrecuencias: ejemplares.length > 0 };
    });
}

export interface RenglonDeProduccion {
    mareaProductoId: string;
    categoria: string | null;
    cajas?: number | null;
    bolsas?: number | null;
    piezas?: number | null;
    pesoG?: number | null;
}

/** La producción de un día (o de un lance en ese día), un renglón por producto y categoría. Un renglón vacío se borra. */
export function guardarProduccionDelDia(motor: MotorCorreccion, fecha: string, lanceId: string | null, renglones: RenglonDeProduccion[]): void {
    const dia = motor.filas('ImpProduccion').filter((r) => r.lanceId === lanceId && r.fecha?.toISOString().startsWith(fecha));
    for (const { mareaProductoId, categoria, cajas = null, bolsas = null, piezas = null, pesoG = null } of renglones) {
        const propia = categoria?.trim() || null;
        const actual = dia.find((r) => r.mareaProductoId === mareaProductoId && (r.categoria ?? null) === propia);
        if (!cajas && !bolsas && !piezas && !pesoG) {
            if (actual) motor.eliminar('imp_producciones', actual.id);
            continue;
        }
        motor.guardar('imp_producciones', actual?.id ?? null, null, { fecha, mareaProductoId, categoria: propia, cajas, bolsas, piezas, pesoG, lanceId });
    }
}
