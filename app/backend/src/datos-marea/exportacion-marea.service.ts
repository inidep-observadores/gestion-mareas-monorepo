import { BadRequestException, ConflictException, ForbiddenException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { LoteEstado, Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ValidRoles } from '../auth/interfaces';
import { ArchivoMarea, CatalogosDelLote, FORMATO, VERSION_ACTUAL, erroresDeFormato, firmarArchivo, problemaDeReferencias } from './archivo-marea';
import { armarMarea, claveDe, indexar, nombreDe, repetidos, ubicar } from './armado-marea';
import { CatalogosDeExportacion } from './catalogos-exportacion';
import { ConciliacionMareaService } from './conciliacion-marea.service';
import { CorreccionNeta, MomentoDe, correccionesNetas } from './correcciones-netas';
import { ARBOL, CATALOGO_DE_CAMPO, EntidadCatalogo, nodosDe, nombreDelegado } from './volcado-marea';

/* eslint-disable @typescript-eslint/no-explicit-any */
const versionDeSigma = (): string => JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf-8')).version;

const HORAS_ARGENTINA = 3;
/** Fecha y hora de Argentina, sin depender de la zona del servidor. */
const enArgentina = (momento: Date) => new Date(momento.getTime() - HORAS_ARGENTINA * 3_600_000).toISOString();

@Injectable()
export class ExportacionMareaService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly conciliacionService: ConciliacionMareaService,
        private readonly config: ConfigService,
    ) {}

    /**
     * IC-CON-04: la marea en el formato de OBS 2027, firmada y con lo corregido, tanto durante la corrección como ya
     * consolidada. Sale siempre del área de trabajo, que se conserva al consolidar.
     */
    async exportar(loteId: string, usuario: Pick<User, 'id' | 'roles'>, ahora = new Date()): Promise<{ nombre: string; texto: string }> {
        const clave = this.config.get<string>('OBS2027_CLAVE_FIRMA');
        if (!clave) {
            throw new InternalServerErrorException('SIGMA no tiene configurada la clave para firmar los archivos de OBS 2027. Comuníquese con el administrador.');
        }
        const lote = await this.prisma.loteImportacion.findUnique({ where: { id: loteId }, include: { archivo: true, marea: { include: { buque: true } } } });
        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');
        const coordina = usuario.roles.includes(ValidRoles.admin) || usuario.roles.includes(ValidRoles.coordinador);
        if (!coordina && lote.usuarioBloqueoId !== usuario.id) {
            throw new ForbiddenException('Solo puede exportar la marea quien la tiene tomada, un coordinador o un administrador.');
        }
        if (lote.estado === LoteEstado.REEMPLAZADO || lote.estado === LoteEstado.DESESTIMADO) {
            throw new ConflictException('Esta entrega ya no está vigente. Exporte la que la reemplazó.');
        }
        await this.conciliacionService.exigirConciliada(loteId);

        const recibido = this.leerOriginal(lote.archivo?.rutaArchivo, lote.sha256);
        const archivo = await this.prisma.$transaction((tx) => this.armar(tx, lote, recibido.marea, ahora), {
            // Todas las tablas del mismo instante, aunque alguien esté corrigiendo
            isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
            timeout: 60_000,
        });
        this.comprobar(archivo);

        const { anioMarea, nroMarea, buque } = lote.marea;
        const matricula = buque.matricula.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'buque';
        const sello = enArgentina(ahora).slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
        return {
            nombre: `SIGMA_${anioMarea}-${nroMarea}_${matricula}_${sello}.marea.json`,
            texto: `${JSON.stringify({ ...archivo, firma: firmarArchivo(archivo, clave) }, null, 2)}\n`,
        };
    }

    /** Las correcciones tal como salen en el archivo, para guardarlas al consolidar. */
    async correccionesDe(loteId: string): Promise<CorreccionNeta[]> {
        const lote = await this.prisma.loteImportacion.findUnique({ where: { id: loteId }, include: { archivo: true, marea: { include: { buque: true } } } });
        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');
        const recibido = this.leerOriginal(lote.archivo?.rutaArchivo, lote.sha256);
        const archivo = await this.prisma.$transaction((tx) => this.armar(tx, lote, recibido.marea, new Date()), { timeout: 60_000 });
        return archivo.marea.correcciones;
    }

    /** El archivo tal como llegó: contra él se sabe qué se corrigió. */
    private leerOriginal(ruta: string | undefined, sha256: string): ArchivoMarea {
        const contenido = ruta && fs.existsSync(ruta) ? fs.readFileSync(ruta) : null;
        if (!contenido || crypto.createHash('sha256').update(contenido).digest('hex') !== sha256) {
            throw new InternalServerErrorException('No se encontró el archivo original de la marea, o fue alterado. Sin él no se puede saber qué se corrigió. Comuníquese con el administrador.');
        }
        return JSON.parse(contenido.toString('utf-8').replace(/^\uFEFF/, ''));
    }

    private async armar(
        tx: Prisma.TransactionClient,
        lote: Prisma.LoteImportacionGetPayload<{ include: { marea: { include: { buque: true } } } }>,
        recibida: any,
        ahora: Date,
    ): Promise<Omit<ArchivoMarea, 'firma'>> {
        const nodos = nodosDe(ARBOL).filter((n) => n !== ARBOL.hijos!.correcciones);
        const filas = new Map<string, any[]>();
        for (const { modelo } of nodos) filas.set(modelo, await (tx as any)[nombreDelegado(modelo)].findMany({ where: { loteId: lote.id } }));
        if (!filas.get(ARBOL.modelo)!.length) throw new NotFoundException('La marea no tiene datos para exportar.');
        const artes = (await tx.impMareaArte.findMany({ where: { loteId: lote.id } })).map((a) => a.arteId);

        const usados: Record<EntidadCatalogo, Set<string>> = { especie: new Set(), puerto: new Set(), arte: new Set(artes), producto: new Set() };
        for (const { modelo, sinTraducir } of nodos) {
            if (sinTraducir) continue;
            for (const fila of filas.get(modelo)!) {
                for (const [campo, entidad] of Object.entries(CATALOGO_DE_CAMPO)) if (fila[campo]) usados[entidad].add(fila[campo]);
            }
        }
        const catalogos = await CatalogosDeExportacion.preparar(tx, lote.catalogosOriginales as unknown as CatalogosDelLote, usados);

        // Más de un arte de OBS 2027 puede corresponder al mismo de SIGMA: siguen los que trajo el archivo
        const recibidas = (recibida.artes as string[]).filter((id) => artes.some((a) => catalogos.traducir('arte', a, id) === id));
        const agregadas = artes.filter((a) => !recibidas.some((id) => catalogos.traducir('arte', a, id) === id)).map((a) => catalogos.traducir('arte', a));

        const marea = armarMarea({
            cabecera: {
                id: recibida.id,
                anioInidep: lote.marea.anioMarea,
                numeroInidep: lote.marea.nroMarea,
                buqueId: await catalogos.resolverBuque(tx, recibida.buqueId, lote.marea.buque),
                artes: [...recibidas, ...agregadas].sort(),
                especiesFrecuentes: lote.especiesFrecuentes ?? [],
                correcciones: [],
            },
            filas,
            traducir: catalogos.traducir,
            recibida,
        });
        marea.correcciones = correccionesNetas(recibida, marea, await this.momentos(tx, lote));

        return {
            formato: FORMATO,
            version: VERSION_ACTUAL,
            generado: `${enArgentina(ahora).slice(0, 19)}-0${HORAS_ARGENTINA}:00`,
            aplicacion: { nombre: 'SIGMA', version: versionDeSigma() },
            catalogos: await catalogos.paraElArchivo(tx, marea),
            marea,
        };
    }

    /** El momento más ajustado que conste: el del dato, el de su registro, el de quien lo contiene o el de la marea. */
    private async momentos(tx: Prisma.TransactionClient, lote: { id: string; creadoEn: Date }): Promise<MomentoDe> {
        const cambios = await tx.importacionCambio.findMany({
            where: { operacion: { loteId: lote.id, deshechaEn: null } },
            select: { registroId: true, campo: true, operacion: { select: { fechaHora: true } } },
            orderBy: { operacion: { fechaHora: 'asc' } },
        });
        const ultimo = new Map<string, string>();
        for (const { registroId, campo, operacion: { fechaHora } } of cambios) {
            for (const clave of [`${registroId}:${campo}`, registroId, '']) ultimo.set(clave, fechaHora.toISOString());
        }
        return (registro, campo, contenedores) => {
            // Año, número y buque son los de SIGMA desde que se recibió el archivo
            if (registro.entidad === 'marea' && ['anioInidep', 'numeroInidep', 'buqueId'].includes(campo!)) return lote.creadoEn.toISOString();
            const lugares = [`${registro.id}:${campo}`, registro.id, ...contenedores.map((c) => c.id), ''];
            return lugares.map((l) => ultimo.get(l)).find(Boolean) ?? lote.creadoEn.toISOString();
        };
    }

    /** Lo que OBS 2027 no podría importar se dice acá, donde se puede corregir. */
    private comprobar(archivo: Omit<ArchivoMarea, 'firma'>): void {
        const registros = indexar(archivo.marea);
        const problemas = new Set<string>();
        for (const e of erroresDeFormato({ ...archivo, firma: '0'.repeat(64) } as any)) {
            // La ruta lleva por los registros hasta el dato: queda el último con id
            let objeto: any = archivo;
            let ultimo: { entidad: string; id: string } | undefined;
            const pasos = e.instancePath.split('/').slice(1);
            pasos.forEach((paso, i) => {
                objeto = objeto?.[paso];
                const entidad = /^\d+$/.test(paso) ? pasos[i - 1] : paso;
                if (objeto && typeof objeto === 'object' && !Array.isArray(objeto)) ultimo = { entidad, id: objeto.id ?? ultimo?.id };
            });
            const registro = ultimo && registros.get(claveDe(ultimo.entidad, ultimo.id));
            problemas.add(`${registro ? ubicar(registros, registro) : nombreDe(pasos[0])}: el dato «${pasos.at(-1)}» falta o no es válido`);
        }
        for (const lugar of repetidos(registros)) problemas.add(`${lugar}: hay registros repetidos`);
        const referencia = problemas.size ? null : problemaDeReferencias(archivo as ArchivoMarea);
        if (referencia) problemas.add(`el dato «${referencia.dato}» apunta a un registro que ya no existe o está repetido`);
        if (!problemas.size) return;
        const lista = [...problemas];
        const resto = lista.length > 5 ? ` y ${lista.length - 5} más` : '';
        throw new BadRequestException(`OBS 2027 no podría importar la marea. Corrija antes: ${lista.slice(0, 5).join('; ')}${resto}.`);
    }
}
