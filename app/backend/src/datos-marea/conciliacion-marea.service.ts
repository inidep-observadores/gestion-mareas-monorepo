import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { LoteEstado, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ConciliarCatalogosDto } from './dto/importar-marea.dto';
import { ArchivoMarea, CLAVE_DEL_ARCHIVO, CatalogosDelLote } from './archivo-marea';
import { EntidadCatalogo, Equivalencias, TABLA_ARTES, modeloDeTabla } from './volcado-marea';

/** Fila del catálogo de OBS 2027 sin equivalente en SIGMA, con lo necesario para que el usuario la reconozca. */
export interface PendienteConciliacion {
    entidad: EntidadCatalogo;
    obsUuid: string;
    descripcion: string;
    clave: string | null;
    /** En cuántos datos de la marea aparece. */
    usos: number;
    /** Lo que ya se eligió para otra marea, si se concilió después de recibir esta. */
    sugeridoId: string | null;
}

export interface OpcionCatalogo {
    id: string;
    etiqueta: string;
}

export function normalizarTexto(valor?: string | null): string {
    return (valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}

/** Alcanza con que coincida la matrícula o el nombre. */
export function esElMismoBuque(obs: { nombre: string; matricula: string | null }, sigma: { nombreBuque: string; matricula: string | null }): boolean {
    return (
        normalizarTexto(obs.matricula) === normalizarTexto(sigma.matricula) || normalizarTexto(obs.nombre) === normalizarTexto(sigma.nombreBuque)
    );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const DESCRIBIR: Record<EntidadCatalogo, (fila: any) => { descripcion: string; clave: string | null }> = {
    especie: (e) => ({ descripcion: `${e.nombreVulgar} (${e.nombreCientifico})`, clave: e.codigoInidep }),
    puerto: (p) => ({ descripcion: p.nombre, clave: p.codigo }),
    arte: (a) => ({ descripcion: a.nombre, clave: null }),
    producto: (p) => ({ descripcion: p.descripcion || p.codigo, clave: p.codigo }),
};

@Injectable()
export class ConciliacionMareaService {
    constructor(private readonly prisma: PrismaService) {}

    /**
     * Equivalencias de los catálogos que trae el archivo: las recordadas y, sin ellas, las que se reconocen por una
     * clave que identifica. Lo demás no se adivina: queda para que lo elija el usuario. Los productos propios de la marea
     * no se buscan: su código puede coincidir con el de otro producto.
     */
    async resolverCatalogos(catalogos: ArchivoMarea['catalogos']): Promise<Equivalencias> {
        const [recordadas, especies, puertos, productos] = await Promise.all([
            this.prisma.catalogoEquivalencia.findMany(),
            this.prisma.especie.findMany({ select: { id: true, codigoInidep: true, nombreCientifico: true } }),
            this.prisma.puerto.findMany({ select: { id: true, codigoInterno: true, nombre: true } }),
            this.prisma.productoPesquero.findMany({ where: { mareaId: null }, select: { id: true, codigo: true } }),
        ]);
        const guardadas = new Map(recordadas.map((e) => [`${e.entidad}:${e.obsUuid}`, e.sigmaId]));
        const porCodigoInidep = new Map(especies.filter((e) => e.codigoInidep).map((e) => [e.codigoInidep!, e.id]));
        // El nombre vulgar no identifica (hay cuatro «Centolla»), y una especie con código ya tiene su equivalente
        const porCientifico = new Map(especies.filter((e) => !e.codigoInidep).map((e) => [normalizarTexto(e.nombreCientifico), e.id]));
        const porCodigoPuerto = new Map(puertos.filter((p) => p.codigoInterno).map((p) => [p.codigoInterno!.trim(), p.id]));
        const porPuerto = new Map(puertos.map((p) => [normalizarTexto(p.nombre), p.id]));
        const porProducto = new Map(productos.map((p) => [p.codigo, p.id]));

        const buscar: Record<EntidadCatalogo, (fila: any) => string | undefined> = {
            especie: (e) => porCodigoInidep.get(e.codigoInidep) ?? porCientifico.get(normalizarTexto(e.nombreCientifico)),
            puerto: (p) => porCodigoPuerto.get(p.codigo?.trim()) ?? porPuerto.get(normalizarTexto(p.nombre)),
            arte: () => undefined,
            producto: (p) => porProducto.get(p.codigo),
        };
        const resolver = (entidad: EntidadCatalogo) => {
            const mapa = new Map<string, string>();
            for (const fila of catalogos[CLAVE_DEL_ARCHIVO[entidad]]) {
                if (fila.propio) continue;
                const sigmaId = guardadas.get(`${entidad}:${fila.id}`) ?? buscar[entidad](fila);
                if (sigmaId) mapa.set(fila.id, sigmaId);
            }
            return mapa;
        };
        return { especie: resolver('especie'), puerto: resolver('puerto'), arte: resolver('arte'), producto: resolver('producto') };
    }

    /** Lo que falta conciliar en la marea y, por cada catálogo involucrado, qué se puede elegir. */
    async obtenerPendientes(loteId: string) {
        const lote = await this.prisma.loteImportacion.findUnique({ where: { id: loteId } });
        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');

        const grupos = await this.prisma.impReferenciaPendiente.groupBy({
            by: ['entidad', 'obsUuid'],
            where: { loteId },
            _count: { _all: true },
        });
        const recordadas = await this.prisma.catalogoEquivalencia.findMany({ where: { obsUuid: { in: grupos.map((g) => g.obsUuid) } } });
        const catalogos = lote.catalogosOriginales as unknown as CatalogosDelLote;

        const pendientes: PendienteConciliacion[] = grupos
            .map((g) => {
                const entidad = g.entidad as EntidadCatalogo;
                const fila = catalogos[CLAVE_DEL_ARCHIVO[entidad]].find((f) => f.id === g.obsUuid);
                return {
                    entidad,
                    obsUuid: g.obsUuid,
                    ...DESCRIBIR[entidad](fila),
                    usos: g._count._all,
                    sugeridoId: recordadas.find((r) => r.entidad === entidad && r.obsUuid === g.obsUuid)?.sigmaId ?? null,
                };
            })
            .sort((a, b) => a.entidad.localeCompare(b.entidad) || a.descripcion.localeCompare(b.descripcion));

        const opciones: Partial<Record<EntidadCatalogo, OpcionCatalogo[]>> = {};
        for (const entidad of new Set(pendientes.map((p) => p.entidad))) opciones[entidad] = await this.opcionesDe(entidad, lote.mareaId);
        return { pendientes, opciones };
    }

    private async opcionesDe(entidad: EntidadCatalogo, mareaId: string): Promise<OpcionCatalogo[]> {
        switch (entidad) {
            case 'especie': {
                const filas = await this.prisma.especie.findMany({ where: { activo: true }, orderBy: { nombreVulgar: 'asc' } });
                return filas.map((e) => ({ id: e.id, etiqueta: `${e.nombreVulgar} (${e.nombreCientifico})${e.codigoInidep ? ` · ${e.codigoInidep}` : ''}` }));
            }
            case 'puerto': {
                const filas = await this.prisma.puerto.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } });
                return filas.map((p) => ({ id: p.id, etiqueta: p.nombre }));
            }
            case 'arte': {
                const filas = await this.prisma.artePesca.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } });
                return filas.map((a) => ({ id: a.id, etiqueta: a.nombre }));
            }
            case 'producto': {
                const filas = await this.prisma.productoPesquero.findMany({
                    where: { activo: true, OR: [{ mareaId: null }, { mareaId }] },
                    orderBy: { orden: 'asc' },
                });
                return filas.map((p) => ({ id: p.id, etiqueta: p.descripcion ? `${p.codigo} · ${p.descripcion}` : p.codigo }));
            }
        }
    }

    /** Aplica lo elegido a todos los datos de la marea que lo esperaban y lo recuerda para las próximas. */
    async conciliar(loteId: string, dto: ConciliarCatalogosDto, usuarioId: string) {
        const lote = await this.prisma.loteImportacion.findUnique({ where: { id: loteId } });
        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');
        if (lote.estado !== LoteEstado.RECIBIDO && lote.estado !== LoteEstado.EN_CORRECCION) {
            throw new ConflictException('La marea no admite cambios en su estado actual.');
        }
        if (lote.usuarioBloqueoId && lote.usuarioBloqueoId !== usuarioId) {
            throw new ForbiddenException('La marea está tomada por otro usuario.');
        }

        const validos = new Map<EntidadCatalogo, Set<string>>();
        for (const entidad of new Set(dto.equivalencias.map((e) => e.entidad))) {
            validos.set(entidad, new Set((await this.opcionesDe(entidad, lote.mareaId)).map((o) => o.id)));
        }
        const catalogos = lote.catalogosOriginales as unknown as CatalogosDelLote;

        await this.prisma.$transaction(
            async (tx) => {
                for (const { entidad, obsUuid, sigmaId } of dto.equivalencias) {
                    if (!validos.get(entidad)!.has(sigmaId)) throw new NotFoundException('Uno de los elementos elegidos no existe o no está activo en SIGMA.');
                    const pendientes = await tx.impReferenciaPendiente.findMany({ where: { loteId, entidad, obsUuid } });
                    if (!pendientes.length) throw new ConflictException('Uno de los elementos ya fue conciliado. Actualice la pantalla.');

                    const porCampo = new Map<string, string[]>();
                    for (const p of pendientes) {
                        const clave = `${p.tabla}|${p.campo}`;
                        porCampo.set(clave, [...(porCampo.get(clave) ?? []), p.registroId]);
                    }
                    for (const [destino, registros] of porCampo) {
                        const [tabla, campo] = destino.split('|');
                        if (tabla === TABLA_ARTES) {
                            await tx.impMareaArte.createMany({ data: [{ loteId, arteId: sigmaId }], skipDuplicates: true });
                            continue;
                        }
                        const { delegado, clave } = modeloDeTabla(tabla);
                        await (tx as any)[delegado].updateMany({ where: { loteId, [clave]: { in: registros } }, data: { [campo]: sigmaId } });
                    }
                    await tx.impReferenciaPendiente.deleteMany({ where: { loteId, entidad, obsUuid } });

                    // El producto de una marea no le sirve a otra
                    const fila = catalogos[CLAVE_DEL_ARCHIVO[entidad]].find((f) => f.id === obsUuid);
                    fila.sigmaId = sigmaId;
                    const esPropio = entidad === 'producto' && (await tx.productoPesquero.findUnique({ where: { id: sigmaId } }))?.propio;
                    if (esPropio) continue;
                    const claveNatural = DESCRIBIR[entidad](fila).clave ?? DESCRIBIR[entidad](fila).descripcion;
                    await tx.catalogoEquivalencia.upsert({
                        where: { entidad_obsUuid: { entidad, obsUuid } },
                        create: { entidad, obsUuid, sigmaId, claveNatural },
                        update: { sigmaId, claveNatural },
                    });
                }
                await tx.loteImportacion.update({ where: { id: loteId }, data: { catalogosOriginales: catalogos as Prisma.InputJsonValue } });
            },
            { timeout: 60_000 },
        );
        return this.obtenerPendientes(loteId);
    }

    /** Con catálogos sin conciliar la marea se puede ver, pero no corregir ni consolidar. */
    async exigirConciliada(loteId: string): Promise<void> {
        const pendientes = await this.prisma.impReferenciaPendiente.count({ where: { loteId } });
        if (pendientes) throw new ConflictException('La marea tiene elementos de catálogo sin conciliar. Resuélvalos antes de corregirla.');
    }
}

