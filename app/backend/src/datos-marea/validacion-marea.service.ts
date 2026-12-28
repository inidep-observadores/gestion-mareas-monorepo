import { Injectable } from '@nestjs/common';
import { relacionesDeMarea } from './curva-largo-peso';
import { PrismaService } from '../prisma/prisma.service';
import { armarMarea } from './armado-marea';
import { HallazgoDeMarea, revisarMarea } from './reglas-marea';
import { rangoDelTrack, revisarTrack } from './validacion-track';
import { ARBOL, nodosDe, nombreDelegado } from './volcado-marea';

export interface HallazgoUbicado extends HallazgoDeMarea {
    aceptada?: boolean;
    comentarioAceptacion?: string;
}

export interface ResultadoValidacionLote {
    loteId: string;
    errores: HallazgoUbicado[];
    advertencias: HallazgoUbicado[];
    /** Controles propios de SIGMA que OBS 2027 no aplica: se informan aparte y no cuentan para consolidar. */
    propias: HallazgoUbicado[];
    resumen: {
        totalErrores: number;
        totalAdvertencias: number;
        advertenciasPendientes: number;
        aptoParaConsolidar: boolean;
    };
}

interface AdvertenciaAceptada {
    codigoRegla: string;
    tabla: string;
    registroId: string | null;
    campo: string | null;
    mensaje: string;
    comentario: string;
}

/** Tablas que ninguna regla mira: los historiales, la bitácora y las imágenes, que además pesan. */
const SIN_REGLAS = ['ImpCambioDato', 'ImpCorreccion', 'ImpNotaBitacora', 'ImpCotaPozo', 'ImpCroquisPozo'];

const hoyEnArgentina = () => new Date().toLocaleDateString('sv', { timeZone: 'America/Argentina/Buenos_Aires' });

/** El mensaje forma parte de la clave: si el dato cambia, la aceptación anterior ya no vale. */
const claveDeAdvertencia = (codigo: string, tabla: string, registroId: string | null | undefined, campo: string | null | undefined, mensaje: string) =>
    JSON.stringify([codigo, tabla, registroId ?? null, campo ?? null, mensaje]);

@Injectable()
export class ValidacionMareaService {
    constructor(private readonly prisma: PrismaService) {}

    /** Revisa la marea del área de trabajo con las reglas de OBS 2027 (reglas-marea.ts). */
    async validarLote(loteId: string): Promise<ResultadoValidacionLote> {
        const lote = await this.prisma.loteImportacion.findUnique({
            where: { id: loteId },
            include: { marea: true, artes: true, advertenciasAceptadas: true },
        });
        if (!lote) return this.sinDatos(loteId, 'SYS-001', 'No se encontró el lote de importación.', 'lotes_importacion');

        const nodos = nodosDe(ARBOL).filter((n) => !SIN_REGLAS.includes(n.modelo));
        const [tablas, equivalencias, especies, productos, grupos] = await Promise.all([
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            Promise.all(nodos.map(async ({ modelo }): Promise<[string, any[]]> => [modelo, await (this.prisma as any)[nombreDelegado(modelo)].findMany({ where: { loteId } })])),
            this.prisma.catalogoEquivalencia.findMany({ where: { entidad: 'arte' }, orderBy: { obsUuid: 'desc' } }),
            this.prisma.especie.findMany({ select: { id: true, codigoInidep: true, nombreVulgar: true } }),
            this.prisma.productoPesquero.findMany({ select: { id: true, codigo: true } }),
            this.prisma.grupoContenidoGastrico.findMany({ select: { codigo: true } }),
        ]);
        const filas = new Map(tablas);
        if (!filas.get(ARBOL.modelo)!.length) {
            return this.sinDatos(loteId, 'BR-MAR-000', 'El lote no tiene los datos generales de la marea.', 'imp_mareas_datos');
        }

        // Hay reglas propias de algunas artes: se reconocen por el identificador de OBS 2027
        const arteDeObs = new Map(equivalencias.map((e) => [e.sigmaId, e.obsUuid]));
        const enObs = (arteId: string) => arteDeObs.get(arteId) ?? arteId;
        const marea = armarMarea({
            cabecera: {
                id: loteId,
                anioInidep: lote.marea.anioMarea,
                numeroInidep: lote.marea.nroMarea,
                buqueId: lote.marea.buqueId,
                artes: lote.artes.map((a) => enObs(a.arteId)),
            },
            filas,
            traducir: (entidad, sigmaId) => (entidad === 'arte' ? enObs(sigmaId) : sigmaId),
        });

        const porId = new Map(especies.map((e) => [e.id, e]));
        const codigoDeProducto = new Map(productos.map((p) => [p.id, p.codigo]));
        const muestreadas = new Set(filas.get('ImpMuestra')!.flatMap((m: { especieId: string | null }) => porId.get(m.especieId ?? '')?.codigoInidep ?? []));
        const relaciones = muestreadas.size
            ? await this.prisma.relacionLargoPeso.findMany({ where: { codigoEspecie: { in: [...muestreadas] as string[] } } })
            : [];

        // Se puede desactivar en la marea: según la época, el recurso no sigue la relación del catálogo
        const controlaLargoPeso = filas.get(ARBOL.modelo)![0].controlLargoPeso !== false;
        const curvas: string | null = filas.get(ARBOL.modelo)![0].curvasLargoPeso;
        const { hallazgos, propios } = revisarMarea(
            marea,
            {
                especie: (id) => porId.get(id),
                producto: (id) => codigoDeProducto.get(id),
                // Las curvas propias de la marea van primero: son del sexo y ganan a la del catálogo
                relaciones: (codigo) =>
                    controlaLargoPeso ? [...relacionesDeMarea(curvas, codigo), ...relaciones.filter((r) => r.codigoEspecie === codigo)] : [],
                gruposContenido: new Set(grupos.map((g) => g.codigo)),
            },
            hoyEnArgentina(),
        );
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const lances: any[] = marea.etapas.flatMap((e: any) => e.lances);
        const rango = rangoDelTrack(lances);
        const puntos = rango
            ? await this.prisma.buqueTrayectoriaPunto.findMany({
                  where: { buqueId: lote.marea.buqueId, timestamp: { gte: rango.desde, lte: rango.hasta } },
                  select: { timestamp: true, lat: true, lon: true },
              })
            : [];
        const delTrack = revisarTrack(lances, puntos, loteId);

        return armarResultado(loteId, hallazgos, [...propios, ...delTrack], lote.advertenciasAceptadas);
    }

    private sinDatos(loteId: string, codigo: string, mensaje: string, tabla: string): ResultadoValidacionLote {
        return armarResultado(loteId, [{ codigo, nivel: 'error', mensaje, tabla, modulo: 'marea', registroId: loteId }], [], []);
    }
}

export function armarResultado(
    loteId: string,
    hallazgos: HallazgoDeMarea[],
    propias: HallazgoDeMarea[],
    aceptadas: AdvertenciaAceptada[],
): ResultadoValidacionLote {
    const motivos = new Map(aceptadas.map((a) => [claveDeAdvertencia(a.codigoRegla, a.tabla, a.registroId, a.campo, a.mensaje), a.comentario]));
    const errores = hallazgos.filter((h) => h.nivel === 'error');
    const advertencias = hallazgos
        .filter((h) => h.nivel === 'advertencia')
        .map((h): HallazgoUbicado => {
            const motivo = motivos.get(claveDeAdvertencia(h.codigo, h.tabla, h.registroId, h.campo, h.mensaje));
            return { ...h, aceptada: motivo !== undefined, comentarioAceptacion: motivo };
        });
    return {
        loteId,
        errores,
        advertencias,
        propias,
        resumen: {
            totalErrores: errores.length,
            totalAdvertencias: advertencias.length,
            advertenciasPendientes: advertencias.filter((a) => !a.aceptada).length,
            aptoParaConsolidar: errores.length === 0,
        },
    };
}
