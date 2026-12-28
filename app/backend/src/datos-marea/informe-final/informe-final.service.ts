import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { LoteEstado, User } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { GenerarInformeFinalDto } from '../dto/informe-final.dto';
import { armarDatosInforme, INCLUIR_PARA_INFORME } from './datos-informe';
import { generarDocumentoInforme, nombreArchivoInforme } from './documento';

type Autor = Pick<User, 'id' | 'fullName'>;

/** SIGMA guarda el nombre en un solo campo: «Apellido, Nombre» o «Nombre Apellido». */
export function partirNombre(completo: string): { apellido: string; nombre: string } {
    const [antes, despues] = completo.split(',');
    if (despues !== undefined) return { apellido: antes.trim(), nombre: despues.trim() };
    const palabras = completo.trim().split(/\s+/);
    return { apellido: palabras[palabras.length - 1] ?? '', nombre: palabras.length > 1 ? palabras[0] : '' };
}

@Injectable()
export class InformeFinalService {
    private readonly logger = new Logger(InformeFinalService.name);

    constructor(private readonly prisma: PrismaService) {}

    private async leer(mareaId: string) {
        const marea = await this.prisma.marea.findUnique({ where: { id: mareaId }, include: INCLUIR_PARA_INFORME });
        if (!marea) throw new NotFoundException('La marea no existe.');
        if (!marea.datos) throw new BadRequestException('La marea no tiene datos consolidados.');
        return marea;
    }

    /** Solo pueden figurar quien genera y quien consolidó la corrección. */
    private async autoresPosibles(mareaId: string, usuario: Autor): Promise<Autor[]> {
        const lote = await this.prisma.loteImportacion.findFirst({
            where: { mareaId, estado: LoteEstado.CONSOLIDADO },
            orderBy: { fechaConsolidacion: 'desc' },
            select: { consolidadoPor: { select: { id: true, fullName: true } } },
        });
        const propio = { id: usuario.id, fullName: usuario.fullName };
        const otro = lote?.consolidadoPor;
        return otro && otro.id !== usuario.id ? [propio, otro] : [propio];
    }

    /** Lo que la pantalla muestra antes de generar. */
    async preparar(mareaId: string, usuario: Autor) {
        const marea = await this.leer(mareaId);
        const guardadas = await this.prisma.respuestasInforme.findUnique({ where: { mareaId } });
        return {
            autores: await this.autoresPosibles(mareaId, usuario),
            avisos: armarDatosInforme(marea).avisos,
            respuestas: {
                registroAvesMamiferos: guardadas?.registroAvesMamiferos ?? '',
                aleteo: guardadas?.aleteo ?? '',
                habitabilidad: guardadas?.habitabilidad ?? '',
            },
        };
    }

    /** Guarda las respuestas y genera el Word; `avisos` trae lo que no se pudo dibujar. */
    async generar(mareaId: string, dto: GenerarInformeFinalDto, usuario: Autor) {
        const marea = await this.leer(mareaId);
        const autor = (await this.autoresPosibles(mareaId, usuario)).find((a) => a.id === dto.preparadoPorId);
        if (!autor) {
            throw new BadRequestException('El informe solo puede figurar a su nombre o al de quien consolidó la corrección.');
        }

        const limpiar = (texto?: string) => texto?.replace(/\s+/g, ' ').trim() || null;
        const respuestas = {
            registroAvesMamiferos: limpiar(dto.registroAvesMamiferos),
            aleteo: limpiar(dto.aleteo),
            habitabilidad: limpiar(dto.habitabilidad),
        };
        await this.prisma.respuestasInforme.upsert({
            where: { mareaId },
            create: { mareaId, ...respuestas, actualizadoPorId: usuario.id },
            update: { ...respuestas, actualizadoPorId: usuario.id },
        });

        const datos = armarDatosInforme(marea);
        const fechaGeneracion = new Date();
        const avisos: string[] = [];
        const portada = fs.readFileSync(path.join(__dirname, '..', 'assets', 'portada-informe.docx'));
        const buffer = await generarDocumentoInforme(
            datos,
            {
                preparadoPor: autor.fullName,
                fechaGeneracion,
                ...respuestas,
                avisar: (mensaje) => {
                    avisos.push(mensaje);
                    this.logger.warn(`Informe de la marea ${datos.numero}/${datos.anio}: ${mensaje}`);
                },
            },
            portada,
        );
        return { buffer, avisos, nombre: nombreArchivoInforme(datos, partirNombre(autor.fullName), fechaGeneracion) };
    }
}
