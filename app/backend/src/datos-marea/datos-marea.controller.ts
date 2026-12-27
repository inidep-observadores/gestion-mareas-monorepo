import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
    Res,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { LoteEstado, User } from '@prisma/client';
import { Auth, GetUser } from '../auth/decorators';
import { ValidRoles } from '../auth/interfaces';
import { IngestaMareaService } from './ingesta-marea.service';
import { ConciliacionMareaService } from './conciliacion-marea.service';
import { ValidacionMareaService } from './validacion-marea.service';
import { CorreccionMareaService } from './correccion-marea.service';
import { ConsolidacionMareaService } from './consolidacion-marea.service';
import { InformeWordService } from './reports/informe-word.service';
import { ReciboOtolitosService } from './reports/recibo-otolitos.service';
import { ConciliarCatalogosDto, ImportarMareaOpcionesDto } from './dto/importar-marea.dto';
import {
    AceptarAdvertenciaDto,
    ActualizarRegistroStagingDto,
    ConsolidarLoteDto,
    ConvertirDescartesDto,
    CrearRegistroStagingDto,
    DesplazarFechasDto,
    GuardarProduccionDiaDto,
    ReabrirLoteDto,
    ReasignarLoteDto,
    RecalcularPesosDto,
    ReemplazarEspecieDto,
} from './dto/correccion-marea.dto';

@Controller('datos-marea')
@Auth(ValidRoles.tecnico, ValidRoles.coordinador, ValidRoles.admin)
export class DatosMareaController {
    constructor(
        private readonly ingestaService: IngestaMareaService,
        private readonly conciliacionService: ConciliacionMareaService,
        private readonly validacionService: ValidacionMareaService,
        private readonly correccionService: CorreccionMareaService,
        private readonly consolidacionService: ConsolidacionMareaService,
        private readonly informeWordService: InformeWordService,
        private readonly reciboOtolitosService: ReciboOtolitosService,
    ) {}

    // =========================================================================
    // RECEPCIÓN E INGESTA
    // =========================================================================

    @Get('lotes')
    listarLotes(@Query('estado') estado?: LoteEstado) {
        return this.ingestaService.listarLotes(estado);
    }

    @Get('marea/:mareaId/lote-activo')
    obtenerLoteActivo(@Param('mareaId', ParseUUIDPipe) mareaId: string) {
        return this.ingestaService.obtenerLoteActivoPorMarea(mareaId);
    }

    @Get('lotes/:loteId/validacion')
    validarLote(@Param('loteId', ParseUUIDPipe) loteId: string) {
        return this.validacionService.validarLote(loteId);
    }

    @Post(':mareaId/importar')
    @UseInterceptors(
        FileInterceptor('archivo', {
            limits: { fileSize: 60 * 1024 * 1024 },
        }),
    )
    importarArchivo(
        @Param('mareaId', ParseUUIDPipe) mareaId: string,
        @UploadedFile() file: Express.Multer.File,
        @Body() opciones: ImportarMareaOpcionesDto,
        @GetUser() user: User,
    ) {
        if (!file) {
            throw new BadRequestException('Debe adjuntar un archivo .marea.json en el campo "archivo".');
        }
        return this.ingestaService.importarArchivo(mareaId, file, user.id, opciones);
    }

    @Get('lotes/:loteId/conciliacion')
    obtenerConciliacion(@Param('loteId', ParseUUIDPipe) loteId: string) {
        return this.conciliacionService.obtenerPendientes(loteId);
    }

    @Post('lotes/:loteId/conciliar-catalogos')
    conciliarCatalogos(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: ConciliarCatalogosDto,
        @GetUser() user: User,
    ) {
        return this.conciliacionService.conciliar(loteId, dto, user.id);
    }

    // =========================================================================
    // BLOQUEO, LECTURA Y EDICIÓN EN STAGING
    // =========================================================================

    @Get('lotes/:loteId/detalle')
    obtenerDetalleLote(@Param('loteId', ParseUUIDPipe) loteId: string) {
        return this.correccionService.obtenerDetalleLote(loteId);
    }

    @Post('lotes/:loteId/tomar')
    tomarLote(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @GetUser() user: User,
    ) {
        return this.correccionService.tomarLote(loteId, user.id);
    }

    @Post('lotes/:loteId/liberar')
    liberarLote(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @GetUser() user: User,
    ) {
        const esAdminOCoord = user.roles.includes(ValidRoles.admin) || user.roles.includes(ValidRoles.coordinador);
        return this.correccionService.liberarLote(loteId, user.id, esAdminOCoord);
    }

    @Post('lotes/:loteId/reasignar')
    @Auth(ValidRoles.coordinador, ValidRoles.admin)
    reasignarLote(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: ReasignarLoteDto,
    ) {
        return this.correccionService.reasignarLote(loteId, dto);
    }

    @Patch('lotes/:loteId/registro')
    actualizarRegistro(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: ActualizarRegistroStagingDto,
        @GetUser() user: User,
    ) {
        return this.correccionService.actualizarRegistro(loteId, dto, user.id);
    }

    @Post('lotes/:loteId/registro')
    crearRegistro(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: CrearRegistroStagingDto,
        @GetUser() user: User,
    ) {
        return this.correccionService.crearRegistro(loteId, dto, user.id);
    }

    @Post('lotes/:loteId/produccion-dia')
    guardarProduccionDia(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: GuardarProduccionDiaDto,
        @GetUser() user: User,
    ) {
        return this.correccionService.guardarProduccionDia(loteId, dto, user.id);
    }

    @Delete('lotes/:loteId/registro/:tabla/:registroId')
    eliminarRegistro(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Param('tabla') tabla: string,
        @Param('registroId', ParseUUIDPipe) registroId: string,
        @GetUser() user: User,
    ) {
        return this.correccionService.eliminarRegistro(loteId, tabla, registroId, user.id);
    }

    @Post('lotes/:loteId/cambios/:cambioId/deshacer')
    deshacerCambio(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Param('cambioId', ParseUUIDPipe) cambioId: string,
        @GetUser() user: User,
    ) {
        return this.correccionService.deshacerCambio(loteId, cambioId, user.id);
    }

    @Post('lotes/:loteId/advertencias/aceptar')
    aceptarAdvertencia(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: AceptarAdvertenciaDto,
        @GetUser() user: User,
    ) {
        return this.correccionService.aceptarAdvertencia(loteId, dto, user.id);
    }

    @Delete('lotes/:loteId/advertencias/:advertenciaId')
    revocarAdvertencia(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Param('advertenciaId', ParseUUIDPipe) advertenciaId: string,
        @GetUser() user: User,
    ) {
        return this.correccionService.revocarAdvertenciaAceptada(loteId, advertenciaId, user.id);
    }

    // =========================================================================
    // ACCIONES MASIVAS Y CONTROL PRODUCCIÓN
    // =========================================================================

    @Get('lotes/:loteId/acciones/reemplazar-especie/preview')
    previsualizarReemplazoEspecie(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Query('especieOrigenId', ParseUUIDPipe) especieOrigenId: string,
        @Query('especieDestinoId', ParseUUIDPipe) especieDestinoId: string,
    ) {
        return this.correccionService.previsualizarReemplazoEspecie(loteId, especieOrigenId, especieDestinoId);
    }

    @Post('lotes/:loteId/acciones/reemplazar-especie')
    reemplazarEspecie(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: ReemplazarEspecieDto,
        @GetUser() user: User,
    ) {
        return this.correccionService.reemplazarEspecie(loteId, dto, user.id);
    }

    @Post('lotes/:loteId/acciones/recalcular-pesos')
    recalcularPesos(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: RecalcularPesosDto,
        @GetUser() user: User,
    ) {
        return this.correccionService.recalcularPesosMuestras(loteId, dto, user.id);
    }

    @Post('lotes/:loteId/acciones/convertir-descartes')
    convertirDescartes(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: ConvertirDescartesDto,
        @GetUser() user: User,
    ) {
        return this.correccionService.convertirDescartes(loteId, dto, user.id);
    }

    @Post('lotes/:loteId/acciones/desplazar-fechas')
    desplazarFechas(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: DesplazarFechasDto,
        @GetUser() user: User,
    ) {
        return this.correccionService.desplazarFechasLances(loteId, dto, user.id);
    }

    @Get('lotes/:loteId/control-produccion')
    obtenerControlProduccion(@Param('loteId', ParseUUIDPipe) loteId: string) {
        return this.correccionService.obtenerControlProduccion(loteId);
    }

    // =========================================================================
    // CONSOLIDACIÓN, REAPERTURA Y EXPORTACIÓN JSON
    // =========================================================================

    @Post('lotes/:loteId/consolidar')
    consolidarLote(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: ConsolidarLoteDto,
        @GetUser() user: User,
    ) {
        return this.consolidacionService.consolidarLote(loteId, dto, user.id);
    }

    @Post('lotes/:loteId/reabrir')
    reabrirLote(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: ReabrirLoteDto,
        @GetUser() user: User,
    ) {
        return this.consolidacionService.reabrirCorreccion(loteId, dto.motivo, user.id);
    }

    @Get('marea/:mareaId/exportar-json')
    async exportarJson(
        @Param('mareaId', ParseUUIDPipe) mareaId: string,
        @Res() res: Response,
    ) {
        const json = await this.consolidacionService.exportarMareaJson(mareaId);
        const filename = `SIGMA_${json.marea.anioInidep}-${json.marea.numeroInidep}.marea.json`;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.send(JSON.stringify(json, null, 2));
    }

    @Get('marea/:mareaId/informe-word')
    async descargarInformeWord(
        @Param('mareaId', ParseUUIDPipe) mareaId: string,
        @GetUser() user: User,
        @Res() res: Response,
    ) {
        const buffer = await this.informeWordService.generarInformeWord(mareaId, user.fullName);
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        );
        res.setHeader('Content-Disposition', `attachment; filename="Informe_Marea_${mareaId}.docx"`);
        return res.send(buffer);
    }

    @Get('marea/:mareaId/recibo-otolitos')
    async descargarReciboOtolitos(
        @Param('mareaId', ParseUUIDPipe) mareaId: string,
        @Res() res: Response,
    ) {
        const buffer = await this.reciboOtolitosService.generarReciboPdf(mareaId);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="Recibo_Otolitos_${mareaId}.pdf"`);
        return res.send(buffer);
    }
}
