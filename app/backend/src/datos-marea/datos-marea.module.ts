import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { DatosMareaController } from './datos-marea.controller';
import { IngestaMareaService } from './ingesta-marea.service';
import { ConciliacionMareaService } from './conciliacion-marea.service';
import { ValidacionMareaService } from './validacion-marea.service';
import { OperacionesMareaService } from './operaciones-marea.service';
import { CorreccionMareaService } from './correccion-marea.service';
import { ConsolidacionMareaService } from './consolidacion-marea.service';
import { ExportacionMareaService } from './exportacion-marea.service';
import { MapaGraficoService } from './reports/mapa-grafico.service';
import { InformeWordService } from './reports/informe-word.service';
import { InformeFinalService } from './informe-final/informe-final.service';
import { ReciboOtolitosService } from './reports/recibo-otolitos.service';

@Module({
    imports: [PrismaModule, AuthModule],
    controllers: [DatosMareaController],
    providers: [
        IngestaMareaService,
        ConciliacionMareaService,
        ValidacionMareaService,
        OperacionesMareaService,
        CorreccionMareaService,
        ConsolidacionMareaService,
        ExportacionMareaService,
        MapaGraficoService,
        InformeWordService,
        InformeFinalService,
        ReciboOtolitosService,
    ],
    exports: [
        IngestaMareaService,
        ValidacionMareaService,
        CorreccionMareaService,
        ConsolidacionMareaService,
        InformeWordService,
        ReciboOtolitosService,
    ],
})
export class DatosMareaModule {}
