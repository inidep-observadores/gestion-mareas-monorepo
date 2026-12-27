import { calcularCapturas } from '../obs-domain/captura';
import { capturaCalamarG, pesoMuestraCalamarG } from '../obs-domain/calamar';
import type { Fila, MotorCorreccion } from './motor-correccion';

/** Lo que hace falta de los catálogos: cuál es el calamar y qué producto es cada uno. */
export interface CatalogoCalamar {
    illexId: string;
    codigoProducto: (productoId: string) => string;
}

/**
 * Como OBS 2027, en poteras la captura de calamar no se carga: sale de los blocks del lance, la muestra biológica y el
 * descarte de producción. Se recalcula solo en los lances donde la corrección cambió alguno de esos datos, para no tocar
 * lo que llegó en el archivo.
 */
export function recalcularCalamar(motor: MotorCorreccion, catalogo: CatalogoCalamar): void {
    if (motor.marea.tipoArte !== 'poteras') return;
    for (const lance of motor.filas('ImpLance')) {
        const ahora = datosDe(motor, lance.id, catalogo, (modelo) => motor.filas(modelo));
        const antes = datosDe(motor, lance.id, catalogo, (modelo) => motor.filasAntes(modelo));
        if (ahora.huella === antes.huella) continue;

        const otrasG = ahora.otras.length ? calcularCapturas(ahora.otras as Parameters<typeof calcularCapturas>[0], null).capturaG : null;
        // En centésimos de kg, como toda captura
        const datoX100 = Math.round((capturaCalamarG(ahora) ?? 0) / 10);
        const [actual, ...sobran] = ahora.calamar;
        for (const fila of sobran) motor.eliminar('imp_capturas', fila.id);
        if (datoX100) {
            motor.guardar('imp_capturas', actual?.id ?? null, lance.id, {
                especieId: catalogo.illexId, numeroOrden: 0, tipoDatoCaptura: 0, datoCapturaX100: datoX100,
                tipoDatoDescarte: 0, datoDescarteX100: Math.round((ahora.descarteProduccionG ?? 0) / 10),
            });
        } else if (actual) motor.eliminar('imp_capturas', actual.id);
        motor.poner('ImpLance', lance.id, { capturaTotalG: datoX100 || otrasG !== null ? datoX100 * 10 + (otrasG ?? 0) : null });
    }
}

function datosDe(motor: MotorCorreccion, lanceId: string, { illexId, codigoProducto }: CatalogoCalamar, filas: (modelo: string) => Fila[]) {
    const lance = filas('ImpLance').find((l) => l.id === lanceId);
    const productos = new Map(filas('ImpMareaProducto').map((p) => [p.id, p]));
    const produccion = filas('ImpProduccion')
        .filter((r) => r.lanceId === lanceId && productos.get(r.mareaProductoId)?.especieId === illexId)
        .map((r) => {
            const p = productos.get(r.mareaProductoId)!;
            return { producto: codigoProducto(p.productoId), pesoG: (r.pesoG ?? 0) as number, factorConversionX100: p.factorConversionX100 as number | null };
        });
    const muestras = filas('ImpMuestra').filter((m) => m.lanceId === lanceId && m.especieId === illexId && m.origen === 0);
    const pesos = muestras.flatMap((m) => pesoMuestraCalamarG(filas('ImpSubmuestra').filter((e) => e.muestraId === m.id), m.pesoMuestraG) ?? []);
    const capturas = filas('ImpCaptura').filter((c) => c.lanceId === lanceId);
    const calamar = capturas.filter((c) => c.especieId === illexId);
    const otras = capturas.filter((c) => c.especieId !== illexId);
    const datos = {
        produccion,
        pesoMuestraG: pesos.length ? pesos.reduce((s, p) => s + p, 0) : null,
        descarteProduccionG: (lance?.descarteTotalG ?? null) as number | null,
    };
    const dato = (c: Fila) => [c.especieId, c.tipoDatoCaptura, c.datoCapturaX100, c.tipoDatoDescarte, c.datoDescarteX100];
    // El registro de calamar también cuenta: si lo cambiaron o lo quitaron, se repone
    const huella = JSON.stringify([
        produccion.map((p) => JSON.stringify(p)).sort(), datos.pesoMuestraG, datos.descarteProduccionG,
        otras.map((c) => JSON.stringify(dato(c))).sort(), calamar.map((c) => JSON.stringify(dato(c))).sort(),
    ]);
    return { ...datos, calamar, otras, huella };
}
