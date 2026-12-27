import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { LoteEstado, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CODIGO_ILLEX } from '../obs-domain/calamar';
import { recalcularCalamar } from './captura-calamar';
import { ENTIDADES, MODELO_ARTES, entidadDeTabla, modeloDe } from './campos-editables';
import { ConciliacionMareaService } from './conciliacion-marea.service';
import { CambioDeFila, Estado, Fila, MotorCorreccion, enSingular, estadoDe } from './motor-correccion';
import { ValidacionMareaService } from './validacion-marea.service';
import { CATALOGO_DE_CAMPO, EntidadCatalogo, convertir, modelos, nombreDelegado } from './volcado-marea';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Operacion<T> {
    tipo: string;
    /** Cómo se lee en el historial. Puede salir de lo que hizo la operación. */
    descripcion: string | ((motor: MotorCorreccion) => string);
    motivo?: string;
    /** Con los croquis de los pozos, que pesan y casi nunca hacen falta. */
    conCroquis?: boolean;
    hacer: (motor: MotorCorreccion) => T;
}

export interface Resumen {
    /** Registros que cambian, por parte de la marea. */
    afectados: { parte: string; altas: number; modificaciones: number; bajas: number }[];
    conflictos: string[];
}

const OPERACIONES_POR_PAGINA = 30;
const CAMBIOS_A_LA_VISTA = 20;

/** Lleva cada corrección a la base: la aplica con el motor, guarda lo que cambió y lo deja en el historial, todo junto o nada. */
@Injectable()
export class OperacionesMareaService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly validacionService: ValidacionMareaService,
        private readonly conciliacionService: ConciliacionMareaService,
    ) {}

    /** Solo corrige quien tiene tomada la marea. */
    async exigirEdicion(loteId: string, usuarioId: string, tx: Prisma.TransactionClient = this.prisma): Promise<void> {
        const lote = await tx.loteImportacion.findUnique({ where: { id: loteId }, select: { estado: true, usuarioBloqueoId: true } });
        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');
        if (lote.estado === LoteEstado.DELEGADO) throw new ConflictException('La marea está delegada externamente y no puede modificarse.');
        if (lote.estado !== LoteEstado.RECIBIDO && lote.estado !== LoteEstado.EN_CORRECCION) {
            throw new ConflictException('La marea no admite cambios en su estado actual.');
        }
        if (lote.usuarioBloqueoId && lote.usuarioBloqueoId !== usuarioId) throw new ForbiddenException('La marea está tomada por otro usuario.');
        if (!lote.usuarioBloqueoId || lote.estado !== LoteEstado.EN_CORRECCION) throw new ForbiddenException('Debe tomar la marea antes de corregirla.');
        await this.conciliacionService.exigirConciliada(loteId);
    }

    async ejecutar<T>(loteId: string, usuarioId: string, operacion: Operacion<T>) {
        const { resultado, operacionId } = await this.prisma.$transaction(
            async (tx) => {
                await this.bloquear(tx, loteId);
                await this.exigirEdicion(loteId, usuarioId, tx);
                const motor = new MotorCorreccion(loteId, await this.leer(tx, loteId, operacion.conCroquis));
                const resultado = operacion.hacer(motor);
                await this.derivar(tx, motor);
                const conflictos = motor.conflictos();
                if (conflictos.length) {
                    const resto = conflictos.length > 5 ? ` y ${conflictos.length - 5} más` : '';
                    throw new ConflictException(`No se puede guardar. ${conflictos.slice(0, 5).join('; ')}${resto}.`);
                }
                const cambios = motor.cambios();
                if (!cambios.length) return { resultado, operacionId: null };
                await this.exigirCatalogos(tx, loteId, cambios);

                const { tipo, descripcion, motivo } = operacion;
                const { id } = await tx.importacionOperacion.create({
                    data: { loteId, usuarioId, tipo, descripcion: typeof descripcion === 'string' ? descripcion : descripcion(motor), motivo: motivo?.trim() || null },
                });
                await this.aplicar(tx, loteId, cambios);
                await tx.importacionCambio.createMany({
                    data: cambios.map(({ anterior, nuevo, ...c }) => ({ ...c, operacionId: id, valorAnterior: anterior ?? Prisma.DbNull, valorNuevo: nuevo ?? Prisma.DbNull })),
                });
                return { resultado, operacionId: id };
            },
            { timeout: 60_000, maxWait: 10_000 },
        );
        return { ok: true, operacionId, resultado, validacion: await this.validacionService.validarLote(loteId) };
    }

    /** Lo que OBS 2027 calcula solo a partir de lo corregido. */
    private async derivar(tx: Prisma.TransactionClient, motor: MotorCorreccion): Promise<void> {
        if (motor.marea.tipoArte !== 'poteras') return;
        const [illex, productos] = await Promise.all([
            tx.especie.findFirst({ where: { codigoInidep: CODIGO_ILLEX }, select: { id: true } }),
            tx.productoPesquero.findMany({ select: { id: true, codigo: true } }),
        ]);
        if (!illex) return;
        const codigos = new Map(productos.map((p) => [p.id, p.codigo]));
        recalcularCalamar(motor, { illexId: illex.id, codigoProducto: (id) => codigos.get(id) ?? '' });
    }

    /** Qué haría una operación, sin guardar nada. */
    async simular<T>(loteId: string, operacion: Operacion<T>): Promise<Resumen & { resultado: T }> {
        const motor = new MotorCorreccion(loteId, await this.leer(this.prisma, loteId, operacion.conCroquis));
        const resultado = operacion.hacer(motor);
        await this.derivar(this.prisma, motor);
        return { resultado, afectados: contar(motor.cambios()), conflictos: motor.conflictos() };
    }

    async deshacer(loteId: string, operacionId: string, usuarioId: string) {
        await this.prisma.$transaction(
            async (tx) => {
                await this.bloquear(tx, loteId);
                await this.exigirEdicion(loteId, usuarioId, tx);
                const operacion = await tx.importacionOperacion.findFirst({ where: { id: operacionId, loteId }, include: { cambios: true } });
                if (!operacion) throw new NotFoundException('No se encontró la operación en el historial.');
                if (operacion.deshechaEn) throw new ConflictException('Esta operación ya fue deshecha. Actualice la pantalla.');
                if (operacion.tipo === 'previa') throw new ConflictException('Esta corrección es anterior al historial actual y no se puede deshacer.');

                const motor = new MotorCorreccion(loteId, await this.leer(tx, loteId, operacion.cambios.some((c) => modeloDe(c.tabla) === 'ImpCroquisPozo')));
                motor.deshacer(operacion.cambios.map((c) => ({ ...c, anterior: c.valorAnterior, nuevo: c.valorNuevo }) as CambioDeFila));
                await this.aplicar(tx, loteId, motor.cambios());
                await tx.importacionOperacion.update({ where: { id: operacionId }, data: { deshechaEn: new Date(), deshechaPorId: usuarioId } });
            },
            { timeout: 60_000, maxWait: 10_000 },
        );
        return { ok: true, validacion: await this.validacionService.validarLote(loteId) };
    }

    async historial(loteId: string, pagina: number) {
        const [total, operaciones] = await Promise.all([
            this.prisma.importacionOperacion.count({ where: { loteId } }),
            this.prisma.importacionOperacion.findMany({
                where: { loteId },
                orderBy: [{ fechaHora: 'desc' }, { id: 'asc' }],
                skip: (pagina - 1) * OPERACIONES_POR_PAGINA,
                take: OPERACIONES_POR_PAGINA,
                include: {
                    usuario: { select: { fullName: true } },
                    deshechaPor: { select: { fullName: true } },
                    cambios: { take: CAMBIOS_A_LA_VISTA, orderBy: [{ tabla: 'asc' }, { registroId: 'asc' }, { campo: 'asc' }] },
                    _count: { select: { cambios: true } },
                },
            }),
        ]);
        return {
            total,
            porPagina: OPERACIONES_POR_PAGINA,
            operaciones: operaciones.map(({ _count, cambios, ...o }) => ({
                ...o,
                cantidadCambios: _count.cambios,
                cambios: cambios.map((c) => ({ ...c, parte: nombreDeParte(c.tabla) })),
            })),
        };
    }

    /** Una operación por vez en cada marea. */
    private async bloquear(tx: Prisma.TransactionClient, loteId: string): Promise<void> {
        await tx.$queryRaw`SELECT "id" FROM "import"."lotes_importacion" WHERE "id" = ${loteId}::uuid FOR UPDATE`;
    }

    private async leer(tx: Prisma.TransactionClient, loteId: string, conCroquis = false): Promise<Estado> {
        const filas = new Map<string, Fila[]>();
        for (const modelo of [...ENTIDADES.keys(), MODELO_ARTES]) {
            if (modelo === 'ImpCroquisPozo' && !conCroquis) continue;
            filas.set(modelo, await (tx as any)[nombreDelegado(modelo)].findMany({ where: { loteId } }));
        }
        if (!filas.get('ImpMareaDatos')!.length) throw new NotFoundException('No se encontraron los datos de la marea.');
        return estadoDe(filas);
    }

    private async aplicar(tx: Prisma.TransactionClient, loteId: string, cambios: CambioDeFila[]): Promise<void> {
        const porTabla = new Map<string, CambioDeFila[]>();
        for (const c of cambios) porTabla.set(c.tabla, [...(porTabla.get(c.tabla) ?? []), c]);
        for (const [tabla, suyos] of porTabla) {
            const modelo = modeloDe(tabla)!;
            const { tipos } = modelos.get(modelo)!;
            const delegado = (tx as any)[nombreDelegado(modelo)];
            const clave = modelo === MODELO_ARTES ? 'arteId' : tipos.has('id') ? 'id' : tipos.has('lanceId') ? 'lanceId' : null;
            const donde = (ids: string[]) => ({ loteId, ...(clave ? { [clave]: { in: ids } } : {}) });

            const bajas = suyos.filter((c) => c.accion === 'baja').map((c) => c.registroId);
            if (bajas.length) await delegado.deleteMany({ where: donde(bajas) });

            const altas = suyos.filter((c) => c.accion === 'alta');
            if (altas.length) {
                await delegado.createMany({
                    data: altas.map((c) => ({ loteId, ...Object.fromEntries(Object.entries(c.nuevo as Fila).map(([campo, v]) => [campo, convertir(v, tipos.get(campo)!)])) })),
                });
            }

            const datos = new Map<string, Fila>();
            for (const c of suyos) if (c.accion === 'modificacion') datos.set(c.registroId, { ...datos.get(c.registroId), [c.campo!]: c.nuevo });
            // Una acción masiva deja a muchos registros con lo mismo: se escriben de una vez
            const iguales = new Map<string, string[]>();
            for (const [id, fila] of datos) iguales.set(JSON.stringify(fila), [...(iguales.get(JSON.stringify(fila)) ?? []), id]);
            for (const [json, ids] of iguales) {
                const data = Object.fromEntries(Object.entries(JSON.parse(json) as Fila).map(([campo, v]) => [campo, convertir(v, tipos.get(campo)!)]));
                await delegado.updateMany({ where: donde(ids), data });
            }
        }
    }

    /** Las tablas de trabajo no enlazan con los catálogos: se comprueba lo que se acaba de elegir. */
    private async exigirCatalogos(tx: Prisma.TransactionClient, loteId: string, cambios: CambioDeFila[]): Promise<void> {
        const elegidos: Record<EntidadCatalogo, Set<string>> = { especie: new Set(), puerto: new Set(), arte: new Set(), producto: new Set() };
        for (const { campo, nuevo } of cambios) {
            for (const [c, valor] of campo ? [[campo, nuevo]] : Object.entries((nuevo ?? {}) as Fila)) if (CATALOGO_DE_CAMPO[c] && valor) elegidos[CATALOGO_DE_CAMPO[c]].add(valor);
        }
        const ids = (e: EntidadCatalogo) => ({ id: { in: [...elegidos[e]] } });
        const contar: Record<EntidadCatalogo, () => Promise<number>> = {
            especie: () => tx.especie.count({ where: ids('especie') }),
            puerto: () => tx.puerto.count({ where: ids('puerto') }),
            arte: () => tx.artePesca.count({ where: ids('arte') }),
            producto: () => tx.productoPesquero.count({ where: { ...ids('producto'), OR: [{ mareaId: null }, { marea: { lotesImportacion: { some: { id: loteId } } } }] } }),
        };
        for (const entidad of Object.keys(contar) as EntidadCatalogo[]) {
            if (elegidos[entidad].size && (await contar[entidad]()) !== elegidos[entidad].size) {
                throw new BadRequestException(`El elemento elegido (${entidad}) no existe en los catálogos de SIGMA.`);
            }
        }
    }
}

const nombreDeParte = (tabla: string) => (modeloDe(tabla) === MODELO_ARTES ? 'arte de pesca' : enSingular(entidadDeTabla(tabla)?.nombre ?? tabla));

/** Registros (no datos) que cambian en cada parte de la marea. */
export function contar(cambios: CambioDeFila[]): Resumen['afectados'] {
    const partes = new Map<string, Record<CambioDeFila['accion'], Set<string>>>();
    for (const { tabla, accion, registroId } of cambios) {
        const parte = partes.get(tabla) ?? { alta: new Set(), modificacion: new Set(), baja: new Set() };
        partes.set(tabla, parte);
        parte[accion].add(registroId);
    }
    return [...partes].map(([tabla, p]) => ({ parte: nombreDeParte(tabla), altas: p.alta.size, modificaciones: p.modificacion.size, bajas: p.baja.size }));
}
