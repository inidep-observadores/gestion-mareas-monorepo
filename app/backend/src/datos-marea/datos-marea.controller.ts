import {
    BadRequestException,
    Body,
    Controller,
    DefaultValuePipe,
    Delete,
    Get,
    Param,
    ParseBoolPipe,
    ParseIntPipe,
    ParseUUIDPipe,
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
import { OperacionesMareaService } from './operaciones-marea.service';
import { CorreccionMareaService } from './correccion-marea.service';
import { ConsolidacionMareaService } from './consolidacion-marea.service';
import { ExportacionMareaService } from './exportacion-marea.service';
import { InformeFinalService } from './informe-final/informe-final.service';
import { ReciboOtolitosService } from './reports/recibo-otolitos.service';
import { ConciliarCatalogosDto, ImportarMareaOpcionesDto } from './dto/importar-marea.dto';
import { ControlLargoPesoDto,
    AceptarAdvertenciaDto,
    CambiarFactorDto,
    AceptarReglaDto,
    ConvertirDescartesDto,
    DesplazarFechasDto,
    GuardarProduccionDiaDto,
    OperacionDto,
    ReabrirLoteDto,
    ReasignarLoteDto,
    RecalcularPesosDto,
    ReemplazarEspecieDto,
    UnificarArtesDto,
} from './dto/correccion-marea.dto';
import { GenerarInformeFinalDto } from './dto/informe-final.dto';

@Controller('datos-marea')
@Auth(ValidRoles.tecnico, ValidRoles.coordinador, ValidRoles.admin)
export class DatosMareaController {
    constructor(
        private readonly ingestaService: IngestaMareaService,
        private readonly conciliacionService: ConciliacionMareaService,
        private readonly validacionService: ValidacionMareaService,
        private readonly correccionService: CorreccionMareaService,
        private readonly operacionesService: OperacionesMareaService,
        private readonly consolidacionService: ConsolidacionMareaService,
        private readonly exportacionService: ExportacionMareaService,
        private readonly informeFinalService: InformeFinalService,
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

    /** Lo que el observador cambió en OBS 2027: solo lo ven quienes coordinan. */
    @Get('lotes/:loteId/historial-observador')
    @Auth(ValidRoles.coordinador, ValidRoles.admin)
    historialDelObservador(@Param('loteId', ParseUUIDPipe) loteId: string) {
        return this.correccionService.historialDelObservador(loteId);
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

    /** Con `simular`, dice qué cambiaría sin guardarlo. */
    @Post('lotes/:loteId/operaciones')
    corregir(@Param('loteId', ParseUUIDPipe) loteId: string, @Query('simular', new DefaultValuePipe(false), ParseBoolPipe) simular: boolean, @Body() dto: OperacionDto, @GetUser() user: User) {
        return this.correccionService.corregir(loteId, dto, user.id, simular);
    }

    @Get('lotes/:loteId/operaciones')
    obtenerHistorial(@Param('loteId', ParseUUIDPipe) loteId: string, @Query('pagina', new DefaultValuePipe(1), ParseIntPipe) pagina: number) {
        return this.operacionesService.historial(loteId, Math.max(1, pagina));
    }

    @Post('lotes/:loteId/operaciones/:operacionId/deshacer')
    deshacerOperacion(@Param('loteId', ParseUUIDPipe) loteId: string, @Param('operacionId', ParseUUIDPipe) operacionId: string, @GetUser() user: User) {
        return this.operacionesService.deshacer(loteId, operacionId, user.id);
    }

    @Post('lotes/:loteId/control-largo-peso')
    controlarLargoPeso(@Param('loteId', ParseUUIDPipe) loteId: string, @Body() dto: ControlLargoPesoDto, @GetUser() user: User) {
        return this.correccionService.controlarLargoPeso(loteId, dto.activo, user.id);
    }

    @Post('lotes/:loteId/curva-largo-peso')
    ajustarCurvasLargoPeso(@Param('loteId', ParseUUIDPipe) loteId: string, @GetUser() user: User) {
        return this.correccionService.ajustarCurvasLargoPeso(loteId, user.id);
    }

    @Post('lotes/:loteId/produccion-dia')
    guardarProduccionDia(@Param('loteId', ParseUUIDPipe) loteId: string, @Body() dto: GuardarProduccionDiaDto, @GetUser() user: User) {
        return this.correccionService.guardarProduccionDia(loteId, dto, user.id);
    }

    @Post('lotes/:loteId/advertencias/aceptar-regla')
    aceptarRegla(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: AceptarReglaDto,
        @GetUser() user: User,
    ) {
        return this.correccionService.aceptarRegla(loteId, dto, user.id);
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

    @Post('lotes/:loteId/acciones/reemplazar-especie')
    reemplazarEspecie(@Param('loteId', ParseUUIDPipe) loteId: string, @Query('simular', new DefaultValuePipe(false), ParseBoolPipe) simular: boolean, @Body() dto: ReemplazarEspecieDto, @GetUser() user: User) {
        return this.correccionService.reemplazarEspecie(loteId, dto, user.id, simular);
    }

    @Post('lotes/:loteId/acciones/recalcular-pesos')
    recalcularPesosMuestras(@Param('loteId', ParseUUIDPipe) loteId: string, @Query('simular', new DefaultValuePipe(false), ParseBoolPipe) simular: boolean, @Body() dto: RecalcularPesosDto, @GetUser() user: User) {
        return this.correccionService.recalcularPesosMuestras(loteId, dto, user.id, simular);
    }

    @Post('lotes/:loteId/acciones/convertir-descartes')
    convertirDescartes(@Param('loteId', ParseUUIDPipe) loteId: string, @Query('simular', new DefaultValuePipe(false), ParseBoolPipe) simular: boolean, @Body() dto: ConvertirDescartesDto, @GetUser() user: User) {
        return this.correccionService.convertirDescartes(loteId, dto, user.id, simular);
    }

    @Post('lotes/:loteId/acciones/desplazar-fechas')
    desplazarFechasLances(@Param('loteId', ParseUUIDPipe) loteId: string, @Query('simular', new DefaultValuePipe(false), ParseBoolPipe) simular: boolean, @Body() dto: DesplazarFechasDto, @GetUser() user: User) {
        return this.correccionService.desplazarFechasLances(loteId, dto, user.id, simular);
    }

    @Post('lotes/:loteId/acciones/unificar-artes')
    unificarArtes(@Param('loteId', ParseUUIDPipe) loteId: string, @Query('simular', new DefaultValuePipe(false), ParseBoolPipe) simular: boolean, @Body() dto: UnificarArtesDto, @GetUser() user: User) {
        return this.correccionService.unificarArtes(loteId, dto, user.id, simular);
    }

    @Post('lotes/:loteId/acciones/cambiar-factor')
    cambiarFactor(@Param('loteId', ParseUUIDPipe) loteId: string, @Query('simular', new DefaultValuePipe(false), ParseBoolPipe) simular: boolean, @Body() dto: CambiarFactorDto, @GetUser() user: User) {
        return this.correccionService.cambiarFactor(loteId, dto, user.id, simular);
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
        @GetUser() user: User,
    ) {
        return this.consolidacionService.consolidarLote(loteId, user.id);
    }

    @Post('lotes/:loteId/reabrir')
    reabrirLote(
        @Param('loteId', ParseUUIDPipe) loteId: string,
        @Body() dto: ReabrirLoteDto,
        @GetUser() user: User,
    ) {
        return this.consolidacionService.reabrirCorreccion(loteId, dto.motivo, user.id);
    }

    @Get('lotes/:loteId/exportar')
    exportarMarea(@Param('loteId', ParseUUIDPipe) loteId: string, @GetUser() user: User) {
        return this.exportacionService.exportar(loteId, user);
    }

    @Get('marea/:mareaId/informe-final')
    prepararInformeFinal(@Param('mareaId', ParseUUIDPipe) mareaId: string, @GetUser() user: User) {
        return this.informeFinalService.preparar(mareaId, user);
    }

    @Post('marea/:mareaId/informe-final')
    async generarInformeFinal(
        @Param('mareaId', ParseUUIDPipe) mareaId: string,
        @Body() dto: GenerarInformeFinalDto,
        @GetUser() user: User,
        @Res() res: Response,
    ) {
        const { buffer, nombre, avisos } = await this.informeFinalService.generar(mareaId, dto, user);
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        );
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`);
        res.setHeader('X-Informe-Avisos', encodeURIComponent(JSON.stringify(avisos)));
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
