import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { armarDatosInforme, INCLUIR_PARA_INFORME } from './datos-informe';
import { generarDocumentoInforme } from './documento';

@Injectable()
export class InformeFinalService {
    private readonly logger = new Logger(InformeFinalService.name);

    constructor(private readonly prisma: PrismaService) {}

    /** El informe final en Word, o null si la marea todavía no lo tiene (arrastre y palangre). */
    async generarWord(mareaId: string, preparadoPor: string): Promise<Buffer | null> {
        const marea = await this.prisma.marea.findUnique({ where: { id: mareaId }, include: INCLUIR_PARA_INFORME });
        if (!marea?.datos || !['arrastre', 'palangre'].includes(marea.datos.tipoArte)) return null;

        const datos = armarDatosInforme(marea);
        // Hasta que la pantalla los muestre antes de generar, los avisos quedan en el registro del servidor
        if (datos.avisos.length) {
            this.logger.warn(`Informe de la marea ${datos.numero}/${datos.anio}: ${datos.avisos.join(' ')}`);
        }
        const portada = fs.readFileSync(path.join(__dirname, '..', 'assets', 'portada-informe.docx'));
        return generarDocumentoInforme(datos, { preparadoPor, fechaGeneracion: new Date() }, portada);
    }
}
