/** Lleva una marea consolidada a la forma que usan los cálculos del informe. */
import type { Prisma } from '@prisma/client';
import {
    armarPosicion,
    calcularCapturas,
    duracionMinutos,
    gradosDecimales,
    posicionFinal,
    posicionInicial,
    reposoMinutos,
    type DatosLance,
    type DatosPalangre,
} from '../../obs-domain';
import { unidadDeTalla } from './calculos';
import type { DatosInforme, EspecieInforme, FrecuenciaInforme, LanceInforme, MuestraInforme } from './tipos';

export const INCLUIR_PARA_INFORME = {
    buque: true,
    observadorPrincipal: true,
    pesqueria: true,
    artePrincipal: true,
    datos: {
        include: {
            artePoteras_marea: {
                include: { lamparaPotera_artePoteras: { orderBy: [{ ubicacion: 'asc' }, { orden: 'asc' }] } },
            },
            informeMarea_marea: true,
            etapaObservada_marea: {
                orderBy: { numero: 'asc' },
                include: {
                    mareaEtapa: true,
                    puertoZarpada: true,
                    puertoArribo: true,
                    especieObjetivo: true,
                    jornadaSinPesca_etapa: { orderBy: { fecha: 'asc' } },
                    lance_etapa: {
                        orderBy: { nroLance: 'asc' },
                        include: {
                            lancePalangre_lance: true,
                            lancePotera_lance: true,
                            captura_lance: { orderBy: { numeroOrden: 'asc' }, include: { especie: true } },
                            muestra_lance: {
                                orderBy: { numeroOrden: 'asc' },
                                include: {
                                    especie: true,
                                    mareaProducto: { include: { producto: true } },
                                    muestraDetalleTalla_muestra: true,
                                    submuestra_muestra: true,
                                },
                            },
                        },
                    },
                    produccion_etapa: { include: { mareaProducto: { include: { especie: true, producto: true } } } },
                },
            },
        },
    },
} satisfies Prisma.MareaInclude;

export type MareaParaInforme = Prisma.MareaGetPayload<{ include: typeof INCLUIR_PARA_INFORME }>;

type EtapaDb = NonNullable<MareaParaInforme['datos']>['etapaObservada_marea'][number];
type LanceDb = EtapaDb['lance_etapa'][number];
type MuestraDb = LanceDb['muestra_lance'][number];

const dia = (d: Date) => d.toISOString().slice(0, 10);
const diaONulo = (d: Date | null) => (d ? dia(d) : null);

const especie = (e: EspecieInforme): EspecieInforme => ({
    id: e.id,
    codigoInidep: e.codigoInidep,
    nombreCientifico: e.nombreCientifico,
    nombreVulgar: e.nombreVulgar,
});

function muestra(m: MuestraDb): MuestraInforme {
    const unidad = unidadDeTalla(m.especie.codigoInidep);
    // De la unidad en que se midió a la del informe
    const factor = m.unidadTalla === unidad ? 1 : unidad === 'mm' ? 10 : 0.1;
    let frecuencias: FrecuenciaInforme[] = m.muestraDetalleTalla_muestra.map((f) => ({
        talla: (f.tallaX10 / 10) * factor,
        machos: f.machos,
        hembras: f.hembras,
        indeterminados: f.indeterminados,
    }));
    // Muestras cargadas por ejemplar, sin frecuencias guardadas
    if (!frecuencias.length) {
        frecuencias = m.submuestra_muestra
            .filter((s) => s.largoTotalMm !== null)
            .map((s) => ({
                talla: unidad === 'mm' ? s.largoTotalMm! : Math.floor(s.largoTotalMm! / 10),
                machos: s.sexo === 1 ? 1 : 0,
                hembras: s.sexo === 2 ? 1 : 0,
                indeterminados: s.sexo === 1 || s.sexo === 2 ? 0 : 1,
            }));
    }
    return {
        especie: especie(m.especie),
        descarte: m.origen === 1 || m.tipo === 2,
        modoMedicion: m.modoMedicion,
        frecuencias,
        // La madurez por estadío se informa solo del calamar
        estadios: m.especie.codigoInidep?.startsWith('5702')
            ? m.submuestra_muestra.flatMap((s) => (s.sexo && s.estadio ? [{ sexo: s.sexo, estadio: s.estadio }] : []))
            : [],
    };
}

function lance(l: LanceDb, avisos: string[]): LanceInforme {
    const p = l.lancePalangre_lance;
    const base: DatosLance = {
        nroLance: l.nroLance,
        fecha: dia(l.fecha),
        horaIni: l.horaIni,
        fechaFin: diaONulo(l.fechaFin),
        horaFin: l.horaFin,
        gradosLatIni: l.gradosLatIni,
        minutosLatIniX100: l.minutosLatIniX100,
        gradosLonIni: l.gradosLonIni,
        minutosLonIniX100: l.minutosLonIniX100,
        gradosLatFin: l.gradosLatFin,
        minutosLatFinX100: l.minutosLatFinX100,
        gradosLonFin: l.gradosLonFin,
        minutosLonFinX100: l.minutosLonFinX100,
    };
    const palangre: DatosPalangre | null = p && {
        ...p,
        fechaFinFilado: diaONulo(p.fechaFinFilado),
        fechaVirado: diaONulo(p.fechaVirado),
    };

    // En palangre el área es la del fin del virado; si falta, el comienzo del virado o del lance
    const posicion = palangre
        ? (posicionFinal(base) ??
          armarPosicion(p!.gradosLatIniVirado, p!.minutosLatIniViradoX100, p!.gradosLonIniVirado, p!.minutosLonIniViradoX100) ??
          posicionInicial(base))
        : posicionInicial(base);
    const potera = l.lancePotera_lance;
    const minutos = potera ? potera.minutosPesca : palangre ? reposoMinutos(base, palangre) : duracionMinutos(base);
    if (potera && (!potera.numeroLineas || !potera.minutosPesca)) {
        avisos.push(`Lance ${l.nroLance}: faltan líneas o tiempo de pesca; el rendimiento por línea y hora queda sobrestimado.`);
    }

    const calculo = calcularCapturas(
        l.captura_lance.map((c) => ({
            especieId: c.especieId,
            tipoDatoCaptura: c.tipoDatoCaptura as 0 | 1 | 2,
            datoCapturaX100: c.datoCapturaX100,
            tipoDatoDescarte: c.tipoDatoDescarte as 0 | 1,
            datoDescarteX100: c.datoDescarteX100,
            piezas: c.piezas,
        })),
        l.capturaTotalG,
    );
    if (calculo.items.some((c) => c.capturaG === null)) {
        avisos.push(`Lance ${l.nroLance}: falta la captura total; no se pudo calcular la captura de alguna especie.`);
    }
    if (!posicion) avisos.push(`Lance ${l.nroLance}: sin posición; figura como «S/D» en la captura por área.`);
    if (palangre && !p!.anzuelosTotal) {
        avisos.push(`Lance ${l.nroLance}: faltan los anzuelos; los rendimientos por mil anzuelos quedan sobrestimados.`);
    }
    if (minutos === null) avisos.push(`Lance ${l.nroLance}: faltan horas; no suma al tiempo de pesca.`);

    return {
        numero: l.nroLance,
        fecha: base.fecha,
        cuadrado: posicion ? String(posicion.latitud.grados * 100 + posicion.longitud.grados) : null,
        posicion: posicion && { latitud: -gradosDecimales(posicion.latitud), longitud: -gradosDecimales(posicion.longitud) },
        horas: Math.max(0, minutos ?? 0) / 60,
        anzuelos: p?.anzuelosTotal ?? null,
        lineas: potera?.numeroLineas ?? null,
        capturas: l.captura_lance.map((c, i) => ({
            especie: especie(c.especie),
            capturaKg: (calculo.items[i].capturaG ?? 0) / 1000,
            descarteKg: (calculo.items[i].descarteG ?? 0) / 1000,
            piezas: c.piezas ?? 0,
        })),
        // Las muestras de producción (cajas y blocks) no son de captura ni de descarte
        muestras: l.muestra_lance.filter((m) => m.origen !== 2).map(muestra),
    };
}

const nombreTipoBuque = (tipo: string | null) => (tipo ? tipo[0].toUpperCase() + tipo.slice(1) : null);

export function armarDatosInforme(marea: MareaParaInforme): DatosInforme {
    if (!marea.datos) throw new Error('La marea no tiene datos consolidados.');
    const avisos: string[] = [];
    const etapas = marea.datos.etapaObservada_marea.map((e) => {
        if (!e.fechaArribo) avisos.push(`Etapa ${e.numero}: falta la fecha de arribo.`);
        if (!e.especieObjetivo) avisos.push(`Etapa ${e.numero}: falta la especie objetivo.`);
        return {
            numero: e.numero,
            tipo: e.mareaEtapa?.tipoEtapa ?? null,
            puertoZarpada: e.puertoZarpada?.nombre ?? null,
            puertoArribo: e.puertoArribo?.nombre ?? null,
            fechaZarpada: dia(e.fechaZarpada),
            fechaArribo: diaONulo(e.fechaArribo),
            especieObjetivo: e.especieObjetivo ? especie(e.especieObjetivo) : null,
            lances: e.lance_etapa.map((l) => lance(l, avisos)),
            produccion: e.produccion_etapa.map((p) => ({
                especie: especie(p.mareaProducto.especie),
                producto: p.mareaProducto.producto.codigo,
                categoria: p.categoria,
                kg: (p.pesoG ?? 0) / 1000,
                factor: p.mareaProducto.factorConversionX100 === null ? null : p.mareaProducto.factorConversionX100 / 100,
                blocks: p.cajas,
            })),
            blocks: e.lance_etapa.flatMap((l) =>
                l.muestra_lance
                    .filter((m) => m.origen === 2 && m.mareaProducto)
                    .map((m) => ({
                        producto: m.mareaProducto!.producto.codigo,
                        categoria: m.categoria,
                        tallas: m.muestraDetalleTalla_muestra.map((f) => ({
                            talla: (f.tallaX10 / 10) * (m.unidadTalla === 'mm' ? 0.1 : 1),
                            cantidad: f.machos + f.hembras + f.indeterminados,
                        })),
                    })),
            ),
            diasSinPesca: e.jornadaSinPesca_etapa.map((j) => ({ fecha: dia(j.fecha), nota: j.nota })),
        };
    });

    if (!etapas.some((e) => e.produccion.length)) {
        avisos.push('No hay producción cargada: el resumen no puede determinar las especies objetivo.');
    }
    if (marea.iniciaEnProspeccion && !etapas.some((e) => e.tipo === 'EP')) {
        avisos.push('La marea figura iniciada en prospección, pero ninguna etapa está marcada como prospección.');
    }

    const cabecera = {
        observadorCodigo: marea.observadorPrincipal?.codigoInterno ?? null,
        buqueCodigo: marea.buque.codigoInterno,
        esloraM: marea.buque.esloraM === null ? null : Number(marea.buque.esloraM),
        potenciaHp: marea.buque.potenciaHp,
        // El de la marea (congelador | fresquero); el del padrón de buques es un código
        tipoBuque: nombreTipoBuque(marea.datos.tipoBuque),
        pesqueria: marea.pesqueria?.nombre ?? null,
        arte: marea.artePrincipal?.nombre ?? null,
    };
    if (cabecera.observadorCodigo === null) avisos.push('La marea no tiene observador con código interno.');
    if (cabecera.buqueCodigo === null) avisos.push('El buque no tiene código interno.');
    if (cabecera.esloraM === null) avisos.push('El buque no tiene eslora cargada.');
    if (cabecera.potenciaHp === null) avisos.push('El buque no tiene potencia cargada.');

    const t = marea.datos.informeMarea_marea;
    const textos = {
        descripcionArtes: t?.descripcionArtes || null,
        operatoria: t?.operatoria || null,
        tratamientoCaptura: t?.tratamientoCaptura || null,
        origenDatos: t?.origenDatos || null,
        metodologiaEstimacion: t?.metodologiaEstimacion || null,
        metodologiaMuestreo: t?.metodologiaMuestreo || null,
        planta: t?.planta || null,
        comentariosFinales: t?.comentariosFinales || null,
    };

    const a = marea.datos.artePoteras_marea;
    const poteras = a && {
        maquinasSimples: a.maquinasSimples,
        maquinasDobles: a.maquinasDobles,
        poterasPorLinea: a.poterasPorLinea,
        distanciaM: a.distanciaPoterasMX100 === null ? null : a.distanciaPoterasMX100 / 100,
        lamparas: a.lamparaPotera_artePoteras.map((l) => ({
            ubicacion: l.ubicacion,
            cantidad: l.cantidad,
            color: l.color,
            potenciaKw: l.potenciaKwX100 === null ? null : l.potenciaKwX100 / 100,
        })),
    };
    const calamar = marea.datos.tipoArte === 'poteras';
    if (calamar && !poteras) avisos.push('No está cargada la ficha de poteras (máquinas y lámparas).');

    return { calamar, poteras, cabecera, textos, anio: marea.anioMarea, numero: marea.nroMarea, palangre: marea.datos.tipoArte === 'palangre', etapas, avisos };
}
