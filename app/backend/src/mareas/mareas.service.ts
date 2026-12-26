import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessRulesService } from '../common/business-rules/business-rules.service';
import { User } from '@prisma/client';
import { AlertaEstado, AlertaPrioridad } from '../alerts/alerts.enums';
import { CreateMareaDto } from './dto/create-marea.dto';
import { UpdateMareaDto } from './dto/update-marea.dto';

import { MailService } from '../mail/mail.service';
import { ClaimMareaDto } from './dto/claim-marea.dto';
import { AlertsService } from '../alerts/alerts.service';
import { MareaEstado, TipoEtapa, TipoMarea } from './mareas.constants';
import { EnviarProtocolizacionDto } from './dto/enviar-protocolizacion.dto';
import { ConfirmarProtocolizacionDto } from './dto/confirmar-protocolizacion.dto';
import { MareaEtapaMetadata } from './interfaces/marea-etapa-metadata.interface';
import { ProtocolizacionLoteMetadata } from './interfaces/protocolizacion-lote-metadata.interface';
import { MareaMetadata } from './types/marea-metadata.types';
import { DateUtils } from '../common/utils/date.utils';
import { MareaUtils } from '../common/utils/marea.utils';
import { calcularRangoMareaObservador, calcularFrancosEnRango } from '../utils/estado-observador.util';
import { MareaFrancosResponseDto, MareaFrancoObservadorDto } from './dto/marea-francos-response.dto';
import { ConfigService } from '@nestjs/config';
import * as ExcelJS from 'exceljs';
import { DateTime } from 'luxon';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { DriveStorageService } from '../files/drive-storage.service';
import { JobQueueService } from '../jobs/job-queue.service';
import { JobType } from '@prisma/client';@Injectable()
export class MareasService {
    private readonly logger = new Logger(MareasService.name);
    // Fuentes únicas de verdad para estados operativos
    // Fuentes únicas de verdad para estados operativos
    private readonly ESTADOS_NAVEGANDO = [MareaEstado.EN_EJECUCION];
    private readonly ESTADOS_REVISION = [
        MareaEstado.ENTREGADA_RECIBIDA,
        MareaEstado.VERIFICACION_INICIAL,
        MareaEstado.EN_CORRECCION,
        MareaEstado.PENDIENTE_DE_INFORME,
        MareaEstado.ESPERANDO_REVISION
    ];

    constructor(
        private readonly prisma: PrismaService,
        private readonly mailService: MailService,
        private readonly alertsService: AlertsService,
        private readonly businessRulesService: BusinessRulesService,
        private readonly configService: ConfigService,
        private readonly driveStorageService: DriveStorageService,
        private readonly jobQueueService: JobQueueService
    ) { }


    private get rules() {
        return this.businessRulesService.getRules();
    }

    async findOne(id: string) {
        const marea = await this.prisma.marea.findUnique({
            where: { id },
            include: {
                buque: {
                    include: {
                        tipoFlota: true
                    }
                },
                observadorPrincipal: true,
                pesqueria: true,
                estadoActual: true,
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: {
                        puertoZarpada: true,
                        puertoArribo: true,
                        pesqueria: true,
                        observadores: {
                            include: { observador: true }
                        }
                    }
                },
                movimientos: {
                    orderBy: { fechaHora: 'desc' },
                    include: {
                        usuario: true,
                        estadoDesde: true,
                        estadoHasta: true
                    }
                },
                archivos: {
                    orderBy: { fechaSubida: 'desc' },
                    include: {
                        usuarioSubio: true,
                        movimientoOrigen: true
                    }
                }
            }
        });

        if (!marea) throw new NotFoundException('Marea no encontrada');
        return {
            ...marea,
            observaciones: marea.observaciones || '',
            id_marea: MareaUtils.formatCodigo(marea as any),
            etapas: marea.etapas.map(e => ({
                ...e,
                durationDays: MareaUtils.calculateStageDays(e)
            }))
        };
    }

    async update(id: string, updateMareaDto: UpdateMareaDto, files?: Array<Express.Multer.File>, user?: User) {
        const {
            etapas,
            artePrincipalId,
            arteId,
            pesqueriaId,
            observadorId,
            observadorPrincipalId,
            observadoresSecundariosPlanificados,
            buqueId,
            archivosToDelete,
            ...data
        } = updateMareaDto;


        // 1. Obtención inicial de marea para validaciones de integridad
        const mareaActual = await this.prisma.marea.findUnique({
            where: { id },
            include: { estadoActual: true }
        });

        if (!mareaActual) throw new NotFoundException('Marea no encontrada');

        // 2. Restricción de edición de datos básicos según estado (Regla de negocio crítica)
        const estadoCodigo = mareaActual.estadoActual.codigo;
        const esPreparatoria = estadoCodigo === MareaEstado.DESIGNADA || estadoCodigo === MareaEstado.A_REASIGNAR;

        const camposProtegidosModificados =
            (updateMareaDto.anioMarea !== undefined && updateMareaDto.anioMarea !== mareaActual.anioMarea) ||
            (updateMareaDto.nroMarea !== undefined && updateMareaDto.nroMarea !== mareaActual.nroMarea) ||
            (updateMareaDto.tipoMarea !== undefined && updateMareaDto.tipoMarea !== mareaActual.tipoMarea) ||
            (buqueId !== undefined && buqueId !== mareaActual.buqueId) ||
            (observadorPrincipalId !== undefined && observadorPrincipalId !== mareaActual.observadorPrincipalId) ||
            (pesqueriaId !== undefined && pesqueriaId !== mareaActual.pesqueriaId) ||
            (artePrincipalId !== undefined && artePrincipalId !== mareaActual.artePrincipalId);

        if (!esPreparatoria && camposProtegidosModificados) {
            throw new BadRequestException(`No se pueden modificar los datos de identidad, buque, observador, pesquería o arte de pesca una vez que la marea ha salido de los estados de planificación (DESIGNADA/A_REASIGNAR).`);
        }

        // 3. Validar impedimentos si cambia el observador principal
        const targetObsId = observadorPrincipalId || observadorId;
        if (targetObsId && targetObsId !== mareaActual.observadorPrincipalId) {
            const obs = await this.prisma.observador.findUnique({
                where: { id: targetObsId },
                select: { conImpedimento: true, motivoImpedimento: true }
            });
            if (obs?.conImpedimento) {
                throw new BadRequestException(`No se puede asignar el observador porque posee un impedimento: ${obs.motivoImpedimento || 'Sin motivo'}.`);
            }
        }

        await this.prisma.$transaction(async (tx) => {
            // Validaciones cruzadas de negocio

            // 1. Regla de Observador: Si hay un cambio en fechaFinObservador o fechaInicioObservador
            if (updateMareaDto.fechaFinObservador !== undefined || updateMareaDto.fechaInicioObservador !== undefined) {
                const current = await tx.marea.findUnique({
                    where: { id },
                    select: { fechaInicioObservador: true, fechaFinObservador: true }
                });

                const fin = updateMareaDto.fechaFinObservador !== undefined ? updateMareaDto.fechaFinObservador : current?.fechaFinObservador;
                const inicio = updateMareaDto.fechaInicioObservador !== undefined ? updateMareaDto.fechaInicioObservador : current?.fechaInicioObservador;

                // Solo validamos si hay un periodo (fin no es nulo)
                if (fin) {
                    if (!inicio) {
                        throw new BadRequestException('Si se especifica la fecha de fin del observador, la fecha de inicio es obligatoria.');
                    }
                    if (new Date(inicio as any) > new Date(fin as any)) {
                        throw new BadRequestException('La fecha de inicio del observador no puede ser posterior a la de fin.');
                    }

                    // Validación de integridad de estado: No se puede finalizar si está en curso/designada
                    const marea = await tx.marea.findUnique({
                        where: { id },
                        include: { estadoActual: true }
                    });
                    const codigoEstado = marea.estadoActual.codigo;
                    if (codigoEstado === MareaEstado.DESIGNADA || codigoEstado === MareaEstado.EN_EJECUCION) {
                        throw new BadRequestException(`No se puede establecer la fecha de fin del observador mientras la marea esté en estado ${marea.estadoActual.nombre}.`);
                    }

                    // No se puede indicar fecha_fin_observador si hay etapas sin arribo
                    const currentEtapas = updateMareaDto.etapas;
                    if (currentEtapas) {
                        const hasOpenStages = currentEtapas.some(e => !e.fechaArribo);
                        if (hasOpenStages) {
                            throw new BadRequestException('No se puede establecer la fecha de fin del observador si existen etapas sin fecha de arribo.');
                        }
                    } else {
                        const openStagesCount = await tx.mareaEtapa.count({
                            where: {
                                mareaId: id,
                                fechaArribo: null
                            }
                        });
                        if (openStagesCount > 0) {
                            throw new BadRequestException('No se puede establecer la fecha de fin del observador si existen etapas sin fecha de arribo.');
                        }
                    }
                }
            }

            // 2. Regla de Protocolización: Atómica (todos o ninguno)
            // Solo validamos si alguno de los campos de protocolización viene en el DTO (cambio intencional)
            if (updateMareaDto.nroProtocolizacion !== undefined ||
                updateMareaDto.anioProtocolizacion !== undefined ||
                updateMareaDto.fechaProtocolizacion !== undefined) {

                const current = await tx.marea.findUnique({
                    where: { id },
                    select: { nroProtocolizacion: true, anioProtocolizacion: true, fechaProtocolizacion: true }
                });

                const nro = updateMareaDto.nroProtocolizacion !== undefined ? updateMareaDto.nroProtocolizacion : current?.nroProtocolizacion;
                const anio = updateMareaDto.anioProtocolizacion !== undefined ? updateMareaDto.anioProtocolizacion : current?.anioProtocolizacion;
                const fecha = updateMareaDto.fechaProtocolizacion !== undefined ? updateMareaDto.fechaProtocolizacion : current?.fechaProtocolizacion;

                const values = [nro, anio, fecha];
                const someDefined = values.some(v => v !== null && v !== undefined);
                const allDefined = values.every(v => v !== null && v !== undefined);

                if (someDefined && !allDefined) {
                    throw new BadRequestException('Los campos de protocolización (número, año y fecha) deben completarse todos juntos o permanecer todos vacíos.');
                }
            }

            const updateData: any = { ...data };

            // Procesamiento de campos con soporte para NULL
            const processDate = (val: any) => {
                if (val === undefined || val === null) return val;
                const d = new Date(val);
                return isNaN(d.getTime()) ? null : d;
            };

            // Relaciones foráneas de Prisma
            if (buqueId !== undefined && buqueId !== null) {
                updateData.buque = { connect: { id: buqueId } };
            }

            const finalArteId = artePrincipalId !== undefined ? artePrincipalId : arteId;
            if (finalArteId !== undefined) {
                updateData.artePrincipal = finalArteId ? { connect: { id: finalArteId } } : { disconnect: true };
            }

            const finalObsId = observadorPrincipalId !== undefined ? observadorPrincipalId : observadorId;
            if (finalObsId !== undefined) {
                updateData.observadorPrincipal = finalObsId ? { connect: { id: finalObsId } } : { disconnect: true };
            }

            if (pesqueriaId !== undefined) {
                updateData.pesqueria = pesqueriaId ? { connect: { id: pesqueriaId } } : { disconnect: true };
            }

            if (updateMareaDto.fechaZarpadaEstimada !== undefined) updateData.fechaZarpadaEstimada = processDate(updateMareaDto.fechaZarpadaEstimada);
            if (updateMareaDto.fechaInicioObservador !== undefined) updateData.fechaInicioObservador = processDate(updateMareaDto.fechaInicioObservador);
            if (updateMareaDto.fechaFinObservador !== undefined) updateData.fechaFinObservador = processDate(updateMareaDto.fechaFinObservador);
            if (updateMareaDto.fechaProtocolizacion !== undefined) updateData.fechaProtocolizacion = processDate(updateMareaDto.fechaProtocolizacion);

            // Otros campos que pueden ser nulos
            if (updateMareaDto.diasZonaAustral !== undefined) updateData.diasZonaAustral = updateMareaDto.diasZonaAustral;
            if (updateMareaDto.nroProtocolizacion !== undefined) updateData.nroProtocolizacion = updateMareaDto.nroProtocolizacion;
            if (updateMareaDto.anioProtocolizacion !== undefined) updateData.anioProtocolizacion = updateMareaDto.anioProtocolizacion;
            if (updateMareaDto.diasEstimados !== undefined) updateData.diasEstimados = updateMareaDto.diasEstimados;
            if (updateMareaDto.tipoCalculoZonaAustral !== undefined) updateData.tipoCalculoZonaAustral = updateMareaDto.tipoCalculoZonaAustral;

            // Actualizar borrador de observadores secundarios en metadata
            if (observadoresSecundariosPlanificados !== undefined) {
                const principalId = updateData.observadorPrincipalId !== undefined
                    ? updateData.observadorPrincipalId
                    : (mareaActual as any).observadorPrincipalId;

                await this.validateObservadoresSecundariosPlanificados(
                    observadoresSecundariosPlanificados,
                    principalId,
                    id
                );

                const metadataActual = ((mareaActual as any).metadata as MareaMetadata) || {};
                updateData.metadata = {
                    ...metadataActual,
                    observadoresSecundariosPlanificados: observadoresSecundariosPlanificados
                } as MareaMetadata;
            } else if (updateData.observadorPrincipalId) {
                const metadataActual = ((mareaActual as any).metadata as MareaMetadata) || {};
                if (metadataActual.observadoresSecundariosPlanificados?.length) {
                    await this.validateObservadoresSecundariosPlanificados(
                        metadataActual.observadoresSecundariosPlanificados,
                        updateData.observadorPrincipalId,
                        id
                    );
                }
            }


            let huboCambios = false;
            if (Object.keys(updateData).length > 0) {
                await tx.marea.update({
                    where: { id },
                    data: updateData
                });
                huboCambios = true;
            }

            if (etapas !== undefined) {
                huboCambios = true;
                // Eliminar etapas que no vienen en el payload (etapas borradas en el frontend)
                const payloadEtapaIds = etapas.map(e => e.id).filter(id => !!id);
                await tx.mareaEtapa.deleteMany({
                    where: {
                        mareaId: id,
                        id: { notIn: payloadEtapaIds as string[] }
                    }
                });

                this.validateStagesChronology(etapas);
                this.validateStagesIntegrity(etapas);

                // Bloquear creación de nuevas etapas si la última etapa (existente en BD) tiene la intención de cierre
                const [ultimaEtapaEnBd] = await tx.mareaEtapa.findMany({
                    where: { mareaId: id },
                    orderBy: { nroEtapa: 'desc' },
                    take: 1
                });

                if (ultimaEtapaEnBd) {
                    const ultimaEtapaAny: any = ultimaEtapaEnBd;
                    const metadata = (ultimaEtapaAny.metadata as any) as import('./interfaces/marea-etapa-metadata.interface').MareaEtapaMetadata;
                    if (metadata?.opcionesCierre?.finalizarMareaAlArribo === true) {
                        const nuevasEtapas = etapas.filter(e => !e.id);
                        if (nuevasEtapas.length > 0) {
                            throw new BadRequestException('No se pueden agregar nuevas etapas porque la etapa en curso está marcada para finalizar la marea al arribo.');
                        }
                    }

                    // Auditoría de cambio de intención de cierre diferido
                    const ultimaEtapaPayload = etapas[etapas.length - 1];
                    const intencionPrevia = metadata?.opcionesCierre?.finalizarMareaAlArribo || false;
                    const intencionNueva = (ultimaEtapaPayload?.metadata as any)?.opcionesCierre?.finalizarMareaAlArribo || false;

                    if (intencionPrevia !== intencionNueva) {
                        await tx.mareaMovimiento.create({
                            data: {
                                mareaId: id,
                                fechaHora: new Date(),
                                usuarioId: user?.id ?? null,
                                tipoEvento: 'EDICION_ESTRUCTURA',
                                detalle: `${intencionNueva ? 'Activada' : 'Desactivada'} intención de cierre de marea al arribo en etapa #${ultimaEtapaEnBd.nroEtapa} (Guardado diferido).`
                            }
                        });
                    }
                }
                for (const etapa of etapas) {
                    const { observadores, id: etapaId, ...rest } = etapa;
                    const etapaData: any = { ...rest };
                    let currentEtapaId = etapaId;

                    // Sanitize UUIDs
                    etapaData.puertoZarpadaId = this.sanitizeUuid(etapaData.puertoZarpadaId);
                    etapaData.puertoArriboId = this.sanitizeUuid(etapaData.puertoArriboId);
                    etapaData.pesqueriaId = this.sanitizeUuid(etapaData.pesqueriaId);

                    if (etapaData.fechaZarpada) etapaData.fechaZarpada = new Date(etapaData.fechaZarpada);
                    if (etapaData.fechaArribo) etapaData.fechaArribo = new Date(etapaData.fechaArribo);

                    if (currentEtapaId) {
                        const existing = await tx.mareaEtapa.findFirst({
                            where: { id: currentEtapaId, mareaId: id }
                        });
                        if (!existing) {
                            throw new NotFoundException('Etapa no encontrada para la marea.');
                        }

                        // Asegurar persistencia de metadata
                        if (etapa.metadata !== undefined) {
                            etapaData.metadata = etapa.metadata;
                        }

                        // Proteccion de fuentes: No permitir nulificar si no viene en el payload
                        if (etapa.fuentesZarpada !== undefined && etapa.fuentesZarpada !== null) {
                            etapaData.fuentesZarpada = etapa.fuentesZarpada;
                        }
                        if (etapa.fuentesArribo !== undefined && etapa.fuentesArribo !== null) {
                            etapaData.fuentesArribo = etapa.fuentesArribo;
                        }

                        await tx.mareaEtapa.update({
                            where: { id: currentEtapaId },
                            data: etapaData
                        });
                    } else {
                        const created = await tx.mareaEtapa.create({
                            data: {
                                mareaId: id,
                                ...etapaData
                            }
                        });
                        currentEtapaId = created.id;
                    }

                    if (observadores) {
                        await tx.mareaEtapaObservador.deleteMany({
                            where: { etapaId: currentEtapaId }
                        });

                        for (const obs of observadores) {
                            await tx.mareaEtapaObservador.create({
                                data: {
                                    etapaId: currentEtapaId,
                                    observadorId: obs.observadorId,
                                    rol: obs.rol,
                                    esDesignado: obs.esDesignado ?? true
                                }
                            });
                        }
                    }
                }
            }

            if (huboCambios) {
                await tx.mareaMovimiento.create({
                    data: {
                        mareaId: id,
                        fechaHora: new Date(),
                        usuarioId: user?.id ?? null,
                        tipoEvento: 'EDICION_ESTRUCTURA',
                        detalle: 'Edición de datos básicos de la marea.'
                    }
                });
            }
        });

        // Trigger AI processing for pasajes uploaded during this edit session
        const unprocessedPasajes = await this.prisma.mareaArchivo.findMany({
            where: {
                mareaId: id,
                tipoArchivo: 'PASAJE'
            }
        });

        for (const pasaje of unprocessedPasajes) {
            const meta = pasaje.metadata as any;
            if (meta && meta.procesadoAi === false && meta.tempFilePath) {
                try {
                    await this.jobQueueService.addJob(
                        JobType.NOVEDADES_AI_PROCESS,
                        {
                            origen: 'UI',
                            mareaId: id,
                            mareaArchivoId: pasaje.id,
                            fuente: `ADJUNTO: ${meta.originalName}`,
                            emailSubject: `Pasaje UI - Marea ${id}`,
                            explicitDocType: 'PASAJE',
                            attachmentData: {
                                filePath: meta.tempFilePath,
                                mimetype: meta.mimetype,
                                filename: meta.originalName
                            }
                        }
                    );
                    
                    meta.procesadoAi = true;
                    await this.prisma.mareaArchivo.update({
                        where: { id: pasaje.id },
                        data: { metadata: meta }
                    });
                } catch (e) {
                    this.logger.error(`Error encolando trabajo AI para el pasaje ${pasaje.id}: ${e}`);
                }
            }
        }

        return this.findOne(id);
    }

    private formatMareaId(m: { tipoMarea: TipoMarea; nroMarea: number; anioMarea: number }): string {
        return MareaUtils.formatCodigo(m);
    }

    private resolveYear(year?: number): number {
        return year && !Number.isNaN(year) ? year : new Date().getFullYear();
    }

    private buildMareaYearFilter(year?: number) {
        const operationalYear = this.resolveYear(year);
        const startOfYear = new Date(operationalYear, 0, 1);
        const startOfNextYear = new Date(operationalYear + 1, 0, 1);

        // Regla unificada:
        // - incluir no terminadas (no protocolizadas ni canceladas) solo si el anio_marea es igual o 1 anterior al operativo
        // - incluir protocolizadas solo del anio seleccionado
        // - incluir canceladas solo si la fecha de fin del observador cae en el anio seleccionado
        const mareaYearFilter = {
            OR: [
                {
                    estadoActual: { codigo: { notIn: [MareaEstado.PROTOCOLIZADA, MareaEstado.CANCELADA] } },
                    anioMarea: { in: [operationalYear, operationalYear - 1] }
                },
                {
                    estadoActual: { codigo: MareaEstado.PROTOCOLIZADA },
                    OR: [
                        { anioProtocolizacion: operationalYear },
                        { anioMarea: operationalYear }
                    ]
                },
                {
                    estadoActual: { codigo: MareaEstado.CANCELADA },
                    OR: [
                        {
                            fechaFinObservador: {
                                gte: startOfYear,
                                lt: startOfNextYear
                            }
                        },
                        { anioMarea: operationalYear }
                    ]
                }
            ]
        };

        return { operationalYear, mareaYearFilter };
    }

    async getDashboardOperativo(year?: number, showAll?: boolean) {
        const { mareaYearFilter } = this.buildMareaYearFilter(year);

        const estadosWhere: any = { activo: true };
        if (!showAll) {
            estadosWhere.mostrarEnPanel = true;
        }

        const [estados, transiciones] = await Promise.all([
            this.prisma.estadoMarea.findMany({
                where: estadosWhere,
                orderBy: { orden: 'asc' }
            }),
            this.prisma.transicionEstado.findMany({
                where: { activo: true }
            })
        ]);

        const kpisRaw = await Promise.all(
            estados.map(async (e) => ({
                label: e.nombre,
                value: await this.prisma.marea.count({
                    where: { estadoActualId: e.id, activo: true, ...mareaYearFilter }
                }),
                codigo: e.codigo
            }))
        );

        const kpis = kpisRaw.filter(k => showAll || k.value > 0);

        const mareasWhere: any = {
            activo: true,
            ...mareaYearFilter
        };

        if (!showAll) {
            mareasWhere.estadoActual = {
                mostrarEnPanel: true
            };
        }

        const mareas = await (this.prisma as any).marea.findMany({
            where: mareasWhere,
            select: {
                id: true,
                nroMarea: true,
                anioMarea: true,
                tipoMarea: true,
                estadoActualId: true,
                diasEstimados: true,
                fechaZarpadaEstimada: true,
                fechaInicioObservador: true,
                fechaFinObservador: true,
                artePrincipalId: true,
                iniciaEnProspeccion: true,
                desestimada: true,
                buque: {
                    select: {
                        id: true,
                        nombreBuque: true,
                        matricula: true,
                        puertoBaseId: true,
                        pesqueriaHabitual: true,
                        tipoFlota: {
                            select: {
                                nombre: true
                            }
                        }
                    }
                },
                observadorPrincipal: true,
                pesqueria: true,
                estadoActual: {
                    select: {
                        id: true,
                        codigo: true,
                        nombre: true,
                        categoria: true
                    }
                },
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    select: {
                        id: true,
                        nroEtapa: true,
                        tipoEtapa: true,
                        fechaZarpada: true,
                        fechaArribo: true,
                        observaciones: true,
                        metadata: true,
                        puertoZarpada: { select: { nombre: true } },
                        puertoArribo: { select: { nombre: true } },
                        pesqueria: { select: { nombre: true } },
                        observadores: {
                            select: {
                                rol: true,
                                esDesignado: true,
                                observador: {
                                    select: {
                                        id: true,
                                        nombre: true,
                                        apellido: true,
                                        fotoUrl: true
                                    }
                                }
                            }
                        }
                    }
                }
            },
            orderBy: [
                { anioMarea: 'desc' },
                { nroMarea: 'desc' }
            ]
        });

        // Fetch active alerts for these mareas
        const mareaIds = mareas.map(m => m.id);
        const activeAlerts = await this.prisma.alerta.findMany({
            where: {
                referenciaId: { in: mareaIds },
                estado: 'PENDIENTE'
            }
        });

        const items = mareas.map((m: any) => {
            // Las etapas vienen ordenadas por nroEtapa ASC desde Prisma
            const etapasSorted = [...m.etapas].sort((a: any, b: any) => a.nroEtapa - b.nroEtapa);
            const etapaInicial = etapasSorted[0] || null;
            const etapaFinal = etapasSorted[etapasSorted.length - 1] || null;
            const primaryObs = m.observadorPrincipal || etapaFinal?.observadores[0]?.observador || null;
            const allowedTransitions = transiciones.filter(t => t.estadoOrigenId === m.estadoActualId);

            const actionsAvailable: Record<string, any> = {};
            allowedTransitions.forEach(t => {
                actionsAvailable[t.accion] = {
                    enabled: true,
                    label: t.etiqueta,
                    toState: t.estadoDestinoId
                };
            });

            const progreso = this.calculateProgress(m);

            return {
                id: m.id,
                id_marea: this.formatMareaId(m),
                anio_marea: m.anioMarea,
                nro_marea: m.nroMarea,
                buque_nombre: m.buque.nombreBuque,
                flota: m.buque.tipoFlota?.nombre || 'Indeterminada',
                puertoBaseId: m.buque.puertoBaseId,
                estado: m.estadoActual.nombre,
                estado_codigo: m.estadoActual.codigo,
                fecha_zarpada: etapaInicial?.fechaZarpada || m.fechaZarpadaEstimada,
                puerto: etapaFinal?.puertoArribo?.nombre || etapaFinal?.puertoZarpada?.nombre || 'N/D',
                puerto_zarpada: etapaInicial?.puertoZarpada?.nombre || 'N/D',
                puerto_arribo: etapaFinal?.puertoArribo?.nombre,
                fecha_arribo: etapaFinal?.fechaArribo,
                observador: primaryObs ? `${primaryObs.nombre} ${primaryObs.apellido}` : 'Sin asignar',
                observador_id: primaryObs?.id ?? null,
                observador_foto_url: primaryObs?.fotoUrl ?? null,
                progreso,
                en_tierra: m.estadoActual.codigo === MareaEstado.EN_EJECUCION && etapaFinal?.fechaArribo !== null,
                en_prospeccion: (m.estadoActual.codigo === MareaEstado.EN_EJECUCION && etapaFinal?.fechaArribo === null && etapaFinal?.tipoEtapa === 'EP') ||
                                (m.estadoActual.codigo === MareaEstado.DESIGNADA && m.iniciaEnProspeccion === true),
                total_etapas: etapaFinal?.nroEtapa || 1,
                dias_navegados: MareaUtils.calculateNavigatedDays(m),
                dias_marea: m.fechaInicioObservador ? DateUtils.calculateInclusiveDays(m.fechaInicioObservador, m.fechaFinObservador) : 0,
                alertas: activeAlerts.filter((a: any) => a.referenciaId === m.id),
                desestimada: m.desestimada || false,
                intencion_cierre: m.estadoActual.codigo.trim().toUpperCase() === MareaEstado.EN_EJECUCION &&
                    (etapaFinal?.metadata as unknown as MareaEtapaMetadata)?.opcionesCierre?.finalizarMareaAlArribo === true,
                actionsAvailable,
                dias_estimados: m.diasEstimados,
                buqueId: m.buque.id,
                pesqueriaId: m.pesqueria?.id,
                artePrincipalId: (m as any).artePrincipalId, // Tipado seguro para Prisma
                observadorPrincipalId: m.observadorPrincipal?.id,
                fecha_zarpada_estimada_cruda: m.fechaZarpadaEstimada,
                pesquerias_nombres: Array.from(new Set([
                    m.pesqueria?.nombre,
                    ...m.etapas.map(e => e.pesqueria?.nombre)
                ].filter(Boolean) as string[]))
            };
        });

        return {
            kpis,
            items
        };
    }

    async getDashboardKpis(year?: number) {
        const { mareaYearFilter } = this.buildMareaYearFilter(year);

        const [buquesActivos, observadoresDisponibles, mareasDesignadas, listasParaProtocolizar, mareasEnRevision, novedadesPendientes] = await Promise.all([
            this.prisma.marea.groupBy({
                by: ['buqueId'],
                where: {
                    activo: true,
                    ...mareaYearFilter,
                    buque: {
                        activo: true
                    },
                    estadoActual: {
                        codigo: { in: this.ESTADOS_NAVEGANDO }
                    }
                },
                _count: {
                    _all: true
                }
            }),
            this.prisma.observador.count({
                where: {
                    activo: true,
                    disponible: true
                }
            }),
            this.prisma.marea.count({
                where: {
                    activo: true,
                    ...mareaYearFilter,
                    estadoActual: {
                        codigo: MareaEstado.DESIGNADA
                    }
                }
            }),
            this.prisma.marea.count({
                where: {
                    activo: true,
                    ...mareaYearFilter,
                    estadoActual: {
                        codigo: MareaEstado.PARA_PROTOCOLIZAR
                    }
                }
            }),
            this.prisma.marea.count({
                where: {
                    activo: true,
                    ...mareaYearFilter,
                    estadoActual: {
                        codigo: { in: this.ESTADOS_REVISION }
                    }
                }
            }),
            this.prisma.observadorNovedad.count({
                where: {
                    activo: true,
                    estadoAprobacion: 'PENDIENTE'
                }
            })
        ]);

        return {
            flotaActiva: buquesActivos.length,
            observadoresDisponibles,
            mareasDesignadas,
            listasParaProtocolizar,
            enRevision: mareasEnRevision,
            novedadesPendientes
        };
    }

    async getFleetDistributionByFishery(year?: number) {
        const { mareaYearFilter } = this.buildMareaYearFilter(year);
        const activeStates = [MareaEstado.DESIGNADA, ...this.ESTADOS_NAVEGANDO];

        const activeMareas = await (this.prisma as any).marea.findMany({
            where: {
                activo: true,
                ...mareaYearFilter,
                estadoActual: {
                    codigo: { in: activeStates }
                }
            },
            include: {
                estadoActual: true,
                buque: {
                    select: {
                        nombreBuque: true,
                        tipoFlota: true
                    }
                },
                pesqueria: true,
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: { pesqueria: true }
                }
            } as any
        });

        const distributionMap = new Map<string, {
            vessels: Map<string, { id: string; name: string; status: string; tipoFlota: any }>;
            stats: Record<string, { count: number, nombre: string }>
        }>();

        activeMareas.forEach((marea: any) => {
            let label = 'Sin pesquería';

            if (marea.etapas && marea.etapas.length > 0) {
                // Priorizar la etapa más reciente (ordenadas por nroEtapa asc)
                const lastStage = marea.etapas[marea.etapas.length - 1];
                label = lastStage.pesqueria?.nombre || 'Sin pesquería';
            } else if (marea.pesqueria?.nombre) {
                label = marea.pesqueria.nombre;
            }

            const vesselName = marea.buque.nombreBuque;
            const mareaCode = `${marea.tipoMarea}-${String(marea.nroMarea).padStart(3, '0')}-${String(marea.anioMarea).slice(-2)}`;
            const status = marea.estadoActual?.codigo ?? MareaEstado.EN_EJECUCION;
            const tipoFlota = marea.buque.tipoFlota;
            const fleetCode = tipoFlota?.codigo || 'INDETERMINADO';
            const fleetName = tipoFlota?.nombre || 'Indeterminado';

            if (!distributionMap.has(label)) {
                distributionMap.set(label, { vessels: new Map(), stats: {} });
            }

            const item = distributionMap.get(label)!;
            // Usar mareaCode como llave para permitir múltiples mareas del mismo buque en la distribución
            item.vessels.set(mareaCode, { id: marea.id, name: vesselName, status, tipoFlota });

            if (!item.stats[fleetCode]) {
                item.stats[fleetCode] = { count: 0, nombre: fleetName };
            }
            item.stats[fleetCode].count++;
        });

        const distribution = Array.from(distributionMap.entries())
            .map(([label, data]) => ({
                label,
                count: data.vessels.size,
                stats: data.stats,
                vessels: Array.from(data.vessels.entries())
                    .map(([code, vesselData]) => ({ mareaCode: code, ...vesselData }))
                    .sort((a, b) => a.name.localeCompare(b.name))
            }))
            .sort((a, b) => b.count - a.count);

        return {
            total: activeMareas.length,
            distribution
        };
    }

    async getRecentMovements(days: number) {
        // Asegurar que days sea válido (por defecto 7)
        const daysToLookBack = days || 7;
        const now = DateUtils.getNow(); // getNow() returns start of day
        const limitDate = new Date(now);
        limitDate.setDate(limitDate.getDate() - daysToLookBack);
        // Reset a inicio del dia (ya viene truncado por getNow, pero por seguridad)
        limitDate.setHours(0, 0, 0, 0);

        // Buscar etapas con fecha de zarpada o arribo dentro del rango
        const etapas = await this.prisma.mareaEtapa.findMany({
            where: {
                OR: [
                    {
                        fechaZarpada: {
                            gte: limitDate
                        }
                    },
                    {
                        fechaArribo: {
                            gte: limitDate
                        }
                    }
                ]
            },
            include: {
                marea: {
                    include: {
                        buque: true,
                        observadorPrincipal: true
                    }
                },
                puertoZarpada: true,
                puertoArribo: true,
                observadores: {
                    where: { rol: 'PRINCIPAL' },
                    include: { observador: true }
                }
            }
        });

        // Procesar y aplanar los eventos
        const events: any[] = [];

        for (const etapa of etapas) {
            const marea = etapa.marea;
            const primaryObs = marea.observadorPrincipal || etapa.observadores[0]?.observador;
            const obsName = primaryObs ? `${primaryObs.apellido}, ${primaryObs.nombre} ` : 'Sin Asignar';
            const mareaCode = MareaUtils.formatCodigo(marea as any);
            const buqueName = marea.buque.nombreBuque;

            // Agregar evento ZARPADA si aplica
            if (etapa.fechaZarpada && new Date(etapa.fechaZarpada) >= limitDate && (etapa as any).puertoZarpada) {
                // Intentar extraer la fecha precisa de la metadata (eventDate es el estándar del sistema, fecha es alternativo)
                const metadataZarpada = etapa.fuentesZarpada as any;
                const preciseDateValue = metadataZarpada?.eventDate || metadataZarpada?.fecha;
                const preciseDate = preciseDateValue ? new Date(preciseDateValue) : etapa.fechaZarpada;

                events.push({
                    id: `zar - ${etapa.id} `,
                    buque: buqueName,
                    marea: mareaCode,
                    observador: obsName,
                    etapa: etapa.nroEtapa || 1,
                    tipo: 'ZARPADA',
                    fecha: preciseDate, // Usar la fecha precisa si existe, sino la de la DB
                    fechaDb: etapa.fechaZarpada, // Guardar la original para mostrar en UI si es necesario
                    puerto: (etapa as any).puertoZarpada?.nombre || 'N/D',
                    fuentes: etapa.fuentesZarpada,
                    vesselId: marea.buqueId,
                    mareaId: marea.id
                });
            }

            // Agregar evento ARRIBO si aplica
            if (etapa.fechaArribo && new Date(etapa.fechaArribo) >= limitDate && (etapa as any).puertoArribo) {
                // Intentar extraer la fecha precisa de la metadata (eventDate es el estándar del sistema, fecha es alternativo)
                const metadataArribo = etapa.fuentesArribo as any;
                const preciseDateValue = metadataArribo?.eventDate || metadataArribo?.fecha;
                const preciseDate = preciseDateValue ? new Date(preciseDateValue) : etapa.fechaArribo;

                events.push({
                    id: `arr - ${etapa.id} `,
                    buque: buqueName,
                    marea: mareaCode,
                    observador: obsName,
                    etapa: etapa.nroEtapa || 1,
                    tipo: 'ARRIBO',
                    fecha: preciseDate, // Usar la fecha precisa si existe, sino la de la DB
                    fechaDb: etapa.fechaArribo, // Guardar la original para mostrar en UI si es necesario
                    puerto: (etapa as any).puertoArribo?.nombre || 'N/D',
                    fuentes: etapa.fuentesArribo,
                    vesselId: marea.buqueId,
                    mareaId: marea.id
                });
            }
        }

        // Ordenar por fecha descendente (más reciente primero)
        const sortedEvents = events.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

        // Obtener la fecha de la última modificación en mareas_etapas
        const lastStageUpdate = await this.prisma.mareaEtapa.findFirst({
            orderBy: { updatedAt: 'desc' },
            select: { updatedAt: true }
        });

        return {
            events: sortedEvents,
            lastUpdate: lastStageUpdate?.updatedAt || null
        };
    }

    async getCriticalDelays(year?: number) {
        const { mareaYearFilter } = this.buildMareaYearFilter(year);
        const now = DateUtils.getNow(true);
        const limit = this.rules.PLAZO_ENTREGA_DATOS;

        const mareas = await this.prisma.marea.findMany({
            where: {
                activo: true,
                ...mareaYearFilter,
                estadoActual: {
                    codigo: MareaEstado.ESPERANDO_ENTREGA
                }
            },
            include: {
                buque: true,
                observadorPrincipal: true,
                etapas: {
                    orderBy: { nroEtapa: 'desc' },
                    take: 1,
                    include: {
                        observadores: {
                            where: { rol: 'PRINCIPAL' },
                            include: { observador: true }
                        }
                    }
                }
            }
        });

        const delays: any[] = [];

        mareas.forEach((m: any) => {
            const lastStage = m.etapas[0];
            const arrivalDate = lastStage?.fechaArribo ? new Date(lastStage.fechaArribo) : null;

            if (arrivalDate) {
                const diffTime = now.getTime() - arrivalDate.getTime();
                const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

                if (diffDays > limit) {
                    const primaryObs = m.observadorPrincipal || lastStage.observadores[0]?.observador;
                    delays.push({
                        id: m.id,
                        mareaId: this.formatMareaId(m),
                        vesselName: m.buque.nombreBuque,
                        obs: primaryObs ? `${primaryObs.nombre} ${primaryObs.apellido} ` : 'Sin Asignar',
                        email: primaryObs?.email || null,
                        observerId: primaryObs?.id,
                        arrivalDate: arrivalDate,
                        days: diffDays
                    });
                }
            }
        });

        return delays.sort((a, b) => b.days - a.days);
    }

    async getReportDelays(year?: number) {
        const { mareaYearFilter } = this.buildMareaYearFilter(year);
        const now = DateUtils.getNow(true);
        const limit = this.rules.PLAZO_CONFECCION_INFORME;

        // Estados con orden >= 4 (ENTREGADA_RECIBIDA) y <= 8 (PENDIENTE_DE_INFORME)
        const TARGET_STATES = [
            MareaEstado.ENTREGADA_RECIBIDA,     // Orden 4
            MareaEstado.VERIFICACION_INICIAL,   // Orden 5
            MareaEstado.EN_CORRECCION,          // Orden 6
            MareaEstado.PENDIENTE_DE_INFORME    // Orden 8
        ];

        // Obtener el ID del estado ENTREGADA_RECIBIDA para buscar el movimiento exacto
        const estadoRecepcion = await this.prisma.estadoMarea.findFirst({
            where: { codigo: MareaEstado.ENTREGADA_RECIBIDA }
        });

        const mareas = await (this.prisma as any).marea.findMany({
            where: {
                activo: true,
                ...mareaYearFilter,
                estadoActual: {
                    codigo: { in: TARGET_STATES }
                }
            },
            include: {
                buque: true,
                observadorPrincipal: true,
                etapas: {
                    orderBy: { nroEtapa: 'desc' },
                    take: 1,
                    include: {
                        observadores: {
                            include: { observador: true }
                        }
                    }
                },
                movimientos: {
                    where: estadoRecepcion ? {
                        tipoEvento: 'CAMBIO_ESTADO',
                        estadoHastaId: estadoRecepcion.id
                    } : {
                        tipoEvento: 'RECEPCION_DATOS_ORIGINALES' // Fallback
                    },
                    orderBy: { fechaHora: 'asc' }, // Primer recepción
                    take: 1
                }
            } as any
        });

        const delays: any[] = [];

        mareas.forEach((m: any) => {
            let baseDate: Date | null = null;

            // 1. Prioridad: Fecha del movimiento de cambio a ENTREGADA_RECIBIDA
            if (m.movimientos.length > 0) {
                baseDate = new Date(m.movimientos[0].fechaHora);
            }
            // 2. Fallback: Fecha de arribo de la última etapa conocida
            else if (m.etapas[0]?.fechaArribo) {
                baseDate = new Date(m.etapas[0].fechaArribo);
            }

            if (baseDate) {
                const diffTime = now.getTime() - baseDate.getTime();
                const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

                if (diffDays > limit) {
                    const lastStage = m.etapas[0];
                    const primaryObs = m.observadorPrincipal || lastStage?.observadores[0]?.observador;

                    delays.push({
                        id: m.id,
                        mareaId: this.formatMareaId(m),
                        vesselName: m.buque.nombreBuque,
                        obs: primaryObs ? `${primaryObs.nombre} ${primaryObs.apellido} ` : 'Sin Asignar',
                        baseDate: baseDate,
                        days: diffDays
                    });
                }
            }
        });

        return delays.sort((a, b) => b.days - a.days);
    }

    async getCalendarEvents(year?: number) {
        const { mareaYearFilter } = this.buildMareaYearFilter(year);
        const mareas = await (this.prisma as any).marea.findMany({
            where: {
                activo: true,
                ...mareaYearFilter
            },
            include: {
                buque: true,
                observadorPrincipal: true,
                estadoActual: true,
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: {
                        puertoZarpada: true,
                        puertoArribo: true,
                        observadores: {
                            include: { observador: true }
                        }
                    }
                },
                movimientos: {
                    where: {
                        tipoEvento: {
                            in: ['INFORME_PROTOCOLIZADO', 'INFORME_APROBADO']
                        }
                    }
                }
            } as any
        });

        const events: any[] = [];

        mareas.forEach((m: any) => {
            const mareaCode = this.formatMareaId(m);
            const buque = m.buque.nombreBuque;
            const primaryObs = m.observadorPrincipal || m.etapas[0]?.observadores[0]?.observador;
            const obs = primaryObs?.apellido || 'Sin Asignar';
            const commonProps = {
                mareaId: m.id,
                vesselName: buque,
                description: `Marea ${mareaCode} - Buque ${buque} - Observador ${obs} `
            };

            // 1. Designación (Fecha Inicio Observador)
            if (m.fechaInicioObservador) {
                events.push({
                    id: `des - ${m.id} `,
                    title: `📋 Designación ${mareaCode} - ${buque} (${obs})`,
                    start: m.fechaInicioObservador,
                    type: 'designacion',
                    ...commonProps
                });
            }

            m.etapas.forEach((e: any) => {
                // 2. Zarpada
                if (e.fechaZarpada) {
                    events.push({
                        id: `zar - ${e.id} `,
                        title: `⛵ Zarpada ${mareaCode} - ${buque} `,
                        start: e.fechaZarpada,
                        type: 'zarpada',
                        ...commonProps
                    });
                }

                // 3. Arribo
                if (e.fechaArribo) {
                    events.push({
                        id: `arr - ${e.id} `,
                        title: `🚢 Arribo ${mareaCode} - ${buque} `,
                        start: e.fechaArribo,
                        type: 'arribo',
                        ...commonProps
                    });

                    // 4.6 Alerta (Plazo Entrega Datos: Arribo + 15 dias)
                    // Solo mostrar si la marea está en estado ESPERANDO_ENTREGA
                    if (m.estadoActual?.codigo === MareaEstado.ESPERANDO_ENTREGA) {
                        const deadline = new Date(e.fechaArribo);
                        deadline.setDate(deadline.getDate() + this.rules.PLAZO_ENTREGA_DATOS);

                        events.push({
                            id: `ven - ${e.id} `,
                            title: `⚠️ Vencimiento Datos ${mareaCode} `,
                            start: deadline,
                            type: 'alerta',
                            ...commonProps,
                            description: `Vencimiento de plazo para entrega de datos.Marea ${mareaCode}.`
                        });
                    }
                }
            });

            // 4. Movimientos (Informes y Validaciones)
            m.movimientos.forEach((mov: any) => {
                if (mov.tipoEvento === 'INFORME_PROTOCOLIZADO') {
                    events.push({
                        id: `inf - ${mov.id} `,
                        title: `📄 Informe Protocolizado ${mareaCode} `,
                        start: mov.fechaHora,
                        type: 'informe',
                        ...commonProps
                    });
                } else if (mov.tipoEvento === 'INFORME_APROBADO') {
                    events.push({
                        id: `val - ${mov.id} `,
                        title: `✅ Validación ${mareaCode} `,
                        start: mov.fechaHora,
                        type: 'validacion',
                        ...commonProps
                    });
                }
            });
        });

        return events;
    }

    private calculateProgress(m: any): number {
        const estadoCodigo = m.estadoActual?.codigo;

        if (estadoCodigo === MareaEstado.DESIGNADA) {
            return 0;
        }

        let diasMarea = 0;
        if (m.fechaInicioObservador) {
            diasMarea = DateUtils.calculateInclusiveDays(m.fechaInicioObservador, m.fechaFinObservador);
        }
        
        const estimatedDuration = (m.diasEstimados && m.diasEstimados > 0) ? m.diasEstimados : 30;

        let progreso = Math.round((diasMarea / estimatedDuration) * 100);

        if (estadoCodigo !== MareaEstado.EN_EJECUCION && progreso < 100 && diasMarea > 0) {
            progreso = 100;
        }

        return progreso;
    }

    async getFatigueAlerts(year?: number) {
        const operationalYear = this.resolveYear(year);
        const periodStart = new Date(operationalYear, 0, 1, 0, 0, 0, 0);
        const periodEnd = new Date(operationalYear, 11, 31, 23, 59, 59, 999);

        const etapas = await (this.prisma as any).mareaEtapa.findMany({
            where: {
                marea: {
                    activo: true
                },
                AND: [
                    { fechaZarpada: { not: null, lte: periodEnd } },
                    {
                        OR: [
                            { fechaArribo: { gte: periodStart } },
                            { fechaArribo: null }
                        ]
                    }
                ]
            },
            include: {
                marea: {
                    include: { buque: true, estadoActual: true, observadorPrincipal: true }
                },
                observadores: {
                    include: { observador: true }
                }
            } as any
        });

        const now = new Date();
        const observerDataMap = new Map<string, {
            nombre: string;
            mareaGroups: Map<string, {
                mareaCode: string;
                nroMarea: number;
                vessel: string;
                inExecution: boolean;
                stages: Array<{ inicio: Date; fin: Date }>
            }>
        }>();

        etapas.forEach((etapa: any) => {
            const inicio = etapa.fechaZarpada ? new Date(etapa.fechaZarpada) : null;
            if (!inicio) return;

            const finRaw = etapa.fechaArribo ? new Date(etapa.fechaArribo) : null;
            // Si sigue navegando o el arribo es posterior, contamos hasta ahora y recortamos al fin de anio
            const finCandidate = finRaw || now;
            const finNoFuture = finCandidate > now ? now : finCandidate;
            const fin = finNoFuture > periodEnd ? periodEnd : finNoFuture;

            const clampedInicio = inicio < periodStart ? periodStart : inicio;
            const clampedFin = fin;
            if (clampedFin < periodStart || clampedInicio > clampedFin) return;

            const m = etapa.marea;
            const mareaCode = this.formatMareaId(m);
            const vessel = m.buque.nombreBuque;

            etapa.observadores.forEach((o: any) => {
                if (!o.observador?.activo) return;
                this.addObserverToMap(observerDataMap, o.observador, m, mareaCode, vessel, clampedInicio, clampedFin);
            });

            // Also check Marea.observadorPrincipal
            if (m.observadorPrincipal && m.observadorPrincipal.activo) {
                this.addObserverToMap(observerDataMap, m.observadorPrincipal, m, mareaCode, vessel, clampedInicio, clampedFin);
            }
        });

        const alerts: Array<{
            id: string;
            name: string;
            days: number;
            lastArrival: Date | null;
            trips: Array<{
                mareaCode: string;
                vessel: string;
                departure: Date;
                arrival: Date;
                inExecution: boolean;
                navigatedDays: number
            }>
        }> = [];

        const THRESHOLD = Math.floor(this.rules.DIAS_NAVEGADOS_ANUALES * this.rules.UMBRAL_FATIGA_ANUAL_PORCENTAJE);

        observerDataMap.forEach((data, id) => {
            const allTripsIntervals: Array<{ inicio: Date; fin: Date }> = [];
            data.mareaGroups.forEach(g => allTripsIntervals.push(...g.stages));

            const alertDays = DateUtils.calculateUniqueDays(
                allTripsIntervals.map(i => ({ start: i.inicio, end: i.fin }))
            );

            if (alertDays > THRESHOLD) {
                const trips: any[] = [];
                let lastArrival: Date | null = null;

                data.mareaGroups.forEach((group) => {
                    const sortedStages = [...group.stages].sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
                    const firstDep = sortedStages[0].inicio;
                    const lastArr = sortedStages[sortedStages.length - 1].fin;

                    if (!lastArrival || lastArr > lastArrival) {
                        lastArrival = lastArr;
                    }

                    trips.push({
                        mareaCode: group.mareaCode,
                        nroMarea: group.nroMarea,
                        vessel: group.vessel,
                        departure: firstDep,
                        arrival: lastArr,
                        inExecution: group.inExecution,
                        navigatedDays: DateUtils.calculateUniqueDays(
                            group.stages.map((s: any) => ({ start: s.inicio, end: s.fin }))
                        )
                    });
                });

                trips.sort((a, b) => a.nroMarea - b.nroMarea);

                alerts.push({
                    id,
                    name: data.nombre,
                    days: alertDays,
                    lastArrival,
                    trips
                });
            }
        });

        return alerts;
    }

    async getWorkforceStatus(year?: number, role?: string) {
        const { operationalYear, mareaYearFilter } = this.buildMareaYearFilter(year);
        const periodStart = new Date(operationalYear, 0, 1, 0, 0, 0, 0);
        const now = new Date();

        // Observadores activos sin impedimento
        const observadores = await this.prisma.observador.findMany({
            where: {
                activo: true,
                conImpedimento: false,
                ...(role ? { tipoObservador: role } : {})
            }
        });

        // Etapas del año operativo y el anterior (para cálculo de días sin navegar)
        const etapas = await (this.prisma as any).mareaEtapa.findMany({
            where: {
                marea: {
                    activo: true,
                    anioMarea: { in: [operationalYear, operationalYear - 1] }
                },
                fechaZarpada: { not: null }
            },
            orderBy: { fechaZarpada: 'asc' },
            include: {
                marea: {
                    include: { estadoActual: true, buque: { include: { tipoFlota: true } }, observadorPrincipal: true, pesqueria: true }
                },
                pesqueria: true,
                observadores: {
                    include: { observador: true }
                }
            } as any
        });

        // Obtener mareas en estado DESIGNADA (que no tienen etapas todavía)
        const mareasDesignadas = await this.prisma.marea.findMany({
            where: {
                activo: true,
                estadoActual: { codigo: 'DESIGNADA' }
            },
            include: {
                buque: true,
                pesqueria: true,
                estadoActual: true
            }
        });



        // Agrupar etapas por marea para contar el total
        const stageCountByMarea = new Map<string, number>();
        etapas.forEach((e: any) => {
            const mareaId = e.mareaId;
            stageCountByMarea.set(mareaId, (stageCountByMarea.get(mareaId) || 0) + 1);
        });

        // Obtener novedades activas y aprobadas que cubren la fecha actual
        const novedadesHoy = await this.prisma.observadorNovedad.findMany({
            where: {
                activo: true,
                estadoAprobacion: 'APROBADA',
                fechaInicio: { lte: now },
                OR: [
                    { fechaFin: { gte: now } },
                    { fechaFin: null }
                ]
            },
            include: {
                tipoNovedad: true
            }
        });

        const novedadesDisponiblesByObs = new Map<string, any>();
        const novedadesBloqueantesByObs = new Map<string, any>();
        const novedadesFlexiblesByObs = new Map<string, any>();

        novedadesHoy.forEach((n: any) => {
            if (n.tipoNovedad?.codigo === 'DISPONIBLE') {
                novedadesDisponiblesByObs.set(n.observadorId, n);
            } else if (n.tipoNovedad?.codigo === 'NO_DISPONIBLE' || n.tipoNovedad?.afectaPresentismo) {
                if (n.permiteUrgencia === true || n.tipoNovedad?.codigo === 'FC') {
                    novedadesFlexiblesByObs.set(n.observadorId, n);
                } else {
                    novedadesBloqueantesByObs.set(n.observadorId, n);
                }
            }
        });

        // Obtener avisos futuros de disponibilidad (fechaInicio > now)
        // Regla: Si el observador declaró disponibilidad a futuro, los días previos se consideran No Disponible / Impedido
        const avisosFuturosDisponibilidad = await this.prisma.observadorNovedad.findMany({
            where: {
                activo: true,
                estadoAprobacion: 'APROBADA',
                fechaInicio: { gt: now },
                tipoNovedad: {
                    codigo: 'DISPONIBLE'
                }
            },
            include: {
                tipoNovedad: true
            },
            orderBy: {
                fechaInicio: 'asc'
            }
        });

        const avisosFuturosDispByObs = new Map<string, any>();
        avisosFuturosDisponibilidad.forEach((n: any) => {
            if (!avisosFuturosDispByObs.has(n.observadorId)) {
                avisosFuturosDispByObs.set(n.observadorId, n);
            }
        });

        // Obtener escenarios de simulación activos (no borrados) para chequear planificaciones futuras
        const escenariosActivos = await this.prisma.escenarioSimulacion.findMany({
            where: {
                estado: { not: 'BORRADO' }
            },
            select: {
                id: true,
                nombre: true,
                items: true
            }
        });

        // Mapear la planificación simulada más próxima para cada observador (con fechaZarpada >= now)
        const planificacionesFuturasByObs = new Map<string, {
            escenarioId: string;
            escenarioNombre: string;
            buqueNombre: string;
            fechaZarpada: string;
            observaciones?: string | null;
        }>();

        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

        escenariosActivos.forEach((esc: any) => {
            const items = Array.isArray(esc.items) ? esc.items : [];
            items.forEach((item: any) => {
                if (item.tipoBloque === 'MAREA_SIMULADA' && item.observadorId && item.fechaZarpada) {
                    const zarpadaDate = new Date(item.fechaZarpada);
                    if (zarpadaDate >= todayStart) {
                        const existing = planificacionesFuturasByObs.get(item.observadorId);
                        if (!existing || zarpadaDate < new Date(existing.fechaZarpada)) {
                            planificacionesFuturasByObs.set(item.observadorId, {
                                escenarioId: esc.id,
                                escenarioNombre: esc.nombre,
                                buqueNombre: item.buqueNombre || 'Sin buque',
                                fechaZarpada: zarpadaDate.toISOString(),
                                observaciones: item.comentario || item.observaciones || null
                            });
                        }
                    }
                }
            });
        });

        const activeNav = new Map<string, { start: Date; vessel: string; mareaCode: string; fishery: string; enTierra: boolean; stageCount: number; fleetCode?: string; fleetName?: string; intervals: Array<{ start: Date; end?: Date | null }> }>();
        const lastArrivalByObs = new Map<string, { date: Date; mareaCode: string; vessel: string; fishery: string }>();
        const designadosActivosByObs = new Map<string, { mareaCode: string; vesselName: string; fechaZarpadaEstimada: Date | null; fishery: string }>();
        const obsConMareas = new Set<string>();

        // Poblar designados desde la consulta directa de mareas (estado DESIGNADA)
        mareasDesignadas.forEach((m: any) => {
            if (m.observadorPrincipalId) {
                designadosActivosByObs.set(m.observadorPrincipalId, {
                    mareaCode: MareaUtils.formatCodigo(m),
                    vesselName: m.buque.nombreBuque,
                    fechaZarpadaEstimada: m.fechaZarpadaEstimada,
                    fishery: m.pesqueria?.nombre || 'Sin Pesquería'
                });
            }
        });

        etapas.forEach((etapa: any) => {
            const inicio = etapa.fechaZarpada ? new Date(etapa.fechaZarpada) : null;
            if (!inicio) return;
            const finRaw = etapa.fechaArribo ? new Date(etapa.fechaArribo) : null;
            const fin = finRaw || now;
            // if (fin < periodStart) return; <-- REMOVED to allow previous year mareas for lastArrival check

            // Helper to process observer logic
            const processObs = (obs: any) => {
                if (!obs?.activo) return;

                obsConMareas.add(obs.id);

                const isNavigating = this.ESTADOS_NAVEGANDO.includes(etapa.marea.estadoActual?.codigo as MareaEstado);
                if (isNavigating) {
                    const existing = activeNav.get(obs.id);
                    if (existing && existing.mareaCode === MareaUtils.formatCodigo(etapa.marea)) {
                        existing.intervals.push({ start: inicio, end: finRaw });
                        existing.enTierra = finRaw !== null;
                    } else {
                        activeNav.set(obs.id, {
                            start: inicio,
                            vessel: etapa.marea.buque.nombreBuque,
                            mareaCode: MareaUtils.formatCodigo(etapa.marea),
                            fishery: etapa.pesqueria?.nombre || etapa.marea.pesqueria?.nombre || 'Sin Pesquería',
                            enTierra: finRaw !== null,
                            stageCount: stageCountByMarea.get(etapa.mareaId) || 1,
                            fleetCode: etapa.marea.buque.tipoFlota?.codigo,
                            fleetName: etapa.marea.buque.tipoFlota?.nombre,
                            intervals: [{ start: inicio, end: finRaw }]
                        });
                    }
                }

                if (finRaw) {
                    const prev = lastArrivalByObs.get(obs.id);
                    if (!prev || finRaw > prev.date) {
                        lastArrivalByObs.set(obs.id, {
                            date: finRaw,
                            mareaCode: MareaUtils.formatCodigo(etapa.marea),
                            vessel: etapa.marea.buque.nombreBuque,
                            fishery: etapa.pesqueria?.nombre || etapa.marea.pesqueria?.nombre || 'Sin Pesquería'
                        });
                    }
                }

                // Las designaciones ahora se manejan mediante la consulta directa a Marea al inicio
                // No obstante, si una etapa existe y es DESIGNADA, también la marcamos (por seguridad)
                if (etapa.marea.estadoActual?.codigo === 'DESIGNADA') {
                    designadosActivosByObs.set(obs.id, {
                        mareaCode: MareaUtils.formatCodigo(etapa.marea),
                        vesselName: etapa.marea.buque.nombreBuque,
                        fechaZarpadaEstimada: etapa.marea.fechaZarpadaEstimada,
                        fishery: etapa.pesqueria?.nombre || etapa.marea.pesqueria?.nombre || 'Sin Pesquería'
                    });
                }
            };

            etapa.observadores.forEach((o: any) => processObs(o.observador));
            if (etapa.marea.observadorPrincipal) processObs(etapa.marea.observadorPrincipal);
        });

        type DocFields = {
            codigoInterno?: number | null;
            dni?: string | null;
            numeroCedula?: number | null;
            vencimientoCedula?: string | null;
            vencimientoAptoMedico?: string | null;
            fechaActualizacionDocumentacion?: string | null;
            disponible?: boolean;
        };

        const listDescanso: Array<{ id: string; name: string; fotoUrl?: string; days: number; lastArrival: string; mareaCode: string; vesselName: string; fishery: string; tipoObservador: string; tipoContrato: string; sexo: string; eventual: boolean; tieneDesignacionActiva: boolean; observaciones?: string } & DocFields> = [];
        const listImpedidos: Array<{ id: string; name: string; fotoUrl?: string; motivo: string; tipoObservador: string; tipoContrato: string; sexo: string; eventual: boolean; tieneDesignacionActiva: boolean; observaciones?: string } & DocFields> = [];
        const listDisponibles: Array<{
            id: string;
            name: string;
            fotoUrl?: string;
            days: number;
            lastArrival: string;
            mareaCode: string;
            vesselName: string;
            fishery: string;
            tipoObservador: string;
            tipoContrato: string;
            sexo: string;
            eventual: boolean;
            tieneDesignacionActiva: boolean;
            disponibilidadConfirmada: boolean;
            esFlexible?: boolean;
            motivoFlexibilidad?: string | null;
            planificacionFutura: {
                escenarioId: string;
                escenarioNombre: string;
                buqueNombre: string;
                fechaZarpada: string;
                observaciones?: string | null;
            } | null;
            observaciones?: string;
        } & DocFields> = [];
        const listNavegando: Array<{ id: string; name: string; fotoUrl?: string; days: number; vessel: string; mareaCode: string; fishery: string; enTierra: boolean; startDate: string; tipoObservador: string; tipoContrato: string, stageCount: number; sexo: string; eventual: boolean; tieneDesignacionActiva: boolean; observaciones?: string; fleetCode?: string; fleetName?: string } & DocFields> = [];
        const listDesignados: Array<{ id: string; name: string; fotoUrl?: string; mareaCode: string; vesselName: string; fishery: string; fechaZarpadaEstimada: string; tipoObservador: string; tipoContrato: string; sexo: string; eventual: boolean; tieneDesignacionActiva: boolean; observaciones?: string } & DocFields> = [];
        const topDryCandidates: Array<{ id: string; name: string; fotoUrl?: string; days: number; lastArrival: string; mareaCode: string; vesselName: string; fishery: string; tipoObservador: string; tipoContrato: string; sexo: string; eventual: boolean; tieneDesignacionActiva: boolean; observaciones?: string } & DocFields> = [];

        observadores.forEach((obs) => {
            if (!obs.activo) return;

            const timezone = DateUtils.getTimezone();
            const todayStart = DateTime.fromJSDate(now, { zone: timezone }).startOf('day');

            // 1. Evaluación de Documentación Vencida (Cédula y Apto Médico)
            const dtVtoCedula = obs.vencimientoCedula
                ? DateTime.fromJSDate(obs.vencimientoCedula, { zone: timezone }).startOf('day')
                : null;
            const dtVtoMedico = obs.vencimientoAptoMedico
                ? DateTime.fromJSDate(obs.vencimientoAptoMedico, { zone: timezone }).startOf('day')
                : null;

            let docVencida = false;
            let motivoDocVencida = '';

            const cedulaVencida = dtVtoCedula !== null && dtVtoCedula < todayStart;
            const medicoVencido = dtVtoMedico !== null && dtVtoMedico < todayStart;

            if (cedulaVencida && medicoVencido) {
                docVencida = true;
                motivoDocVencida = `Documentación vencida: Cédula (${dtVtoCedula.toFormat('dd/MM/yyyy')}) y Apto médico (${dtVtoMedico.toFormat('dd/MM/yyyy')})`;
            } else if (cedulaVencida) {
                docVencida = true;
                motivoDocVencida = `Documentación vencida: Cédula (${dtVtoCedula.toFormat('dd/MM/yyyy')})`;
            } else if (medicoVencido) {
                docVencida = true;
                motivoDocVencida = `Documentación vencida: Apto médico (${dtVtoMedico.toFormat('dd/MM/yyyy')})`;
            }

            const docData: DocFields = {
                codigoInterno: obs.codigoInterno ?? null,
                dni: obs.dni ?? null,
                numeroCedula: obs.numeroCedula ?? null,
                vencimientoCedula: obs.vencimientoCedula ? obs.vencimientoCedula.toISOString() : null,
                vencimientoAptoMedico: obs.vencimientoAptoMedico ? obs.vencimientoAptoMedico.toISOString() : null,
                fechaActualizacionDocumentacion: obs.fechaActualizacionDocumentacion ? obs.fechaActualizacionDocumentacion.toISOString() : null,
                disponible: obs.disponible,
            };

            const name = `${obs.apellido}, ${obs.nombre} `;
            const lastArrivalData = lastArrivalByObs.get(obs.id);
            const lastArrival = lastArrivalData?.date;

            const daysSince = lastArrival ? DateUtils.calculateInclusiveDays(lastArrival, now) - 1 : null;

            const hasDesignation = designadosActivosByObs.has(obs.id);
            const novedadBloqueante = novedadesBloqueantesByObs.get(obs.id);

            // Avisos futuros de disponibilidad (por novedad o fechaProximaDisponibilidad en padrón)
            let avisoFuturoDisp = avisosFuturosDispByObs.get(obs.id);
            if (!avisoFuturoDisp && obs.fechaProximaDisponibilidad) {
                const dtProx = DateTime.fromJSDate(obs.fechaProximaDisponibilidad, { zone: timezone }).startOf('day');
                if (dtProx > todayStart) {
                    avisoFuturoDisp = {
                        fechaInicio: obs.fechaProximaDisponibilidad,
                        tipoNovedad: { descripcion: 'Próxima disponibilidad' }
                    };
                }
            }

            const status = this.getObserverStatus(obs, activeNav.has(obs.id), hasDesignation, lastArrival, now, novedadBloqueante, avisoFuturoDisp, docVencida);

            // Determinar disponibilidad confirmada y planificación simulada futura
            let tieneAvisoVigente = false;
            let esFlexible = false;
            let motivoFlexibilidad: string | null = null;
            let planificacion: { escenarioId: string; escenarioNombre: string; buqueNombre: string; fechaZarpada: string; observaciones?: string | null } | null = null;

            if (status === 'DISPONIBLE') {
                const novedadDisp = novedadesDisponiblesByObs.get(obs.id);
                if (novedadDisp) {
                    const iniAviso = new Date(novedadDisp.fechaInicio);
                    const mareaPosterior = etapas.some((e: any) => {
                        const obsEnEtapa = e.observadores?.some((o: any) => o.observador?.id === obs.id) || e.marea?.observadorPrincipalId === obs.id;
                        if (!obsEnEtapa) return false;
                        const zarpada = e.fechaZarpada ? new Date(e.fechaZarpada) : null;
                        return zarpada && zarpada >= iniAviso && zarpada <= now;
                    });
                    tieneAvisoVigente = !mareaPosterior;
                }

                const novedadFlex = novedadesFlexiblesByObs.get(obs.id);
                if (novedadFlex) {
                    esFlexible = true;
                    motivoFlexibilidad = novedadFlex.tipoNovedad?.descripcion || 'Licencia flexible';
                }

                planificacion = planificacionesFuturasByObs.get(obs.id) || null;
            }

            const disponibilidadConfirmada = tieneAvisoVigente || esFlexible;

            // Top Dry Check: Solo listar observadores genuinamente DISPONIBLES y de tipo OBSERVADOR (y sin marea designada ni planificación simulada)
            if (obsConMareas.has(obs.id) && status === 'DISPONIBLE' && obs.disponible !== false && !hasDesignation && lastArrival && lastArrivalData && daysSince !== null && obs.tipoObservador === 'OBSERVADOR' && tieneAvisoVigente && !planificacion) {
                topDryCandidates.push({
                    id: obs.id,
                    name,
                    fotoUrl: obs.fotoUrl,
                    days: daysSince,
                    lastArrival: lastArrival.toISOString(),
                    mareaCode: lastArrivalData.mareaCode,
                    vesselName: lastArrivalData.vessel,
                    fishery: lastArrivalData.fishery,
                    tipoObservador: obs.tipoObservador,
                    tipoContrato: obs.tipoContrato,
                    sexo: obs.sexo,
                    eventual: obs.eventual,
                    tieneDesignacionActiva: designadosActivosByObs.has(obs.id),
                    observaciones: obs.observaciones,
                    ...docData
                });
            }

            switch (status) {
                case 'NAVEGANDO':
                    const navData = activeNav.get(obs.id);
                    const daysNav = navData ? DateUtils.calculateInclusiveDays(navData.start, now) : 0;
                    listNavegando.push({
                        id: obs.id,
                        name,
                        fotoUrl: obs.fotoUrl,
                        vessel: navData?.vessel || 'Desconocido',
                        mareaCode: navData?.mareaCode || '',
                        fishery: navData?.fishery || '',
                        enTierra: navData?.enTierra || false,
                        days: daysNav,
                        startDate: navData?.start?.toISOString() || '',
                        tipoObservador: obs.tipoObservador,
                        tipoContrato: obs.tipoContrato,
                        stageCount: navData?.stageCount || 1,
                        sexo: obs.sexo,
                        eventual: obs.eventual,
                        tieneDesignacionActiva: designadosActivosByObs.has(obs.id),
                        observaciones: obs.observaciones,
                        fleetCode: navData?.fleetCode || '',
                        fleetName: navData?.fleetName || '',
                        ...docData
                    });
                    break;
                case 'IMPEDIDO':
                    let motivo = 'Sin motivo especificado';
                    if (obs.disponible === false) {
                        motivo = 'No disponible (desactivado en padrón)';
                    } else if (obs.conImpedimento) {
                        motivo = obs.motivoImpedimento || 'Sin motivo especificado';
                    } else if (docVencida) {
                        motivo = motivoDocVencida;
                    } else if (novedadBloqueante) {
                        motivo = novedadBloqueante.tipoNovedad?.descripcion + (novedadBloqueante.motivo ? ` - ${novedadBloqueante.motivo}` : '');
                    } else if (avisoFuturoDisp) {
                        const fechaDispStr = DateUtils.formatDate(avisoFuturoDisp.fechaInicio);
                        motivo = `Disponible a partir del ${fechaDispStr} (aviso registrado)`;
                    }
                    listImpedidos.push({
                        id: obs.id,
                        name,
                        fotoUrl: obs.fotoUrl,
                        motivo,
                        tipoObservador: obs.tipoObservador,
                        tipoContrato: obs.tipoContrato,
                        sexo: obs.sexo,
                        eventual: obs.eventual,
                        tieneDesignacionActiva: designadosActivosByObs.has(obs.id),
                        observaciones: obs.observaciones,
                        ...docData
                    });
                    break;
                case 'DESIGNADO':
                    const desigData = designadosActivosByObs.get(obs.id);
                    listDesignados.push({
                        id: obs.id,
                        name,
                        fotoUrl: obs.fotoUrl,
                        mareaCode: desigData?.mareaCode || '',
                        vesselName: desigData?.vesselName || '',
                        fishery: desigData?.fishery || 'Sin Pesquería',
                        fechaZarpadaEstimada: desigData?.fechaZarpadaEstimada?.toISOString() || '',
                        tipoObservador: obs.tipoObservador,
                        tipoContrato: obs.tipoContrato,
                        sexo: obs.sexo,
                        eventual: obs.eventual,
                        tieneDesignacionActiva: true,
                        observaciones: obs.observaciones,
                        ...docData
                    });
                    break;
                case 'DESCANSO':
                    listDescanso.push({
                        id: obs.id,
                        name,
                        fotoUrl: obs.fotoUrl,
                        days: daysSince || 0,
                        lastArrival: lastArrival?.toISOString() || '',
                        mareaCode: lastArrivalData?.mareaCode || '',
                        vesselName: lastArrivalData?.vessel || '',
                        fishery: lastArrivalData?.fishery || '',
                        tipoObservador: obs.tipoObservador,
                        tipoContrato: obs.tipoContrato,
                        sexo: obs.sexo,
                        eventual: obs.eventual,
                        tieneDesignacionActiva: designadosActivosByObs.has(obs.id),
                        observaciones: obs.observaciones,
                        ...docData
                    });
                    break;
                case 'DISPONIBLE':
                    listDisponibles.push({
                        id: obs.id,
                        name,
                        fotoUrl: obs.fotoUrl,
                        days: daysSince || 0, // 0 if never arrived (new observer?)
                        lastArrival: lastArrival?.toISOString() || '',
                        mareaCode: lastArrivalData?.mareaCode || '',
                        vesselName: lastArrivalData?.vessel || '',
                        fishery: lastArrivalData?.fishery || '',
                        tipoObservador: obs.tipoObservador,
                        tipoContrato: obs.tipoContrato,
                        sexo: obs.sexo,
                        eventual: obs.eventual,
                        tieneDesignacionActiva: designadosActivosByObs.has(obs.id),
                        disponibilidadConfirmada,
                        esFlexible,
                        motivoFlexibilidad,
                        planificacionFutura: planificacion,
                        observaciones: obs.observaciones,
                        ...docData
                    });
                    break;
            }
        });

        topDryCandidates.sort((a, b) => b.days - a.days);
        const topDry = topDryCandidates.slice(0, 5);

        // Sorting Lists
        // 1-3: Ordenar por días descendente
        listNavegando.sort((a, b) => b.days - a.days);
        listDescanso.sort((a, b) => b.days - a.days);
        listDisponibles.sort((a, b) => b.days - a.days);
        listDesignados.sort((a, b) => a.name.localeCompare(b.name));

        // 4: Ordenar por apellido y nombre
        listImpedidos.sort((a, b) => a.name.localeCompare(b.name));

        // Ejecutar chequeo de alertas optimizado (throttled)
        await this.runThrottledAlertCheck(operationalYear);

        return {

            totalActivos: observadores.length,
            navegando: listNavegando.length,
            descanso: listDescanso.length,
            disponibles: listDisponibles.length,
            designados: listDesignados.length,
            impedidos: listImpedidos.length,
            licencia: 0,
            topDry,
            // Detailed Lists
            listNavegando,
            listDescanso,
            listDisponibles,
            listDesignados,
            listImpedidos
        };
    }

    /**
     * Determines the operational status of an observer based on business rules.
     * Priority: NAVIGATING > DESIGNATED > RESTING > IMPEDED > AVAILABLE
     */
    private getObserverStatus(
        obs: any,
        isNavigating: boolean,
        hasDesignation: boolean,
        lastArrival: Date | undefined,
        now: Date,
        novedadBloqueante?: any,
        avisoFuturoDisp?: any,
        docVencida: boolean = false
    ): 'NAVEGANDO' | 'IMPEDIDO' | 'DESIGNADO' | 'DESCANSO' | 'DISPONIBLE' | 'OTRO' {

        if (isNavigating) return 'NAVEGANDO';

        if (hasDesignation) return 'DESIGNADO';

        if (lastArrival) {
            const daysSince = DateUtils.calculateInclusiveDays(lastArrival, now) - 1;
            if (daysSince < this.rules.DIAS_DESCANSO_POST_MAREA) {
                return 'DESCANSO';
            }
        }

        if (obs.conImpedimento || docVencida || novedadBloqueante || avisoFuturoDisp) return 'IMPEDIDO';

        return 'DISPONIBLE';
    }

    async getMareaContext(id: string) {
        const [marea, transiciones, activeAlerts] = (await Promise.all([
            (this.prisma as any).marea.findUnique({
                where: { id },
                include: {
                    buque: {
                        include: { puertoBase: true }
                    },
                    observadorPrincipal: true,
                    estadoActual: true,
                    etapas: {
                        orderBy: { nroEtapa: 'asc' },
                        include: {
                            puertoZarpada: true,
                            puertoArribo: true,
                            pesqueria: true,
                            observadores: {
                                include: { observador: true }
                            }
                        }
                    } as any,
                    movimientos: {
                        orderBy: { fechaHora: 'desc' },
                        take: 5,
                        include: {
                            usuario: true
                        }
                    },
                    archivos: {
                        where: { tipoArchivo: 'INFORME_APROBACION' },
                        orderBy: { fechaSubida: 'desc' },
                        take: 1
                    }
                } as any
            }),
            this.prisma.transicionEstado.findMany({
                where: { activo: true },
                include: { estadoDestino: true }
            }),
            this.prisma.alerta.findMany({
                where: {
                    referenciaId: id,
                    estado: 'PENDIENTE'
                }
            })
        ])) as [any, any[], any[]];

        if (!marea) return null;

        const etapaInicial = marea.etapas[0] || null;
        const etapaFinal = marea.etapas[marea.etapas.length - 1] || null;
        const mainObs = marea.observadorPrincipal || null;

        const allowedTransitions = transiciones.filter(t =>
            t.estadoOrigenId === marea.estadoActualId && t.mostrarEnPanel !== false
        );
        const actions: Record<string, any> = {};

        // Acción especial para editar etapas en curso (no cambia estado) - AHORA PRIMERA
        if (marea.estadoActual.codigo === MareaEstado.EN_EJECUCION) {
            actions['EDITAR_ETAPAS'] = {
                enabled: true,
                label: 'Editar Etapas',
                claseBoton: 'btn-ghost'
            };
        }

        allowedTransitions.forEach(t => {
            actions[t.accion] = {
                enabled: true,
                label: t.etiqueta,
                toState: t.estadoDestinoId,
                toStateName: (t as any).estadoDestino?.nombre || 'Nuevo Estado',
                toStateCodigo: (t as any).estadoDestino?.codigo || null,
                requiresNotes: (t as any).requiereObs || false,
                claseBoton: t.claseBoton
            };
        });


        const fechaZarpada = etapaInicial?.fechaZarpada || marea.fechaZarpadaEstimada;

        // Cálculo de días consistentes
        const now = new Date();
        const codigoEstado = marea.estadoActual.codigo;
        let diasMarea = 0;
        let diasNavegados = 0;

        if (codigoEstado !== MareaEstado.DESIGNADA && codigoEstado !== MareaEstado.CANCELADA) {
            // 1. Días de Marea: Tiempo del observador (Inclusivo)
            if (marea.fechaInicioObservador) {
                diasMarea = DateUtils.calculateInclusiveDays(marea.fechaInicioObservador, marea.fechaFinObservador);
            }

            // 2. Días Navegados: Suma de etapas únicas usando la utilidad centralizada
            diasNavegados = MareaUtils.calculateNavigatedDays(marea);
        }

        // Cálculo de progreso consistente (reutilizando la lógica centralizada)
        const progreso = this.calculateProgress(marea);

        return {
            marea: {
                id: marea.id,
                id_marea: this.formatMareaId(marea),
                buque_nombre: marea.buque.nombreBuque,
                puertoBaseId: marea.buque.puertoBaseId,
                puertoBaseNombre: marea.buque.puertoBase?.nombre || 'N/D',
                puertoBaseCodigo: marea.buque.puertoBase?.codigoExterno,
                estado: marea.estadoActual.nombre,
                estado_codigo: marea.estadoActual.codigo,
                observador: mainObs ? `${mainObs.nombre} ${mainObs.apellido}` : 'No asignado',
                observadorPrincipalId: marea.observadorPrincipalId,
                observador_principal_id: marea.observadorPrincipalId,
                observadorPrincipal: marea.observadorPrincipal,
                pesqueria: etapaFinal?.pesqueria?.nombre || 'General',
                fecha_zarpada: fechaZarpada,
                fecha_zarpada_estimada: marea.fechaZarpadaEstimada,
                fecha_inicio_observador: marea.fechaInicioObservador,
                fecha_fin_observador: marea.fechaFinObservador,
                dias_marea: diasMarea,
                dias_navegados: diasNavegados,
                progreso: progreso,
                id_pesqueria: marea.pesqueriaId,
                tipo_marea: marea.tipoMarea,
                tipoMarea: marea.tipoMarea,
                desestimada: marea.desestimada || false,
                observaciones: marea.observaciones || '',
                informeAprobado: marea.archivos?.[0] ? {
                    id: marea.archivos[0].id,
                    nombre: (marea.archivos[0].metadata as any)?.originalName || 'Informe de Marea (.docx)',
                    fechaSubida: marea.archivos[0].fechaSubida,
                    formato: marea.archivos[0].formato,
                    rutaArchivo: marea.archivos[0].rutaArchivo
                } : null,
                alertas: activeAlerts,
                metadata: marea.metadata,
                etapas: marea.etapas.map((e: any) => ({
                    id: e.id,
                    nroEtapa: e.nroEtapa,
                    pesqueriaId: e.pesqueriaId,
                    puertoZarpadaId: e.puertoZarpadaId,
                    puertoZarpadaNombre: e.puertoZarpada?.nombre,
                    puertoZarpadaCodigo: e.puertoZarpada?.codigoExterno,
                    puertoArriboId: e.puertoArriboId,
                    puertoArriboNombre: e.puertoArribo?.nombre,
                    puertoArriboCodigo: e.puertoArribo?.codigoExterno,
                    fechaZarpada: e.fechaZarpada,
                    fechaArribo: e.fechaArribo,
                    tipoEtapa: e.tipoEtapa,
                    observaciones: e.observaciones,
                    durationDays: MareaUtils.calculateStageDays(e),
                    metadata: e.metadata,
                    observadores: e.observadores
                }))
            },
            actions,
            lastEvents: marea.movimientos.map((mov: any) => ({
                id: mov.id,
                titulo: mov.detalle || mov.tipoEvento,
                fecha: mov.fechaHora,
                usuario: mov.usuario?.fullName || 'Sistema',
                comentarios: mov.comentarios
            })),
            etapas: marea.etapas // Include stages for editing
        };
    }

    async getMareasByObservador(observadorId: string) {
        return (this.prisma as any).marea.findMany({
            where: {
                activo: true,
                OR: [
                    { observadorPrincipalId: observadorId },
                    {
                        etapas: {
                            some: {
                                observadores: {
                                    some: {
                                        observadorId: observadorId
                                    }
                                }
                            }
                        }
                    },
                    {
                        metadata: {
                            path: ['observadoresSecundariosPlanificados'],
                            array_contains: [{ observadorId: observadorId }]
                        }
                    }
                ]
            },
            include: {
                pesqueria: true,
                buque: {
                    include: { tipoFlota: true }
                },
                estadoActual: true,
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: {
                        pesqueria: true,
                        puertoZarpada: true,
                        puertoArribo: true,
                        observadores: {
                            include: { observador: true }
                        }
                    }
                }
            },
            orderBy: {
                fechaCreacion: 'desc'
            }
        });
    }

    async search(query: string) {
        if (!query || query.length < 2) return [];

        const isNumeric = !isNaN(Number(query));
        const queryParts = query.split(' ').filter(p => p.length > 0);

        const orConditions: any[] = [
            { buque: { nombreBuque: { contains: query, mode: 'insensitive' } } },
            {
                observadorPrincipal: {
                    AND: queryParts.map(part => ({
                        OR: [
                            { nombre: { contains: part, mode: 'insensitive' } },
                            { apellido: { contains: part, mode: 'insensitive' } }
                        ]
                    }))
                }
            },
            {
                etapas: {
                    some: {
                        observadores: {
                            some: {
                                observador: {
                                    AND: queryParts.map(part => ({
                                        OR: [
                                            { nombre: { contains: part, mode: 'insensitive' } },
                                            { apellido: { contains: part, mode: 'insensitive' } }
                                        ]
                                    }))
                                }
                            }
                        }
                    }
                }
            }
        ];

        if (isNumeric) {
            orConditions.push({ nroMarea: parseInt(query) });
        }

        const mareas = await (this.prisma as any).marea.findMany({
            where: {
                OR: orConditions,
                activo: true
            },
            include: {
                buque: true,
                estadoActual: true,
                observadorPrincipal: true,
                etapas: {
                    include: {
                        observadores: {
                            include: { observador: true }
                        }
                    }
                }
            } as any,
            take: 10
        });

        return mareas.map((m: any) => {
            const principalObs = m.observadorPrincipal;
            const obsText = principalObs ? ` • ${principalObs.nombre} ${principalObs.apellido} ` : '';

            return {
                id: m.id,
                title: `${m.buque.nombreBuque} (${m.tipoMarea} -${m.nroMarea} -${String(m.anioMarea).slice(-2)})`,
                subtitle: `${m.estadoActual.nombre}${obsText} `,
                type: 'marea'
            };
        });
    }

    async syncStages(tx: any, mareaId: string, incomingStages: any[]) {
        if (!incomingStages || !Array.isArray(incomingStages)) return;

        // Fetch marea to validate stage types against marea type
        const marea = await tx.marea.findUnique({ where: { id: mareaId }, select: { tipoMarea: true } });
        if (marea) {
            this.validateStagesTypes(marea.tipoMarea, incomingStages);
        }

        // Validar cronología e integridad antes de sincronizar
        this.validateStagesChronology(incomingStages);
        this.validateStagesIntegrity(incomingStages);

        const incomingIds = incomingStages.filter((s: any) => s.id).map((s: any) => s.id);

        // 1. Delete removed stages (that belong to this marea)
        await tx.mareaEtapa.deleteMany({
            where: {
                mareaId: mareaId,
                id: { notIn: incomingIds }
            }
        });

        // 2. Upsert stages
        for (let i = 0; i < incomingStages.length; i++) {
            const stg = incomingStages[i];
            const stageData = {
                nroEtapa: i + 1,
                puertoZarpadaId: this.sanitizeUuid(stg.puertoZarpadaId),
                fechaZarpada: stg.fechaZarpada ? new Date(stg.fechaZarpada) : null,
                puertoArriboId: this.sanitizeUuid(stg.puertoArriboId),
                fechaArribo: stg.fechaArribo ? new Date(stg.fechaArribo) : null,
                pesqueriaId: this.sanitizeUuid(stg.pesqueriaId),
                tipoEtapa: stg.tipoEtapa || TipoEtapa.EC,
                fuentesZarpada: stg.fuentesZarpada || null,
                fuentesArribo: stg.fuentesArribo || null,
                observaciones: stg.observaciones || '',
                metadata: stg.metadata ?? undefined
            };

            let etapaIdFinal = stg.id;

            if (stg.id) {
                // Para actualizaciones, solo incluimos fuentes si vienen en el payload
                // de lo contrario Prisma ignorará el campo si es undefined
                const updateData: any = {
                    ...stageData,
                    fuentesZarpada: stg.fuentesZarpada ?? undefined,
                    fuentesArribo: stg.fuentesArribo ?? undefined
                };

                await tx.mareaEtapa.update({
                    where: { id: stg.id },
                    data: updateData
                });
            } else {
                const newStage = await tx.mareaEtapa.create({
                    data: {
                        mareaId: mareaId,
                        ...stageData
                    }
                });
                etapaIdFinal = newStage.id;
            }

            // Sincronización de observadores de la etapa
            if (Array.isArray(stg.observadores) && stg.observadores.length > 0) {
                const incomingObsIds = stg.observadores.map((o: any) => o.observadorId).filter(Boolean);
                
                await tx.mareaEtapaObservador.deleteMany({
                    where: {
                        etapaId: etapaIdFinal,
                        observadorId: { notIn: incomingObsIds }
                    }
                });

                for (const obs of stg.observadores) {
                    if (!obs.observadorId) continue;
                    const yaExiste = await tx.mareaEtapaObservador.findFirst({
                        where: { etapaId: etapaIdFinal, observadorId: obs.observadorId }
                    });
                    if (!yaExiste) {
                        await tx.mareaEtapaObservador.create({
                            data: {
                                etapaId: etapaIdFinal,
                                observadorId: obs.observadorId,
                                rol: obs.rol || 'SECUNDARIO',
                                esDesignado: obs.esDesignado ?? true
                            }
                        });
                    }
                }

                // Limpiar del borrador los observadores que han sido persistidos en esta etapa
                await this.limpiarBorradorPlanificadosEtapa(tx, mareaId, stageData.nroEtapa, incomingObsIds);
            } else if (!stg.id) {
                // Para etapas nuevas sin observadores explícitos (ej: creadas automáticamente por PNA/Tracking)
                await this.materializarObservadoresPlanificados(tx, mareaId, stageData.nroEtapa, null);
            }
        }
    }

    private validateStagesChronology(stages: any[]) {
        for (let i = 0; i < stages.length; i++) {
            const current = stages[i];

            // 1. Internal Chronology: Arrival >= Departure
            if (current.fechaZarpada && current.fechaArribo) {
                const zarpada = new Date(current.fechaZarpada);
                const arribo = new Date(current.fechaArribo);
                if (arribo < zarpada) {
                    throw new Error(`Error en Etapa #${i + 1}: La fecha de arribo no puede ser anterior a la de zarpada.`);
                }
            }

            // 2. Inter-stage Chronology: Departure[i] >= Arrival[i-1]
            if (i > 0) {
                const previous = stages[i - 1];
                if (current.fechaZarpada && previous.fechaArribo) {
                    const currentZarpada = new Date(current.fechaZarpada);
                    const prevArribo = new Date(previous.fechaArribo);
                    if (currentZarpada < prevArribo) {
                        throw new Error(`Error en Etapa #${i + 1}: La fecha de zarpada no puede ser anterior al arribo de la etapa anterior(#${i}).`);
                    }
                }
            }
        }
    }

    private validateStagesIntegrity(stages: any[]) {
        for (let i = 0; i < stages.length; i++) {
            const current = stages[i];

            // 1. Zarpada: Fecha es obligatoria al crear, Puerto es opcional (Etapa administrativa)
            if (!current.fechaZarpada) {
                throw new BadRequestException(`Error en Etapa #${i + 1}: La fecha de zarpada es obligatoria.`);
            }

            // 2. Arribo: Puerto es opcional, pero si la etapa está cerrada se espera fecha de arribo
            // El front se encargará de pedir confirmación si faltan puertos.
        }
    }

    private validateStagesTypes(tipoMarea: string, stages: any[]) {
        for (let i = 0; i < stages.length; i++) {
            const current = stages[i];
            const tipoEtapa = current.tipoEtapa || TipoEtapa.EC;
            
            if (tipoMarea === TipoMarea.CI && tipoEtapa !== TipoEtapa.EI) {
                throw new BadRequestException(`Error en Etapa #${i + 1}: Las mareas institucionales solo pueden tener etapas de tipo EI.`);
            }
            if (tipoMarea === TipoMarea.MC && tipoEtapa === TipoEtapa.EI) {
                throw new BadRequestException(`Error en Etapa #${i + 1}: Las mareas comerciales no pueden tener etapas de tipo EI.`);
            }
        }
    }

    private sanitizeUuid(val: any): string | null {
        if (typeof val !== 'string') return null;
        const trimmed = val.trim();
        return trimmed === '' ? null : trimmed;
    }

    /**
     * Evalúa si una marea debe darse por finalizada al registrarse un arribo.
     * Evalúa designaciones pendientes o intenciones manuales de cierre.
     */
    private async evaluarCierreAlArribar(mareaId: string, etapaId: string): Promise<'FORZADO_POR_DESIGNACION' | 'RECOMENDADO_POR_INTENCION' | 'NINGUNO'> {
        const [marea, etapa] = await Promise.all([
            this.prisma.marea.findUnique({
                where: { id: mareaId },
                include: {
                    buque: true,
                    estadoActual: true
                }
            }),
            this.prisma.mareaEtapa.findUnique({
                where: { id: etapaId }
            })
        ]);

        if (!marea || !etapa) return 'NINGUNO';

        // 1. Condición por designación activa (FORZADO)
        const tieneDesignacion = await this.prisma.marea.findFirst({
            where: {
                buqueId: marea.buqueId,
                activo: true,
                estadoActual: { codigo: MareaEstado.DESIGNADA }
            }
        });

        if (tieneDesignacion) {
            return 'FORZADO_POR_DESIGNACION';
        }

        // 2. Condición por metadata de la etapa (RECOMENDADO)
        const etapaAny: any = etapa;
        const metadata = etapaAny.metadata as import('./interfaces/marea-etapa-metadata.interface').MareaEtapaMetadata;
        if (metadata?.opcionesCierre?.finalizarMareaAlArribo === true) {
            return 'RECOMENDADO_POR_INTENCION';
        }

        return 'NINGUNO';
    }

    /**
     * Permite activar o desactivar la intención manual de cierre de marea para la etapa actual
     */
    async setIntencionCierreMarea(mareaId: string, etapaId: string, activar: boolean, user: User) {
        return await this.prisma.$transaction(async (tx) => {
            const marea = await tx.marea.findUnique({
                where: { id: mareaId },
                include: {
                    estadoActual: true,
                    etapas: { orderBy: { nroEtapa: 'desc' }, take: 1 }
                }
            });

            if (!marea) throw new NotFoundException('Marea no encontrada');

            // 1. Validar que la marea esté en ejecución
            if (!this.ESTADOS_NAVEGANDO.includes(marea.estadoActual.codigo as any)) {
                throw new BadRequestException(`No se puede modificar la intención de cierre.La marea no está en ejecución(Estado actual: ${marea.estadoActual.nombre}).`);
            }

            // 2. Validar que la etapa sea la última etapa de la marea
            const ultimaEtapa = marea.etapas[0];
            if (!ultimaEtapa || ultimaEtapa.id !== etapaId) {
                throw new BadRequestException('La intención de cierre solo puede modificarse sobre la etapa en curso (última etapa).');
            }

            // 3. Validar que la etapa esté activa (sin arribo)
            if (ultimaEtapa.fechaArribo) {
                throw new BadRequestException('No se puede modificar la intención de cierre porque la etapa ya cuenta con fecha de arribo.');
            }

            // 4. Conflicto con designaciones: advertir/bloquear si ya hay designación y se intenta activar
            if (activar) {
                const tieneDesignacion = await tx.marea.findFirst({
                    where: {
                        buqueId: marea.buqueId,
                        activo: true,
                        estadoActual: { codigo: MareaEstado.DESIGNADA }
                    }
                });

                if (tieneDesignacion) {
                    throw new BadRequestException('No es necesario activar esta opción. Ya existe una designación en curso para este buque que forzará el cierre de la marea al arribo.');
                }
            }

            const ultimaEtapaAny: any = ultimaEtapa;
            const currentMetadata = (ultimaEtapaAny.metadata as import('./interfaces/marea-etapa-metadata.interface').MareaEtapaMetadata) || {};

            let nuevaMetadata: import('./interfaces/marea-etapa-metadata.interface').MareaEtapaMetadata;

            if (activar) {
                nuevaMetadata = {
                    ...currentMetadata,
                    opcionesCierre: {
                        finalizarMareaAlArribo: true,
                        marcadoPorUsuarioId: user.id,
                        fechaMarca: new Date()
                    }
                };
            } else {
                nuevaMetadata = { ...currentMetadata };
                delete nuevaMetadata.opcionesCierre;
            }

            await tx.mareaEtapa.update({
                where: { id: etapaId },
                data: { metadata: nuevaMetadata } as any
            });

            await tx.mareaMovimiento.create({
                data: {
                    mareaId: mareaId,
                    fechaHora: new Date(),
                    usuarioId: user.id,
                    tipoEvento: 'EDICION_ESTRUCTURA',
                    detalle: activar
                        ? 'Se activó bandera de cierre de marea para el próximo arribo.'
                        : 'Se desactivó bandera de cierre de marea anticipado.'
                }
            });

            return { success: true, metadata: nuevaMetadata };
        });
    }

    async executeAction(id: string, actionKey: string, user: User, payload: any = {}, files?: Array<Express.Multer.File>) {
        const marea = await this.prisma.marea.findUnique({
            where: { id },
            include: { estadoActual: true, etapas: { orderBy: { nroEtapa: 'asc' } } }
        });

        if (!marea) throw new NotFoundException('Marea no encontrada');

        // Acción especial que NO cambia el estado
        if (actionKey === 'EDITAR_ETAPAS') {
            return await this.prisma.$transaction(async (tx) => {
                const fechaInicioObs = payload.fechaInicioObservador ? new Date(payload.fechaInicioObservador) : marea.fechaInicioObservador;

                await tx.marea.update({
                    where: { id },
                    data: {
                        fechaInicioObservador: fechaInicioObs,
                        fechaUltimaActualizacion: new Date()
                    }
                });

                await this.syncStages(tx, id, payload.etapas);

                await tx.mareaMovimiento.create({
                    data: {
                        mareaId: id,
                        fechaHora: new Date(),
                        usuarioId: user.id,
                        tipoEvento: payload.tipoEvento || 'EDICION_ESTRUCTURA',
                        detalle: payload.motivoDetalle || `Edición manual de etapas y fechas de observador.`
                    }
                });

                return this.getMareaContext(id);
            });
        }

        // APROBAR_INFORME requiere adjuntar un archivo .docx obligatoriamente
        if (actionKey === 'APROBAR_INFORME') {
            const file = files && files[0];
            if (!file) {
                throw new BadRequestException('Es obligatorio adjuntar el informe (.docx) para aprobar.');
            }
            const fileExt = path.extname(file.originalname).toLowerCase();
            if (fileExt !== '.docx') {
                throw new BadRequestException('El archivo adjunto debe ser un documento Word (.docx).');
            }
        }

        // Buscar si existe la transición permitida
        const transicion = await this.prisma.transicionEstado.findFirst({
            where: {
                estadoOrigenId: marea.estadoActualId,
                accion: actionKey,
                activo: true
            },
            include: { estadoDestino: true }
        });

        if (!transicion) {
            throw new Error(`Acción ${actionKey} no permitida para el estado ${marea.estadoActual.nombre} `);
        }

        // Validar observaciones requeridas por la matriz de transición
        if (transicion.requiereObs && (!payload.comentarios || !payload.comentarios.trim())) {
            throw new BadRequestException('Esta acción requiere ingresar notas u observaciones obligatorias.');
        }

        // Validar motivo obligatorio al desestimar una marea
        if (payload.desestimada === true && (!payload.comentarios || !payload.comentarios.trim())) {
            throw new BadRequestException('Es obligatorio ingresar un motivo u observación al desestimar una marea.');
        }

        // Ejecutar cambio de estado
        return await this.prisma.$transaction(async (tx) => {
            // Validate chronology first
            if (payload.etapas) {
                this.validateStagesChronology(payload.etapas);
            }

            let additionalMareaData: any = {};

            if (actionKey === 'REGISTRAR_INICIO') {
                const fechaIn = payload.fechaInicioObservador || payload.fechaInicio;
                if (!fechaIn) throw new Error('La fecha de inicio del observador es requerida.');

                additionalMareaData.fechaInicioObservador = DateUtils.parseToAppZone(fechaIn);

                // Check and create Stage 1 if it doesn't exist
                const existingStages = await tx.mareaEtapa.count({ where: { mareaId: id } });
                if (existingStages === 0) {
                    const buque = await tx.buque.findUnique({
                        where: { id: marea.buqueId },
                        select: { puertoBaseId: true }
                    });

                    await tx.mareaEtapa.create({
                        data: {
                            mareaId: id,
                            nroEtapa: 1,
                            pesqueriaId: payload.pesqueriaId || (marea as any).pesqueriaId,
                            puertoZarpadaId: payload.puertoId || buque?.puertoBaseId,
                            tipoEtapa: marea.tipoMarea === TipoMarea.CI ? TipoEtapa.EI : (marea.iniciaEnProspeccion ? TipoEtapa.EP : TipoEtapa.EC),
                            fechaZarpada: new Date(fechaIn),
                            // No observer assignment here (implicit in Marea)
                        }
                    });
                }

                if (payload.etapas) {
                    await this.syncStages(tx, id, payload.etapas);
                }

                // Materializar observadores planificados para la Etapa 1 desde el borrador en metadata
                await this.materializarObservadoresPlanificados(tx, id, 1, user);
            }

            if (actionKey === 'REGISTRAR_FINALIZACION') {
                const fechaIn = payload.fechaInicioObservador;
                const fechaFin = payload.fechaFinObservador;

                if (fechaIn) {
                    additionalMareaData.fechaInicioObservador = DateUtils.parseToAppZone(fechaIn);
                }
                additionalMareaData.fechaFinObservador = fechaFin ? DateUtils.parseToAppZone(fechaFin) : null;

                if (payload.etapas) {
                    await this.syncStages(tx, id, payload.etapas);
                }
            }

            if (actionKey === 'DESHACER_INICIO') {
                additionalMareaData.fechaInicioObservador = null;
                const stage1 = await tx.mareaEtapa.findFirst({
                    where: { mareaId: id, nroEtapa: 1 },
                    include: {
                        etapasObservadas: {
                            take: 1,
                            include: { lance_etapa: { take: 1 } }
                        }
                    }
                });

                const hasLotes = await tx.loteImportacion.count({ where: { mareaId: id } });
                if (hasLotes > 0) {
                    throw new BadRequestException('No se puede deshacer el inicio porque la marea ya tiene lotes de datos importados.');
                }

                if (stage1) {
                    const hasLances = stage1.etapasObservadas?.some(eo => eo.lance_etapa && eo.lance_etapa.length > 0);
                    if (hasLances) {
                        throw new BadRequestException('No se puede deshacer el inicio porque la marea ya tiene datos técnicos registrados (lances).');
                    }
                    await tx.mareaEtapaObservador.deleteMany({ where: { etapaId: stage1.id } });
                    await tx.mareaEtapa.delete({ where: { id: stage1.id } });
                }
            }

            if (actionKey === 'RECIBIR_DATOS') {
                const fechaRecepcion = payload.fechaRecepcion;
                const fechaInicioObs = payload.fechaInicioObservador ? DateUtils.parseToAppZone(payload.fechaInicioObservador) : (marea.fechaInicioObservador ? new Date(marea.fechaInicioObservador) : null);
                const fechaFinObs = payload.fechaFinObservador ? DateUtils.parseToAppZone(payload.fechaFinObservador) : (marea.fechaFinObservador ? new Date(marea.fechaFinObservador) : null);

                if (!fechaInicioObs || !fechaFinObs) {
                    throw new Error('Las fechas de inicio y fin del observador son requeridas para la recepción.');
                }

                const stages = marea.etapas;
                if (stages.length > 0) {
                    const firstStageZarpada = stages[0].fechaZarpada ? new Date(stages[0].fechaZarpada) : null;
                    const lastStageArribo = stages[stages.length - 1].fechaArribo ? new Date(stages[stages.length - 1].fechaArribo) : null;

                    if (firstStageZarpada && fechaInicioObs > firstStageZarpada) {
                        throw new Error('La fecha de inicio del observador no puede ser posterior a la zarpada de la primera etapa.');
                    }
                    if (lastStageArribo && fechaFinObs < lastStageArribo) {
                        throw new Error('La fecha de fin del observador no puede ser anterior al arribo de la última etapa.');
                    }
                }

                if (!fechaRecepcion) throw new Error('La fecha de recepción es requerida.');

                const dateRecepcion = new Date(fechaRecepcion);
                if (dateRecepcion < fechaFinObs) {
                    throw new Error('La fecha de recepción no puede ser anterior a la finalización del observador.');
                }

                // Guardar las fechas confirmadas/corregidas en la marea
                additionalMareaData.fechaInicioObservador = fechaInicioObs;
                additionalMareaData.fechaFinObservador = fechaFinObs;
            }

            if (actionKey === 'FINALIZAR_PROTOCOLIZACION') {
                if (!payload.nroProtocolizacion || !payload.anioProtocolizacion || !payload.fechaProtocolizacion) {
                    throw new BadRequestException('Los campos de protocolización (número, año y fecha) son obligatorios para finalizar el proceso.');
                }
                additionalMareaData.nroProtocolizacion = payload.nroProtocolizacion ? Number(payload.nroProtocolizacion) : null;
                additionalMareaData.anioProtocolizacion = payload.anioProtocolizacion;
                additionalMareaData.fechaProtocolizacion = new Date(payload.fechaProtocolizacion);
            }

            // Si el payload contiene la marca de desestimada, actualizarla
            if (typeof payload.desestimada === 'boolean') {
                additionalMareaData.desestimada = payload.desestimada;
            }

            // Evaluación de fin de Marea por arribo automático a puerto en etapa "Final"
            let destinoEstadoId = transicion.estadoDestinoId;

            // Si la acción proviene de un avance o arribo de etapa mediante un flujo general (ej: CERRAR_ETAPA)
            // Evaluamos si esta etapa desencadena el fin de marea
            // Asumimos que si estamos en un estado de navegación y hay una etapa con arribo, evaluamos:
            if (this.ESTADOS_NAVEGANDO.includes(marea.estadoActual.codigo as any) && payload.etapas) {
                const ultimaEtapaRecibida = payload.etapas[payload.etapas.length - 1];
                if (ultimaEtapaRecibida?.fechaArribo && ultimaEtapaRecibida.id) {
                    const motivoCierre = await this.evaluarCierreAlArribar(id, ultimaEtapaRecibida.id);

                    if (motivoCierre === 'FORZADO_POR_DESIGNACION') {
                        const estadoFinalizacion = await tx.estadoMarea.findFirst({
                            where: { codigo: MareaEstado.ESPERANDO_ENTREGA }
                        });
                        if (estadoFinalizacion) {
                            destinoEstadoId = estadoFinalizacion.id;
                            actionKey = 'FINALIZAR_POR_ARRIBO'; // Sobrescribimos lógicamente la acción para el historial
                        }
                    } else if (motivoCierre === 'RECOMENDADO_POR_INTENCION' && actionKey !== 'FINALIZAR_POR_ARRIBO') {
                        // TODO: Si en el futuro se desea restaurar el comportamiento de solo alerta, 
                        // modificar aquí para usar alertsService.create y no cambiar el estado.
                        // Actualmente, RECOMENDADO_POR_INTENCION opera igual que FORZADO_POR_DESIGNACION.
                        const estadoFinalizacion = await tx.estadoMarea.findFirst({
                            where: { codigo: MareaEstado.ESPERANDO_ENTREGA }
                        });
                        if (estadoFinalizacion) {
                            destinoEstadoId = estadoFinalizacion.id;
                            actionKey = 'FINALIZAR_POR_ARRIBO'; // Sobrescribimos lógicamente la acción para el historial
                        }
                    }
                }
            }

            // LIMPIEZA AUTOMÁTICA DE FECHA FIN (Solución elegante sin hardcodear acciones)
            // Si por cualquier transición (como "Anular finalización") la marea regresa a 
            // un estado de navegación (EN_EJECUCION), forzamos la fecha de fin a null.
            const destinoFinalCodigo = destinoEstadoId === transicion.estadoDestinoId
                ? transicion.estadoDestino?.codigo
                : (await tx.estadoMarea.findUnique({ where: { id: destinoEstadoId }, select: { codigo: true } }))?.codigo;

            if (destinoFinalCodigo && this.ESTADOS_NAVEGANDO.includes(destinoFinalCodigo as any)) {
                additionalMareaData.fechaFinObservador = null;
            }

            // Si la marea es cancelada o desestimada, limpiar el borrador de observadores secundarios
            if (destinoFinalCodigo === MareaEstado.CANCELADA || destinoFinalCodigo === MareaEstado.DESESTIMADA) {
                const currentMeta = ((marea as any)?.metadata as MareaMetadata) || {};
                additionalMareaData.metadata = {
                    ...currentMeta,
                    observadoresSecundariosPlanificados: []
                };
            }


            const mareaUpdated = await tx.marea.update({
                where: { id },
                data: {
                    estadoActualId: destinoEstadoId,
                    fechaUltimaActualizacion: new Date(),
                    ...additionalMareaData
                },
                include: { estadoActual: true }
            });

            // Determinar fecha del movimiento
            let fechaMovimiento = new Date();
            if (actionKey === 'RECIBIR_DATOS' && payload.fechaRecepcion) {
                fechaMovimiento = new Date(payload.fechaRecepcion);
            }

            await tx.mareaMovimiento.create({
                data: {
                    mareaId: id,
                    fechaHora: fechaMovimiento,
                    usuarioId: user.id,
                    tipoEvento: payload.tipoEvento || 'CAMBIO_ESTADO',
                    estadoDesdeId: marea.estadoActualId,
                    estadoHastaId: destinoEstadoId,
                    cantidadMuestrasOtolitos: actionKey === 'RECIBIR_DATOS' ? (payload.cantidadOtolitos || null) : null,
                    detalle: payload.motivoDetalle || (actionKey === 'REGISTRAR_INICIO'
                        ? `Inicio Marea. Obs: ${DateUtils.formatDate(additionalMareaData.fechaInicioObservador)}`
                        : actionKey === 'REGISTRAR_FINALIZACION'
                            ? `Fin Marea. Obs: ${additionalMareaData.fechaFinObservador ? DateUtils.formatDate(additionalMareaData.fechaFinObservador) : 'Sin fecha definida'}`
                            : actionKey === 'FINALIZAR_POR_ARRIBO'
                                ? `Marea finalizada automáticamente por arribo a puerto (designación activa).`
                                : actionKey === 'RECIBIR_DATOS'
                                    ? `Recepción de datos.`
                                    : `Acción: ${transicion.etiqueta}`),
                    comentarios: payload.comentarios,
                    archivos: (actionKey === 'RECIBIR_DATOS' && payload.archivosSnapshot) ? {
                        create: payload.archivosSnapshot.map((a: any) => ({
                            tipoArchivo: 'DIGITAL_ORIGINAL',
                            rutaArchivo: `received/${id}/${a.name}`,
                            descripcion: `Archivo recibido: ${a.name} (${(a.size / 1024).toFixed(2)} KB)`,
                            formato: a.name.split('.').pop()?.toUpperCase(),
                        }))
                    } : undefined
                }
            });

            // Guardar el informe adjunto para APROBAR_INFORME
            if (actionKey === 'APROBAR_INFORME' && files && files[0]) {
                const file = files[0];
                const uploadsBase = this.configService.get<string>('UPLOADS_PATH') || './uploads';
                const informesDir = this.configService.get<string>('MAREA_INFORMES_DIR') || path.join(uploadsBase, 'informes_marea');
                if (!fs.existsSync(informesDir)) {
                    fs.mkdirSync(informesDir, { recursive: true });
                }
                const fileExt = path.extname(file.originalname);
                const fileName = `${marea.anioMarea}_${marea.nroMarea}_${marea.tipoMarea}_APROBACION_${Date.now()}${fileExt}`;
                const filePath = path.join(informesDir, fileName);
                fs.writeFileSync(filePath, file.buffer);

                const movimiento = await tx.mareaMovimiento.findFirst({
                    where: { mareaId: id },
                    orderBy: { fechaHora: 'desc' }
                });

                const archivoAprobacion = await tx.mareaArchivo.create({
                    data: {
                        mareaId: id,
                        movimientoOrigenId: movimiento?.id,
                        tipoArchivo: 'INFORME_APROBACION',
                        formato: fileExt.replace('.', '').toUpperCase(),
                        rutaArchivo: filePath.replace(/\\/g, '/'),
                        usuarioSubioId: user.id,
                        descripcion: 'Informe aprobado para protocolización',
                        metadata: { 
                            originalName: file.originalname,
                            mimetype: file.mimetype,
                            tempFilePath: filePath,
                            estadoDrive: 'PENDING'
                        }
                    }
                });

                await (tx as any).jobQueue.create({
                    data: {
                        type: JobType.DRIVE_SYNC,
                        payload: {
                            action: 'UPLOAD',
                            mareaArchivoId: archivoAprobacion.id,
                            categoria: 'INFORME_APROBACION'
                        },
                        priority: 10,
                        status: 'PENDING',
                        nextRunAt: new Date(),
                    }
                });
            }

            return mareaUpdated;
        });
    }

    async getNextMareaNumber(anio: number, tipo: TipoMarea): Promise<number> {
        const result = await this.prisma.marea.aggregate({
            where: {
                anioMarea: anio,
                tipoMarea: tipo,
                activo: true
            },
            _max: {
                nroMarea: true
            }
        });

        const max = result._max.nroMarea || 0;
        return max + 1;
    }

    async checkVesselAvailability(buqueId: string) {
        const marea = await this.prisma.marea.findFirst({
            where: {
                buqueId,
                activo: true,
                estadoActual: { codigo: MareaEstado.DESIGNADA }
            },
            select: {
                nroMarea: true, anioMarea: true, tipoMarea: true
            }
        });
        return {
            available: !marea,
            marea: marea ? MareaUtils.formatCodigo(marea as any) : null
        };
    }

    async checkObserverAvailability(observadorId: string) {
        const marea = await this.prisma.marea.findFirst({
            where: {
                observadorPrincipalId: observadorId,
                activo: true,
                estadoActual: { codigo: MareaEstado.DESIGNADA }
            },
            select: {
                nroMarea: true, anioMarea: true, tipoMarea: true, estadoActual: true
            }
        });
        return {
            available: !marea,
            marea: marea ? MareaUtils.formatCodigo(marea as any) : null,
            estado: marea?.estadoActual?.nombre
        };
    }

    async create(createMareaDto: CreateMareaDto, user: User) {
        const { buqueId, anioMarea, nroMarea, pesqueriaId, observadorId, arteId, fechaZarpadaEstimada, fechaInicioObservador, inicioValidado = false, finValidado = false, tipoMarea = TipoMarea.MC, diasEstimados } = createMareaDto;

        const existing = await this.prisma.marea.findMany({
            where: {
                anioMarea, nroMarea, tipoMarea
            },
            take: 1
        });

        if (existing.length > 0) {
            throw new BadRequestException(`La marea ${tipoMarea}-${nroMarea}-${anioMarea} ya está registrada en el sistema.`);
        }

        const estadoInicial = await this.prisma.estadoMarea.findFirst({
            where: { esInicial: true }
        });

        if (!estadoInicial) {
            throw new BadRequestException('No se encontró un estado inicial configurado para las mareas.');
        }

        // Validate year coherence
        if (fechaZarpadaEstimada) {
            const year = new Date(fechaZarpadaEstimada).getUTCFullYear();
            if (year !== anioMarea && year !== anioMarea + 1) {
                throw new BadRequestException(`El año de zarpada estimada (${year}) debe coincidir con el año de la marea (${anioMarea}) o el siguiente.`);
            }
        }
        if (fechaInicioObservador) {
            const year = new Date(fechaInicioObservador).getUTCFullYear();
            if (year !== anioMarea && year !== anioMarea + 1) {
                throw new BadRequestException(`El año de inicio del observador (${year}) debe coincidir con el año de la marea (${anioMarea}) o el siguiente.`);
            }
        }

        // Validate vessel availability (not already designated)
        const vesselOccupied = await this.prisma.marea.findFirst({
            where: {
                buqueId,
                activo: true,
                estadoActual: { codigo: MareaEstado.DESIGNADA }
            }
        });
        if (vesselOccupied) {
            throw new BadRequestException(`El buque ya tiene una marea designada (${MareaUtils.formatCodigo(vesselOccupied as any)}).`);
        }

        // Validate observer availability (not already designated or executing)
        if (observadorId) {
            const observerOccupied = await this.prisma.marea.findFirst({
                where: {
                    observadorPrincipalId: observadorId,
                    activo: true,
                    estadoActual: { codigo: MareaEstado.DESIGNADA }
                },
                include: { estadoActual: true }
            });
            if (observerOccupied) {
                throw new BadRequestException(`El observador ya tiene una marea designada para el futuro (${MareaUtils.formatCodigo(observerOccupied as any)}).`);
            }

            const obs = await this.prisma.observador.findUnique({
                where: { id: observadorId },
                select: { conImpedimento: true, motivoImpedimento: true }
            });
            if (obs?.conImpedimento) {
                throw new BadRequestException(`El observador seleccionado posee un impedimento activo: ${obs.motivoImpedimento || 'Sin motivo especificado'}.`);
            }
        }

        // Preparar borrador de observadores secundarios en metadata si viene en el DTO
        const metadataInicial: MareaMetadata = {};
        if (createMareaDto.observadoresSecundariosPlanificados?.length) {
            await this.validateObservadoresSecundariosPlanificados(
                createMareaDto.observadoresSecundariosPlanificados,
                observadorId
            );
            metadataInicial.observadoresSecundariosPlanificados = createMareaDto.observadoresSecundariosPlanificados;
        }

        return this.prisma.$transaction(async (tx) => {
            const marea = await (tx as any).marea.create({
                data: {
                    anioMarea,
                    nroMarea,
                    buqueId,
                    pesqueriaId,
                    estadoActualId: estadoInicial.id,
                    tipoMarea,
                    artePrincipalId: arteId,
                    observadorPrincipalId: observadorId,

                    fechaZarpadaEstimada: fechaZarpadaEstimada ? new Date(fechaZarpadaEstimada) : null,
                    fechaInicioObservador: fechaInicioObservador ? new Date(fechaInicioObservador) : null,
                    inicioValidado,
                    finValidado,
                    diasEstimados,
                    observaciones: createMareaDto.observaciones || '',
                    metadata: Object.keys(metadataInicial).length > 0 ? metadataInicial : undefined,
                }
            });

            await tx.mareaMovimiento.create({
                data: {
                    mareaId: marea.id,
                    fechaHora: new Date(),
                    usuarioId: user.id,
                    tipoEvento: 'CREACION',
                    estadoHastaId: estadoInicial.id,
                    detalle: `Marea creada por ${user.fullName}`
                }
            });


            // NO creamos etapa ficticia. El observador está asignado a la marea.
            // La etapa 1 se creará al Registrar Inicio (Zarpar).

            return marea;
        });
    }

    async sendClaim(dto: ClaimMareaDto, user: User) {
        const { to, body, mareaId, id } = dto;
        const html = body.replace(/\n/g, '<br>');

        await this.mailService.sendMail(
            to,
            `Reclamo de Documentación - Marea ${mareaId}`,
            html
        );

        await this.prisma.mareaMovimiento.create({
            data: {
                mareaId: id,
                fechaHora: new Date(),
                usuarioId: user.id,
                tipoEvento: 'RECLAMO_ENVIADO',
                detalle: `Reclamo de documentación enviado a ${to}`
            }
        });

        return { success: true };
    }

    private async runThrottledAlertCheck(year: number) {
        const key = 'LAST_ALERT_CHECK';
        const intervalMinutes = parseInt(this.configService.get('ALERT_CHECK_INTERVAL_MINUTES') || '15');

        const lastCheck = await this.prisma.systemStatus.findUnique({
            where: { key }
        });

        const now = DateUtils.getNow(true);
        let shouldCheck = false;


        if (!lastCheck || !lastCheck.lastUpdate) {
            shouldCheck = true;
        } else {
            const diffMs = now.getTime() - lastCheck.lastUpdate.getTime();
            const diffMin = diffMs / (1000 * 60);
            if (diffMin >= intervalMinutes) {
                shouldCheck = true;
            }
        }

        if (shouldCheck) {
            this.logger.log(`Ejecutando chequeo de alertas (intervalo: ${intervalMinutes} min)...`);
            await this.checkAlertRules(year);
            await this.expireFollowUps();

            // Upsert system status
            await this.prisma.systemStatus.upsert({
                where: { key },
                update: { lastUpdate: now },
                create: { key, lastUpdate: now }
            });
        } else {
            // this.logger.debug('Chequeo de alertas omitido por throttling');
        }
    }

    private async checkAlertRules(year: number) {

        const [fatigue, criticalDelays, reportDelays] = await Promise.all([
            this.getFatigueAlerts(year),
            this.getCriticalDelays(year),
            this.getReportDelays(year)
        ]);

        for (const f of fatigue) {
            await this.alertsService.create({
                codigoUnico: `FATIGA-${f.id}-${year}`,
                referenciaId: f.id,
                referenciaTipo: 'OBSERVADOR',
                metadata: { observerName: f.name, days: f.days },
                tipo: 'FATIGA',
                titulo: 'Fatiga Crítica Detectada',
                descripcion: `El observador ${f.name} ha navegado ${f.days} días en el año.`,
                estado: AlertaEstado.PENDIENTE,
                prioridad: AlertaPrioridad.ALTA
            });
        }

        for (const d of criticalDelays) {
            await this.alertsService.create({
                codigoUnico: `RETRASO_DATOS-${d.id}`,
                referenciaId: d.id,
                referenciaTipo: 'MAREA',
                metadata: { mareaCode: d.mareaId, vessel: d.vesselName, busDays: d.days, observerName: d.obs },
                tipo: 'RETRASO_DATOS',
                titulo: 'Retraso en Entrega de Datos',
                descripcion: `Marea ${d.mareaId} (${d.vesselName}) - ${d.days} días de demora.`,
                estado: AlertaEstado.PENDIENTE,
                prioridad: AlertaPrioridad.URGENTE
            });
        }

        for (const d of reportDelays) {
            await this.alertsService.create({
                codigoUnico: `RETRASO_INFORME-${d.id}`,
                referenciaId: d.id,
                referenciaTipo: 'MAREA',
                metadata: { mareaCode: d.mareaId, vessel: d.vesselName, busDays: d.days, observerName: d.obs },
                tipo: 'RETRASO_INFORME',
                titulo: 'Informe Demorado',
                descripcion: `Marea ${d.mareaId} (${d.vesselName}) - ${d.days} días desde recepción.`,
                estado: AlertaEstado.PENDIENTE,
                prioridad: AlertaPrioridad.MEDIA
            });
        }
    }

    private async expireFollowUps() {
        const now = new Date();
        const vencidas = await this.prisma.alerta.findMany({
            where: {
                estado: 'SEGUIMIENTO',
                fechaVencimiento: {
                    not: null,
                    lte: now
                }
            },
            select: { id: true, fechaVencimiento: true }
        });

        for (const alerta of vencidas) {
            await this.prisma.alerta.update({
                where: { id: alerta.id },
                data: { estado: AlertaEstado.VENCIDA }
            });
            await this.alertsService.logEvent(
                alerta.id,
                'CAMBIO_ESTADO',
                `Estado: SEGUIMIENTO -> VENCIDA. Notas: Re-check vencido el ${alerta.fechaVencimiento?.toLocaleDateString('es-AR') || 'N/D'}.`
            );
        }
    }

    async uploadPasajes(mareaId: string, files: Array<Express.Multer.File>, user: User) {
        const marea = await this.prisma.marea.findUnique({ where: { id: mareaId } });
        if (!marea) throw new NotFoundException('Marea no encontrada');

        const resultados = [];
        const folderId = this.configService.get<string>('GOOGLE_DRIVE_MAREAS_FOLDER_ID');
        const tempDir = path.join(os.tmpdir(), 'novedades-ai-attachments');
        await fs.promises.mkdir(tempDir, { recursive: true }).catch(() => {});

        for (const file of files) {
            try {
                const result = await this.driveStorageService.uploadFile(
                    file.originalname,
                    file.mimetype,
                    file.buffer,
                    folderId
                );

                const tempFilePath = path.join(tempDir, `ui_${mareaId}_${Date.now()}_${file.originalname}`);
                await fs.promises.writeFile(tempFilePath, file.buffer);

                const mareaArchivo = await this.prisma.mareaArchivo.create({
                    data: {
                        mareaId: mareaId,
                        tipoArchivo: 'PASAJE',
                        formato: file.originalname.split('.').pop()?.toUpperCase() || 'UNKNOWN',
                        rutaArchivo: result.webViewLink,
                        usuarioSubioId: user.id,
                        descripcion: `Pasaje subido manualmente por UI`,
                        metadata: {
                            driveFileId: result.fileId,
                            originalName: file.originalname,
                            mimetype: file.mimetype,
                            tempFilePath: tempFilePath,
                            procesadoAi: false
                        }
                    }
                });

                resultados.push(mareaArchivo);
            } catch (err) {
                this.logger.error(`Error subiendo pasaje ${file.originalname}: ${err.message}`);
                throw new BadRequestException(`Fallo al subir archivo ${file.originalname}`);
            }
        }

        return resultados;
    }

    async deleteArchivo(mareaId: string, archivoId: string, user: User) {
        const archivo = await this.prisma.mareaArchivo.findUnique({
            where: { id: archivoId }
        });

        if (!archivo) throw new NotFoundException('Archivo no encontrado');
        if (archivo.mareaId !== mareaId) throw new BadRequestException('El archivo no pertenece a la marea indicada');

        const metadata: any = archivo.metadata || {};
        if (metadata.driveFileId) {
            await this.driveStorageService.deleteFile(metadata.driveFileId);
        }

        await this.prisma.mareaArchivo.delete({
            where: { id: archivoId }
        });

        return { success: true };
    }

    async reemplazarInforme(id: string, file: Express.Multer.File, motivo: string, user: User) {
        if (!file) {
            throw new BadRequestException('Es obligatorio adjuntar el nuevo informe (.docx) para reemplazar.');
        }

        const fileExt = path.extname(file.originalname).toLowerCase();
        if (fileExt !== '.docx') {
            throw new BadRequestException('El archivo adjunto debe ser un documento Word (.docx).');
        }

        if (!motivo || !motivo.trim()) {
            throw new BadRequestException('Es obligatorio ingresar el motivo del reemplazo del informe.');
        }

        const marea = await this.prisma.marea.findUnique({
            where: { id },
            include: {
                estadoActual: true,
                archivos: {
                    where: { tipoArchivo: 'INFORME_APROBACION' },
                    orderBy: { fechaSubida: 'desc' }
                }
            }
        });

        if (!marea) {
            throw new NotFoundException('Marea no encontrada');
        }

        if (marea.estadoActual.codigo !== MareaEstado.PARA_PROTOCOLIZAR) {
            throw new BadRequestException('Solo se puede reemplazar el informe mientras la marea esté en estado Para Protocolizar (previo al inicio de protocolización).');
        }

        if (!marea.archivos || marea.archivos.length === 0) {
            throw new BadRequestException('La marea no cuenta con un informe aprobado previo para reemplazar.');
        }

        const archivoAnterior = marea.archivos[0];
        const metaAnterior = (archivoAnterior.metadata as any) || {};

        // 1. Limpieza de archivo anterior en Google Drive o cola de subida
        if (metaAnterior.driveFileId) {
            try {
                await this.driveStorageService.deleteFile(metaAnterior.driveFileId);
            } catch (err: any) {
                this.logger.warn(`No se pudo eliminar archivo previo de Drive (${metaAnterior.driveFileId}): ${err?.message}`);
            }
        }

        // Si había un job DRIVE_SYNC pendiente para el archivo anterior, cancelarlo/eliminarlo
        try {
            const pendingJobs = await (this.prisma as any).jobQueue.findMany({
                where: {
                    type: JobType.DRIVE_SYNC,
                    status: 'PENDING'
                }
            });
            const jobsToDelete = pendingJobs.filter((j: any) => j.payload?.mareaArchivoId === archivoAnterior.id);
            if (jobsToDelete.length > 0) {
                await (this.prisma as any).jobQueue.deleteMany({
                    where: {
                        id: { in: jobsToDelete.map((j: any) => j.id) }
                    }
                });
            }
        } catch (err: any) {
            this.logger.warn(`Error al verificar jobs pendientes para archivo previo: ${err?.message}`);
        }

        // Si existía tempFilePath local anterior, borrarlo si aún existe
        if (metaAnterior.tempFilePath && fs.existsSync(metaAnterior.tempFilePath)) {
            try {
                fs.unlinkSync(metaAnterior.tempFilePath);
            } catch (err: any) {
                this.logger.warn(`No se pudo eliminar el archivo temporal anterior ${metaAnterior.tempFilePath}: ${err?.message}`);
            }
        }

        // 2. Guardar físicamente el nuevo archivo
        const uploadsBase = this.configService.get<string>('UPLOADS_PATH') || './uploads';
        const informesDir = this.configService.get<string>('MAREA_INFORMES_DIR') || path.join(uploadsBase, 'informes_marea');
        if (!fs.existsSync(informesDir)) {
            fs.mkdirSync(informesDir, { recursive: true });
        }
        const newFileName = `${marea.anioMarea}_${marea.nroMarea}_${marea.tipoMarea}_APROBACION_CORREGIDO_${Date.now()}${fileExt}`;
        const newFilePath = path.join(informesDir, newFileName);
        fs.writeFileSync(newFilePath, file.buffer);

        // 3. Transacción en base de datos
        return await this.prisma.$transaction(async (tx) => {
            // Eliminar el registro anterior de mareaArchivo para evitar archivos huérfanos
            await tx.mareaArchivo.delete({
                where: { id: archivoAnterior.id }
            });

            // Registrar movimiento en la bitácora
            const nuevoMovimiento = await tx.mareaMovimiento.create({
                data: {
                    mareaId: id,
                    fechaHora: new Date(),
                    usuarioId: user.id,
                    tipoEvento: 'REEMPLAZO_INFORME',
                    estadoDesdeId: marea.estadoActualId,
                    estadoHastaId: marea.estadoActualId,
                    detalle: 'Reemplazo de informe técnico aprobado',
                    comentarios: motivo.trim()
                }
            });

            // Crear nuevo registro de mareaArchivo
            const nuevoArchivo = await tx.mareaArchivo.create({
                data: {
                    mareaId: id,
                    movimientoOrigenId: nuevoMovimiento.id,
                    tipoArchivo: 'INFORME_APROBACION',
                    formato: fileExt.replace('.', '').toUpperCase(),
                    version: 'CORREGIDO',
                    rutaArchivo: newFilePath.replace(/\\/g, '/'),
                    usuarioSubioId: user.id,
                    descripcion: `Informe corregido: ${motivo.trim()}`,
                    metadata: {
                        originalName: file.originalname,
                        mimetype: file.mimetype,
                        tempFilePath: newFilePath,
                        estadoDrive: 'PENDING'
                    }
                }
            });

            // Actualizar fecha última actualización de la marea
            await tx.marea.update({
                where: { id },
                data: { fechaUltimaActualizacion: new Date() }
            });

            // Encolar nuevo trabajo de subida a Drive
            await (tx as any).jobQueue.create({
                data: {
                    type: JobType.DRIVE_SYNC,
                    payload: {
                        action: 'UPLOAD',
                        mareaArchivoId: nuevoArchivo.id,
                        categoria: 'INFORME_APROBACION'
                    },
                    priority: 10,
                    status: 'PENDING',
                    nextRunAt: new Date()
                }
            });

            return nuevoArchivo;
        });
    }

    async getInbox(year?: number, user?: User) {
        const { operationalYear, mareaYearFilter } = this.buildMareaYearFilter(year);

        // Ejecutar motor de reglas con chequeo optimizado (throttled)
        await this.runThrottledAlertCheck(operationalYear);

        // 1. Obtener Alertas Persistentes

        // Filtrar las que NO están resueltas ni descartadas (solo activas)
        const whereAlerts: any = {
            estado: { in: ['PENDIENTE', 'SEGUIMIENTO', 'VENCIDA'] }
        };

        // Si hay usuario y NO es admin/coordinador, aplicar filtro de visibilidad
        // (Visible para todos si no tiene responsable, o visible si soy yo el responsable)
        if (user) {
            const isAdmin = user.roles.includes('admin');
            const isCoordinador = user.roles.includes('coordinador');

            if (!isAdmin && !isCoordinador) {
                whereAlerts.OR = [
                    { asignadoId: null },
                    { asignadoId: user.id }
                ];
            }
        }

        const persistentAlertsRaw = await this.prisma.alerta.findMany({
            where: whereAlerts,
            orderBy: {
                prioridad: 'asc', // ALTA < MEDIA ?? No, string sort might be tricky. 'ALTA' < 'BAJA'? 'A' < 'B'. So 'ALTA' comes first.
                // Better order by fechaDetectada desc? Or priority.
                // ALTA comes before MEDIA alphabetically? Yes. A < M.
            },
            include: {
                asignadoA: {
                    select: {
                        fullName: true,
                        avatarUrl: true
                    }
                },
                eventos: {
                    select: { detalle: true },
                    orderBy: { fechaHora: 'desc' },
                    take: 1
                }
            }
        });
        const persistentAlerts = persistentAlertsRaw.map((alerta: any) => ({
            ...alerta,
            notaGestion: this.extractNotaGestion(alerta.eventos?.[0]?.detalle || '')
        }));

        // 2. Obtener Mareas para las Pestañas
        const allMareas = await (this.prisma as any).marea.findMany({
            where: {
                activo: true,
                ...mareaYearFilter,
            },
            include: {
                buque: true,
                observadorPrincipal: true,
                estadoActual: true,
                etapas: {
                    orderBy: { nroEtapa: 'desc' },
                    take: 1,
                    include: {
                        observadores: {
                            include: { observador: true }
                        }
                    }
                },
                movimientos: {
                    where: { tipoEvento: 'CAMBIO_ESTADO' },
                    orderBy: { fechaHora: 'desc' },
                    take: 1
                }
            } as any,
            orderBy: {
                fechaUltimaActualizacion: 'desc'
            }
        });

        const estadosPendientes = new Set([
            MareaEstado.PENDIENTE_DE_INFORME,
            MareaEstado.ESPERANDO_REVISION,
            MareaEstado.PARA_PROTOCOLIZAR,
            MareaEstado.ESPERANDO_PROTOCOLIZACION
        ]);
        const now = new Date();

        const tasks: any[] = allMareas.map((m: any) => {
            const etapaActual = m.etapas[0];
            const primaryObs = m.observadorPrincipal || etapaActual?.observadores[0]?.observador;
            const mareaIdFormatted = this.formatMareaId(m);
            const observadorNombre = primaryObs ? `${primaryObs.nombre} ${primaryObs.apellido}` : null;

            let tab: string | null = null;
            let prioridad = 'media';

            // Lógica de clasificación por pestañas y prioridad
            const cod = m.estadoActual.codigo;

            const hasReportDelay = persistentAlerts.some((a: any) =>
                a.tipo === 'RETRASO_INFORME' &&
                (a.referenciaId === m.id || a.descripcion?.includes(mareaIdFormatted))
            );

            const lastStateChange = m.movimientos[0]?.fechaHora || m.fechaUltimaActualizacion;
            const daysInState = Math.floor((now.getTime() - new Date(lastStateChange).getTime()) / (1000 * 60 * 60 * 24));

            const isReviewOverdue = cod === MareaEstado.ESPERANDO_REVISION && daysInState > this.rules.PLAZO_CONFECCION_INFORME;
            const isProtocolOverdue = (cod === MareaEstado.PARA_PROTOCOLIZAR || cod === MareaEstado.ESPERANDO_PROTOCOLIZACION) && daysInState > this.rules.PLAZO_PROTOCOLIZACION;
            const isUrgente = hasReportDelay || isReviewOverdue || isProtocolOverdue;

            const esFinal = Boolean(m.estadoActual?.esFinal);

            if (esFinal) {
                tab = 'historial';
                prioridad = 'baja';
            } else if (isUrgente) {
                tab = 'urgentes';
                prioridad = 'alta';
            } else if (estadosPendientes.has(cod as MareaEstado)) {
                tab = 'pendientes';
                prioridad = 'media';
            }

            if (!tab) return null;

            return {
                id: m.id,
                buque: m.buque.nombreBuque,
                idMarea: mareaIdFormatted,
                observador: observadorNombre,
                hito: m.estadoActual.nombre,
                estadoDescripcion: m.estadoActual.descripcion,
                descripcion: m.observaciones || `Gestión de marea en estado ${m.estadoActual.nombre}`,
                fecha: m.fechaUltimaActualizacion.toLocaleString('es-AR'),
                prioridad,
                tab,
                actions: [] // Las acciones se resuelven en el frontend según el estado
            };
        }).filter(Boolean);

        return {
            alerts: persistentAlerts,
            tasks
        };
    }

    private extractNotaGestion(detalle: string): string | null {
        if (!detalle) return null;
        const marker = 'Notas:';
        if (detalle.includes(marker)) {
            const parts = detalle.split(marker);
            return parts[parts.length - 1].trim() || null;
        }
        return detalle.trim() || null;
    }

    private addObserverToMap(map: Map<any, any>, obs: any, m: any, mareaCode: string, vessel: string, inicio: Date, fin: Date) {
        if (!map.has(obs.id)) {
            map.set(obs.id, {
                nombre: `${obs.nombre} ${obs.apellido}`,
                mareaGroups: new Map()
            });
        }

        const obsData = map.get(obs.id)!;
        if (!obsData.mareaGroups.has(m.id)) {
            obsData.mareaGroups.set(m.id, {
                mareaCode,
                nroMarea: m.nroMarea,
                vessel,
                inExecution: this.ESTADOS_NAVEGANDO.includes(m.estadoActual?.codigo || ''),
                stages: []
            });
        }

        const group = obsData.mareaGroups.get(m.id)!;
        group.stages.push({ inicio, fin });
    }

    async exportToExcel(year: number, searchQuery?: string, ids?: string[]) {
        const where: any = { activo: true };
        if (year) {
            where.anioMarea = year;
        }

        if (ids && ids.length > 0) {
            where.id = { in: ids };
        } else if (searchQuery) {
            const query = searchQuery.toLowerCase().trim();
            where.OR = [
                { buque: { nombreBuque: { contains: query, mode: 'insensitive' } } },
                { observadorPrincipal: { nombre: { contains: query, mode: 'insensitive' } } },
                { observadorPrincipal: { apellido: { contains: query, mode: 'insensitive' } } },
                { nroProtocolizacion: !isNaN(Number(query)) ? Number(query) : undefined },
            ].filter(cond => (cond as any).nroProtocolizacion !== undefined || Object.keys(cond).length > 0);

            if (query.includes('desestimad')) {
                where.OR.push({ desestimada: true });
            }

            if (query.includes('/')) {
                const [nro] = query.split('/');
                if (!isNaN(Number(nro))) {
                    where.OR.push({ nroMarea: Number(nro) });
                }
            }
        }

        const mareas = await this.prisma.marea.findMany({
            where,
            include: {
                buque: {
                    include: { tipoFlota: true }
                },
                observadorPrincipal: true,
                pesqueria: true,
                estadoActual: true,
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: {
                        pesqueria: true,
                        puertoZarpada: true,
                        puertoArribo: true
                    }
                }
            },
            orderBy: { nroMarea: 'asc' }
        });

        const workbook = new ExcelJS.Workbook();

        let maxEtapas = 0;
        mareas.forEach(m => {
            if (m.etapas.length > maxEtapas) maxEtapas = m.etapas.length;
        });

        const setupSheet = (name: string, data: any[]) => {
            const sheet = workbook.addWorksheet(name);
            const columns = [
                { header: 'DISPOSICION', key: 'disposicion', width: 12 },
                { header: 'OBSERVADOR', key: 'observador', width: 25 },
                { header: 'BUQUE', key: 'buque', width: 25 },
                { header: 'EMPRESA', key: 'empresa', width: 25 },
                { header: 'ZARPADA', key: 'zarpada', width: 15 },
                { header: 'Dias estimados', key: 'dias_estimados', width: 15 },
                { header: 'FLOTA', key: 'flota', width: 20 },
                { header: 'ESPECIE', key: 'especie', width: 20 },
                { header: 'CONTRATO', key: 'contrato', width: 20 },
                { header: 'ESTADO ACTUAL', key: 'estado', width: 20 },
                { header: 'DÍAS TOTALES', key: 'dias_totales', width: 15 },
                { header: 'DÍAS NAVEGADOS', key: 'dias_navegados', width: 15 },
                { header: 'ZONA AUSTRAL', key: 'zona_austral', width: 15 },
                { header: 'etapas', key: 'nro_etapas', width: 10 },
                { header: 'Novedades', key: 'novedades', width: 30 },
            ];

            for (let i = 1; i <= maxEtapas; i++) {
                columns.push(
                    { header: `ETAPA ${i} Zarpada`, key: `etapa_${i}_zarpada`, width: 15 },
                    { header: `ETAPA ${i} Arribo`, key: `etapa_${i}_arribo`, width: 15 },
                    { header: `ETAPA ${i} Días`, key: `etapa_${i}_dias`, width: 10 }
                );
            }

            sheet.columns = columns;
            sheet.autoFilter = {
                from: { row: 1, column: 1 },
                to: { row: 1, column: columns.length }
            };
            sheet.getRow(1).font = { bold: true };
            sheet.getRow(1).fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FFE0E0E0' }
            };

            let lastGroupValue: string | null = null;
            data.forEach(m => {
                const zarpada = m.fechaInicioObservador || m.fechaZarpadaEstimada;
                const especie = m.pesqueria?.nombre || m.etapas[0]?.pesqueria?.nombre || '-';

                // Si estamos en la hoja "Por Especie" y el valor cambió, agregamos fila vacía
                if (name === 'Por Especie' && lastGroupValue !== null && lastGroupValue !== especie) {
                    sheet.addRow({});
                }
                lastGroupValue = especie;

                const diasTotales = DateUtils.calculateInclusiveDays(
                    m.fechaInicioObservador,
                    m.fechaFinObservador || (m.estadoActual.codigo === 'EN_EJECUCION' ? new Date() : null)
                );

                const intervals = m.etapas.map(e => ({
                    start: e.fechaZarpada,
                    end: e.fechaArribo || (m.estadoActual.codigo === 'EN_EJECUCION' ? new Date() : null)
                }));
                const diasNavegados = DateUtils.calculateUniqueDays(intervals);

                const rowData: any = {
                    disposicion: m.nroMarea,
                    observador: m.observadorPrincipal ? `${m.observadorPrincipal.apellido}, ${m.observadorPrincipal.nombre}` : 'Sin asignar',
                    buque: m.buque?.nombreBuque || '-',
                    empresa: m.buque?.empresaNombre || '-',
                    zarpada: DateUtils.formatDate(zarpada),
                    dias_estimados: m.buque?.diasMareaEstimada || '-',
                    flota: m.buque?.tipoFlota?.nombre || '-',
                    especie: especie,
                    contrato: m.observadorPrincipal?.tipoContrato || '-',
                    estado: m.estadoActual?.nombre || '-',
                    dias_totales: diasTotales || '-',
                    dias_navegados: diasNavegados || '-',
                    zona_austral: m.diasZonaAustral && m.diasZonaAustral !== 0 ? m.diasZonaAustral : '',
                    nro_etapas: m.etapas.length,
                    novedades: m.observaciones || '',
                };

                m.etapas.forEach((e, idx) => {
                    const i = idx + 1;
                    rowData[`etapa_${i}_zarpada`] = DateUtils.formatDate(e.fechaZarpada);
                    rowData[`etapa_${i}_arribo`] = DateUtils.formatDate(e.fechaArribo);
                    rowData[`etapa_${i}_dias`] = DateUtils.calculateInclusiveDays(e.fechaZarpada, e.fechaArribo);
                });

                sheet.addRow(rowData);
            });
        };

        setupSheet('Por Disposición', mareas);

        const sortedBySpecie = [...mareas].sort((a, b) => {
            const especieA = a.pesqueria?.nombre || a.etapas[0]?.pesqueria?.nombre || '';
            const especieB = b.pesqueria?.nombre || b.etapas[0]?.pesqueria?.nombre || '';
            if (especieA !== especieB) return especieA.localeCompare(especieB);
            return a.nroMarea - b.nroMarea;
        });
        setupSheet('Por Especie', sortedBySpecie);

        return workbook;
    }

    async getZonaAustralDays(mareaId: string) {
        const marea = await this.prisma.marea.findUnique({
            where: { id: mareaId },
            include: {
                etapas: {
                    orderBy: { nroEtapa: 'asc' }
                }
            }
        });

        if (!marea) throw new NotFoundException('Marea no encontrada');

        // 1. Preparar estructuras de las etapas
        const timezone = process.env.APP_TIMEZONE || 'America/Argentina/Buenos_Aires';

        const stagesResult = marea.etapas
            .filter(e => e.fechaZarpada)
            .map(e => {
                // Normalizamos el inicio al comienzo del día (00:00:00) 
                // y el fin al final del día (23:59:59) en la zona horaria local
                // Esto garantiza que si hay puntos de trayectoria en cualquier momento 
                // de esos días calendario, sean incluidos en el cálculo.
                const start = DateTime.fromJSDate(new Date(e.fechaZarpada)).setZone(timezone).startOf('day').toJSDate();

                let endJS: Date;
                if (e.fechaArribo) {
                    endJS = DateTime.fromJSDate(new Date(e.fechaArribo)).setZone(timezone).endOf('day').toJSDate();
                } else {
                    // Si no tiene arribo, es una marea en curso. Usamos 'ahora'.
                    endJS = new Date();
                }

                return {
                    id: e.id,
                    nroEtapa: e.nroEtapa,
                    start,
                    end: endJS,
                    puntosPorDia: new Map<string, number>()
                };
            });

        if (stagesResult.length === 0) {
            return {
                mareaId,
                totalDiasMarea: 0,
                diasDetectadosMarea: [],
                etapas: []
            };
        }

        // 2. Obtener puntos de trayectoria del buque para el rango total
        const oldestStart = new Date(Math.min(...stagesResult.map(r => r.start.getTime())));
        const newestEnd = new Date(Math.max(...stagesResult.map(r => r.end.getTime())));

        const points = await this.prisma.buqueTrayectoriaPunto.findMany({
            where: {
                buqueId: marea.buqueId,
                timestamp: {
                    gte: oldestStart,
                    lte: newestEnd
                },
                lat: { lte: -50 } // Zona Austral: Latitud <= 50º Sur
            },
            orderBy: { timestamp: 'asc' }
        });

        // 3. Procesar puntos y asignarlos a la etapa correspondiente
        const globalDetectedDays = new Set<string>();

        for (const point of points) {
            const pointDate = point.timestamp;

            // Encontrar la etapa a la que pertenece el punto
            const stage = stagesResult.find(r => pointDate >= r.start && pointDate <= r.end);
            if (!stage) continue;

            const localDay = DateTime.fromJSDate(pointDate).setZone(timezone).toFormat('yyyy-MM-dd');
            stage.puntosPorDia.set(localDay, (stage.puntosPorDia.get(localDay) || 0) + 1);
        }

        // 4. Consolidar resultados
        const breakdownEtapas = stagesResult.map(s => {
            const detected = Array.from(s.puntosPorDia.entries())
                .filter(([_, count]) => count >= 2)
                .map(([day, _]) => day)
                .sort();

            detected.forEach(d => globalDetectedDays.add(d));

            return {
                etapaId: s.id,
                nroEtapa: s.nroEtapa,
                diasDetectados: detected,
                totalDias: detected.length
            };
        });

        return {
            mareaId,
            totalDiasMarea: globalDetectedDays.size,
            diasDetectadosMarea: Array.from(globalDetectedDays).sort(),
            etapas: breakdownEtapas
        };
    }

    /**
     * Calcula los francos compensatorios generados durante toda la marea
     * utilizando exactamente el mismo criterio que Presentismo y la planilla de Francos.
     */
    async getFrancosMarea(mareaId: string): Promise<MareaFrancosResponseDto> {
        const marea = await this.prisma.marea.findUnique({
            where: { id: mareaId },
            include: {
                estadoActual: true,
                observadorPrincipal: {
                    select: { id: true, nombre: true, apellido: true, tipoContrato: true }
                },
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: {
                        puertoArribo: true,
                        puertoZarpada: true,
                        observadores: {
                            include: {
                                observador: {
                                    select: { id: true, nombre: true, apellido: true, tipoContrato: true }
                                }
                            }
                        }
                    }
                }
            }
        });

        if (!marea) throw new NotFoundException('Marea no encontrada');

        const tz = DateUtils.getTimezone();
        const todayStart = DateTime.fromJSDate(DateUtils.getNow(), { zone: tz }).startOf('day');

        const esMonotributista = (tipoContrato?: string | null) =>
            (tipoContrato || '').toUpperCase() === 'MONOTRIBUTISTA';

        const participaciones: Array<{
            observador: { id: string; nombre: string; apellido: string };
            isSecundario: boolean;
            mareaEval: any;
        }> = [];

        if (marea.observadorPrincipal && !esMonotributista(marea.observadorPrincipal.tipoContrato)) {
            participaciones.push({
                observador: marea.observadorPrincipal,
                isSecundario: false,
                mareaEval: { ...marea, isSecundario: false },
            });
        }

        const secundariosMap = new Map<string, { id: string; nombre: string; apellido: string }>();
        for (const etapa of marea.etapas) {
            for (const eo of etapa.observadores) {
                if (
                    eo.observador &&
                    eo.observadorId !== marea.observadorPrincipalId &&
                    !esMonotributista(eo.observador.tipoContrato) &&
                    !secundariosMap.has(eo.observadorId)
                ) {
                    secundariosMap.set(eo.observadorId, eo.observador);
                }
            }
        }

        for (const [obsId, obsData] of secundariosMap.entries()) {
            participaciones.push({
                observador: obsData,
                isSecundario: true,
                mareaEval: {
                    ...marea,
                    isSecundario: true,
                    fechaInicioObservador: null,
                    fechaFinObservador: null,
                    inicioValidado: false,
                    finValidado: false,
                    etapas: marea.etapas.filter(e => e.observadores.some(eo => eo.observadorId === obsId)),
                },
            });
        }

        if (participaciones.length === 0) {
            return { mareaId, totalFrancos: 0, observadores: [] };
        }

        const rangos = participaciones.map(p => {
            const tieneInicio = (!p.isSecundario && p.mareaEval.fechaInicioObservador) || p.mareaEval.etapas?.[0]?.fechaZarpada;
            if (!tieneInicio) return null;
            return calcularRangoMareaObservador(p.mareaEval, tz, todayStart);
        });

        const rangosValidos = rangos.filter((r): r is NonNullable<typeof r> => r !== null);
        if (rangosValidos.length === 0) {
            return {
                mareaId,
                totalFrancos: 0,
                observadores: participaciones.map(p => ({
                    observadorId: p.observador.id,
                    nombre: p.observador.nombre,
                    apellido: p.observador.apellido,
                    esSecundario: p.isSecundario,
                    totalFrancos: 0,
                    detalleFrancos: [],
                })),
            };
        }

        const minInicioGlobal = rangosValidos.reduce(
            (min, cur) => (cur.rangoInicio < min ? cur.rangoInicio : min),
            rangosValidos[0].rangoInicio,
        );
        const maxFinGlobal = todayStart.endOf('day');
        const obsIds = participaciones.map(p => p.observador.id);

        const [feriadosDb, novedadesDb] = await Promise.all([
            this.prisma.feriado.findMany({
                where: {
                    fecha: {
                        gte: minInicioGlobal.toJSDate(),
                        lte: maxFinGlobal.toJSDate(),
                    },
                },
            }),
            this.prisma.observadorNovedad.findMany({
                where: {
                    observadorId: { in: obsIds },
                    activo: true,
                    estadoAprobacion: 'APROBADA',
                    fechaInicio: { lte: maxFinGlobal.toJSDate() },
                    OR: [
                        { fechaFin: { gte: minInicioGlobal.toJSDate() } },
                        { fechaFin: null },
                    ],
                },
                include: { tipoNovedad: true },
            }),
        ]);

        const feriadosPorFecha = new Map<string, string>();
        for (const f of feriadosDb) {
            const key = DateTime.fromJSDate(f.fecha, { zone: tz }).toISODate();
            if (key) feriadosPorFecha.set(key, f.nombre);
        }

        const observadoresResult: MareaFrancoObservadorDto[] = participaciones.map((p, idx) => {
            const rango = rangos[idx];
            if (!rango) {
                return {
                    observadorId: p.observador.id,
                    nombre: p.observador.nombre,
                    apellido: p.observador.apellido,
                    esSecundario: p.isSecundario,
                    totalFrancos: 0,
                    detalleFrancos: [],
                };
            }

            const obsNovedades = novedadesDb.filter(n => n.observadorId === p.observador.id);
            const calculados = calcularFrancosEnRango(
                p.mareaEval,
                obsNovedades,
                feriadosPorFecha,
                rango.rangoInicio,
                rango.rangoFin,
            );

            return {
                observadorId: p.observador.id,
                nombre: p.observador.nombre,
                apellido: p.observador.apellido,
                esSecundario: p.isSecundario,
                totalFrancos: calculados.length,
                detalleFrancos: calculados.map(d => ({
                    fecha: d.fecha,
                    esFinSemana: d.esFinSemana,
                    feriadoNombre: d.feriadoNombre,
                })),
            };
        });

        return {
            mareaId,
            totalFrancos: observadoresResult.reduce((acc, o) => acc + o.totalFrancos, 0),
            observadores: observadoresResult,
        };
    }

    async confirmarProtocolizacion(id: string, dto: ConfirmarProtocolizacionDto, user: User) {
        const marea = await this.prisma.marea.findUnique({
            where: { id },
            include: { estadoActual: true }
        });

        if (!marea) throw new NotFoundException('Marea no encontrada');
        if (marea.estadoActual.codigo !== MareaEstado.ESPERANDO_PROTOCOLIZACION) {
            throw new BadRequestException(`La marea no está en estado ESPERANDO_PROTOCOLIZACION. Estado actual: ${marea.estadoActual.nombre}`);
        }

        const estadoProtocolizada = await this.prisma.estadoMarea.findUnique({
            where: { codigo: MareaEstado.PROTOCOLIZADA }
        });

        if (!estadoProtocolizada) {
            throw new BadRequestException('No se encontró el estado de destino: PROTOCOLIZADA');
        }

        return this.prisma.$transaction(async (tx) => {
            const updatedMarea = await tx.marea.update({
                where: { id },
                data: {
                    nroProtocolizacion: dto.nroProtocolizacion,
                    anioProtocolizacion: dto.anioProtocolizacion,
                    fechaProtocolizacion: new Date(dto.fechaProtocolizacion),
                    estadoActualId: estadoProtocolizada.id
                },
                include: { estadoActual: true }
            });

            await tx.mareaMovimiento.create({
                data: {
                    mareaId: id,
                    fechaHora: new Date(),
                    usuarioId: user.id,
                    tipoEvento: 'CONFIRMAR_PROTOCOLIZACION',
                    estadoDesdeId: marea.estadoActual.id,
                    estadoHastaId: estadoProtocolizada.id,
                    detalle: `Datos de protocolización registrados: Nro ${dto.nroProtocolizacion}/${dto.anioProtocolizacion} con fecha ${DateUtils.formatDate(dto.fechaProtocolizacion)}.`
                }
            });

            return updatedMarea;
        });
    }

    async enviarAProtocolizacion(dto: EnviarProtocolizacionDto, files: Array<Express.Multer.File>, user: User) {
        const mareas = await this.prisma.marea.findMany({
            where: { id: { in: dto.mareaIds } },
            include: {
                estadoActual: true,
                buque: true,
                observadorPrincipal: true,
                archivos: {
                    where: { tipoArchivo: 'INFORME_APROBACION' },
                    orderBy: { fechaSubida: 'desc' },
                    take: 1
                }
            }
        });

        if (mareas.length !== dto.mareaIds.length) {
            throw new BadRequestException('Se proporcionaron IDs de mareas inexistentes o inactivos.');
        }

        const invalidas = mareas.filter(m => m.estadoActual.codigo !== MareaEstado.PARA_PROTOCOLIZAR);
        if (invalidas.length > 0) {
            throw new BadRequestException('Algunas mareas seleccionadas no están en estado PARA_PROTOCOLIZAR.');
        }

        if (dto.enviadoPorCanalExterno && !dto.fechaEnvio) {
            throw new BadRequestException('Debe proporcionar la fecha de envío para el registro por canal externo.');
        }

        const attachmentsConfig: any[] = [];

        if (!dto.enviadoPorCanalExterno) {
            for (const marea of mareas) {
                const fileIndex = dto.mareaIds.indexOf(marea.id);
                const newFile = files?.find(f => f.fieldname === `file_${marea.id}`) || (files && files.length === dto.mareaIds.length ? files[fileIndex] : null);
                const existingFile = marea.archivos && marea.archivos.length > 0 ? marea.archivos[0] : null;

                if (!newFile && !existingFile) {
                    throw new BadRequestException(`Es necesario adjuntar el documento de protocolización (.docx) para la marea ${marea.nroMarea}, salvo que se haya enviado por canal externo o que ya posea un informe aprobado.`);
                }

                if (newFile) {
                    attachmentsConfig.push({
                        filename: newFile.originalname,
                        content: newFile.buffer,
                        contentType: newFile.mimetype,
                    });
                } else if (existingFile) {
                    attachmentsConfig.push(await this.resolverAdjuntoArchivo(existingFile, marea));
                }
            }
        }

        const estadoEsperando = await this.prisma.estadoMarea.findUnique({
            where: { codigo: MareaEstado.ESPERANDO_PROTOCOLIZACION }
        });

        if (!estadoEsperando) {
            throw new BadRequestException('No se encontró el estado de destino: ESPERANDO_PROTOCOLIZACION');
        }

        // Send Email
        let emailMetadata: any = null;
        if (!dto.enviadoPorCanalExterno) {
            const adminEmailTo = this.configService.get<string>('PROTOCOLIZACION_EMAIL_TO');
            const adminEmailCc = this.configService.get<string>('PROTOCOLIZACION_EMAIL_CC');

            if (!adminEmailTo) {
                throw new BadRequestException('La dirección de correo destino para protocolización no está configurada en la plataforma.');
            }

            // Sanitizamos: si es una cadena vacía o espacios, pasamos undefined
            const sanitizedCc = adminEmailCc?.trim() || undefined;
            const sanitizedBcc = dto.cco?.trim() || undefined;

            const emailResult = await this.mailService.sendProtocolizacionEmail(adminEmailTo, mareas, attachmentsConfig, sanitizedCc, sanitizedBcc, dto.textoAdicional);
            if (!emailResult) {
                throw new BadRequestException('Ocurrió un error al enviar el correo electrónico mediante el servicio interno.');
            }
            emailMetadata = emailResult;
        }

        const metadata: ProtocolizacionLoteMetadata = {
            email: emailMetadata,
            textoAdicional: dto.textoAdicional,
            enviadoPorCanalExterno: dto.enviadoPorCanalExterno,
            timestamp: DateUtils.getNow(true).toISOString()
        };

        const uploadsBase = this.configService.get<string>('UPLOADS_PATH') || './uploads';
        const protocolizacionDir = this.configService.get<string>('MAREA_INFORMES_DIR') || path.join(uploadsBase, 'informes_marea');

        if (!dto.enviadoPorCanalExterno && !fs.existsSync(protocolizacionDir)) {
            fs.mkdirSync(protocolizacionDir, { recursive: true });
        }

        if (dto.enviadoPorCanalExterno && !dto.fechaEnvio) {
            throw new BadRequestException('Debe proporcionar la fecha de envío para el registro por canal externo.');
        }

        return this.prisma.$transaction(async (tx) => {
            // 1. Crear el Lote (Cabecera)
            const lote = await (tx as any).protocolizacionLote.create({
                data: {
                    usuarioId: user.id,
                    canal: dto.enviadoPorCanalExterno ? 'CANAL EXTERNO' : 'EMAIL',
                    fechaEnvio: dto.enviadoPorCanalExterno && dto.fechaEnvio
                        ? new Date(dto.fechaEnvio)
                        : DateUtils.getNow(true),
                    metadata: metadata as any
                }
            });

            for (let i = 0; i < mareas.length; i++) {
                const marea = mareas[i];
                const fileIndex = dto.mareaIds.indexOf(marea.id);
                const file = files?.find(f => f.fieldname === `file_${marea.id}`) || (files && files.length === dto.mareaIds.length ? files[fileIndex] : null);

                await tx.marea.update({
                    where: { id: marea.id },
                    data: {
                        estadoActualId: estadoEsperando.id,
                        fechaEnvioProtocolizacion: dto.enviadoPorCanalExterno && dto.fechaEnvio
                            ? new Date(dto.fechaEnvio)
                            : DateUtils.getNow(true)
                    }
                });

                // Determinar la fecha del movimiento
                const fechaMovimiento = dto.enviadoPorCanalExterno && dto.fechaEnvio
                    ? new Date(dto.fechaEnvio)
                    : DateUtils.getNow(true);

                const movimiento = await tx.mareaMovimiento.create({
                    data: {
                        mareaId: marea.id,
                        fechaHora: fechaMovimiento,
                        usuarioId: user.id,
                        tipoEvento: 'ENVIAR_PROTOCOLIZACION',
                        estadoDesdeId: marea.estadoActual.id,
                        estadoHastaId: estadoEsperando.id,
                        detalle: dto.enviadoPorCanalExterno ?
                            'Marea marcada como enviada a protocolizar por canal externo.' :
                            'El informe fue enviado por email para realizar el trámite de protocolización.'
                    }
                });

                // 2. Vincular al Lote (Detalle)
                await tx.protocolizacionLoteItem.create({
                    data: {
                        loteId: lote.id,
                        mareaId: marea.id
                    }
                });

                // Si hay archivo, guardarlo físicamente y registrarlo en BD
                if (file && !dto.enviadoPorCanalExterno) {
                    const fileExt = path.extname(file.originalname);
                    const fileName = `${marea.anioMarea}_${marea.nroMarea}_${marea.tipoMarea}_PROTOCOLIZACION_${Date.now()}${fileExt}`;
                    const filePath = path.join(protocolizacionDir, fileName);

                    fs.writeFileSync(filePath, file.buffer);

                    const archivoProtocolizacion = await tx.mareaArchivo.create({
                        data: {
                            mareaId: marea.id,
                            movimientoOrigenId: movimiento.id,
                            tipoArchivo: 'INFORME_PROTOCOLIZACION',
                            formato: fileExt.replace('.', '').toUpperCase(),
                            rutaArchivo: filePath.replace(/\\/g, '/'),
                            usuarioSubioId: user.id,
                            descripcion: 'Informe de marea enviado para protocolización',
                            metadata: {
                                originalName: file.originalname,
                                mimetype: file.mimetype,
                                tempFilePath: filePath,
                                estadoDrive: 'PENDING'
                            }
                        }
                    });

                    await (tx as any).jobQueue.create({
                        data: {
                            type: JobType.DRIVE_SYNC,
                            payload: {
                                action: 'UPLOAD',
                                mareaArchivoId: archivoProtocolizacion.id,
                                categoria: 'INFORME_PROTOCOLIZACION'
                            },
                            priority: 10,
                            status: 'PENDING',
                            nextRunAt: new Date(),
                        }
                    });
                }
            }
            return { message: 'Envío procesado exitosamente.', count: mareas.length };
        });
    }

    async getProtocolizacionPorEstado(codigoEstado: string, anio?: number) {
        const where: any = {
            estadoActual: { codigo: codigoEstado }
        };

        if (anio && codigoEstado === MareaEstado.PROTOCOLIZADA) {
            const operationalYear = Number(anio);
            const startOfYear = new Date(operationalYear, 0, 1);
            const startOfNextYear = new Date(operationalYear + 1, 0, 1);

            where.OR = [
                { anioMarea: operationalYear },
                {
                    anioMarea: operationalYear - 1,
                    etapas: {
                        some: {
                            fechaArribo: {
                                gte: startOfYear,
                                lt: startOfNextYear
                            }
                        }
                    }
                }
            ];
        }

        return this.prisma.marea.findMany({
            where,
            include: {
                buque: {
                    include: {
                        tipoFlota: true
                    }
                },
                estadoActual: true,
                observadorPrincipal: true,
                pesqueria: true,
                archivos: {
                    where: { tipoArchivo: 'INFORME_APROBACION' },
                    orderBy: { fechaSubida: 'desc' },
                    take: 1
                }
            },
            orderBy: {
                fechaUltimaActualizacion: 'desc'
            }
        });
    }

    async getProtocolizacionLotes(anio?: number) {
        const where: any = {};
        if (anio) {
            const numAnio = Number(anio);
            where.fechaEnvio = {
                gte: new Date(`${numAnio}-01-01T00:00:00.000Z`),
                lte: new Date(`${numAnio}-12-31T23:59:59.999Z`)
            };
        }

        return this.prisma.protocolizacionLote.findMany({
            where,
            include: {
                usuario: { select: { fullName: true } },
                _count: { select: { items: true } }
            },
            orderBy: { fechaEnvio: 'desc' }
        });
    }

    async getProtocolizacionLoteDetalle(id: string) {
        return (this.prisma as any).protocolizacionLote.findUnique({
            where: { id },
            include: {
                usuario: { select: { fullName: true } },
                items: {
                    include: {
                        marea: {
                            include: {
                                buque: true,
                                estadoActual: true
                            }
                        }
                    }
                }
            } as any
        });
    }

    // ─────────────────────────────────────────────────────────────────────────
    // OBSERVADORES SECUNDARIOS PLANIFICADOS
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Limpia o actualiza las entradas del borrador de observadores planificados
     * que han sido asignadas o materializadas para una etapa concreta.
     */
    async limpiarBorradorPlanificadosEtapa(
        tx: any,
        mareaId: string,
        nroEtapa: number,
        observadoresIdsAsignados: string[]
    ): Promise<void> {
        const mareaData = await (tx.marea as any).findUnique({
            where: { id: mareaId },
            select: { metadata: true }
        });
        if (!mareaData?.metadata) return;

        const metadata = (mareaData.metadata as MareaMetadata) || {};
        const borrador = metadata.observadoresSecundariosPlanificados ?? [];
        if (borrador.length === 0) return;

        const restantes: any[] = [];
        for (const obs of borrador) {
            const desde = obs.etapaDesde ?? 1;
            const hasta = obs.etapaHasta;

            // Si esta entrada cubre la etapa actual y el observador fue asignado
            if (nroEtapa >= desde && (hasta === null || hasta === undefined || nroEtapa <= hasta)) {
                if (observadoresIdsAsignados.includes(obs.observadorId)) {
                    // Si concluía en esta etapa (hasta <= nroEtapa), se consume totalmente y no se añade a restantes
                    if (hasta && hasta <= nroEtapa) {
                        continue;
                    }
                    // Si continuaba para etapas posteriores (hasta > nroEtapa o null), actualizamos etapaDesde a nroEtapa + 1
                    restantes.push({
                        ...obs,
                        etapaDesde: nroEtapa + 1
                    });
                    continue;
                }
            }
            restantes.push(obs);
        }

        await (tx.marea as any).update({
            where: { id: mareaId },
            data: { metadata: { ...metadata, observadoresSecundariosPlanificados: restantes } }
        });
    }

    /**
     * Materializa observadores secundarios planificados para un numero de etapa.
     * Puede ser llamado como public para reutilizacion en syncStages y REGISTRAR_INICIO.
     */
    async materializarObservadoresPlanificados(
        tx: any,
        mareaId: string,
        nroEtapa: number,
        user: User | null
    ): Promise<void> {
        const mareaData = await (tx.marea as any).findUnique({
            where: { id: mareaId },
            select: { metadata: true }
        });

        if (!mareaData?.metadata) return;

        const metadata = (mareaData.metadata as MareaMetadata) || {};
        const borrador = metadata.observadoresSecundariosPlanificados ?? [];
        if (borrador.length === 0) return;

        const aplicables = borrador.filter((obs: any) => {
            const desde = obs.etapaDesde ?? 1;
            const hasta = obs.etapaHasta ?? Infinity;
            return nroEtapa >= desde && nroEtapa <= hasta;
        });

        if (aplicables.length === 0) return;

        const etapa = await tx.mareaEtapa.findFirst({
            where: { mareaId, nroEtapa },
            select: { id: true }
        });

        if (!etapa) return;

        const asignados: string[] = [];
        for (const obs of aplicables) {
            const observador = await tx.observador.findUnique({
                where: { id: obs.observadorId },
                select: { id: true, activo: true, nombre: true, apellido: true }
            });

            if (!observador || observador.activo === false) {
                this.logger.warn(
                    `Observador planificado ${obs.observadorId} omitido al materializar Etapa #${nroEtapa} de marea ${mareaId}: ${!observador ? 'no encontrado' : 'dado de baja'}.`
                );
                continue;
            }

            const yaExiste = await tx.mareaEtapaObservador.findFirst({
                where: { etapaId: etapa.id, observadorId: obs.observadorId }
            });

            if (!yaExiste) {
                await tx.mareaEtapaObservador.create({
                    data: { etapaId: etapa.id, observadorId: obs.observadorId, rol: 'SECUNDARIO', esDesignado: true }
                });
                this.logger.debug(`Obs. secundario ${observador.nombre} ${observador.apellido} materializado en Etapa #${nroEtapa} de marea ${mareaId}.`);
            }
            asignados.push(obs.observadorId);
        }

        // Limpiar o avanzar las entradas consumidas del borrador
        await this.limpiarBorradorPlanificadosEtapa(tx, mareaId, nroEtapa, asignados);
    }


    /**
     * Valida que la lista de observadores secundarios planificados cumpla las reglas de negocio:
     * - Ninguno coincide con el observador principal.
     * - No hay observadores secundarios duplicados en la lista.
     * - Todos los observadores existen y están activos.
     * - Ninguno posee impedimento activo (conImpedimento === true).
     * - Ninguno está designado como observador principal en otra marea activa en estado DESIGNADA.
     */
    private async validateObservadoresSecundariosPlanificados(
        observadoresSecundarios: Array<{ observadorId: string; etapaDesde?: number; etapaHasta?: number | null; notas?: string }>,
        observadorPrincipalId?: string | null,
        mareaIdActual?: string
    ) {
        if (!observadoresSecundarios || observadoresSecundarios.length === 0) return;

        const seenIds = new Set<string>();

        for (const obs of observadoresSecundarios) {
            if (!obs.observadorId) {
                throw new BadRequestException('El ID del observador secundario es obligatorio.');
            }

            // 1. No puede ser igual al observador principal
            if (observadorPrincipalId && obs.observadorId === observadorPrincipalId) {
                throw new BadRequestException('Un observador secundario no puede ser el mismo que el observador principal.');
            }

            // 2. No pueden existir observadores secundarios duplicados
            if (seenIds.has(obs.observadorId)) {
                throw new BadRequestException('No se puede asignar el mismo observador secundario más de una vez.');
            }
            seenIds.add(obs.observadorId);

            // 3. Obtener datos del observador y validar existencia/estado
            const observador = await this.prisma.observador.findUnique({
                where: { id: obs.observadorId },
                select: { id: true, nombre: true, apellido: true, activo: true, conImpedimento: true, motivoImpedimento: true }
            });

            if (!observador) {
                throw new BadRequestException(`El observador con ID ${obs.observadorId} no existe en el sistema.`);
            }

            if (!observador.activo) {
                throw new BadRequestException(`El observador ${observador.apellido}, ${observador.nombre} se encuentra inactivo.`);
            }

            if (observador.conImpedimento) {
                throw new BadRequestException(`El observador secundario ${observador.apellido}, ${observador.nombre} posee un impedimento activo: ${observador.motivoImpedimento || 'Sin motivo especificado'}.`);
            }

            // 4. Validar que no esté asignado como principal a otra marea DESIGNADA
            const whereMarea: any = {
                observadorPrincipalId: obs.observadorId,
                activo: true,
                estadoActual: { codigo: MareaEstado.DESIGNADA }
            };
            if (mareaIdActual) {
                whereMarea.id = { not: mareaIdActual };
            }

            const mareaDesignada = await this.prisma.marea.findFirst({
                where: whereMarea,
                include: { estadoActual: true }
            });

            if (mareaDesignada) {
                throw new BadRequestException(`El observador secundario ${observador.apellido}, ${observador.nombre} ya tiene una marea designada para el futuro (${MareaUtils.formatCodigo(mareaDesignada as any)}).`);
            }
        }
    }

    /** Actualiza el borrador de observadores secundarios en metadata. */
    async updateObservadoresSecundarios(
        mareaId: string,
        observadoresSecundariosPlanificados: Array<{
            observadorId: string;
            etapaDesde: number;
            etapaHasta: number | null;
            notas?: string;
        }>,
        user: User
    ) {
        const marea = await this.prisma.marea.findUnique({
            where: { id: mareaId },
            include: { estadoActual: true }
        });
        if (!marea) throw new NotFoundException('Marea no encontrada.');

        await this.validateObservadoresSecundariosPlanificados(
            observadoresSecundariosPlanificados,
            marea.observadorPrincipalId,
            mareaId
        );

        const metadataActual = ((marea as any)?.metadata as MareaMetadata) ?? {};
        await (this.prisma.marea as any).update({
            where: { id: mareaId },
            data: { metadata: { ...metadataActual, observadoresSecundariosPlanificados } }
        });

        return this.findOne(mareaId);
    }

    /** Agrega un observador secundario a una etapa existente. */
    async addObservadorEtapa(
        mareaId: string,
        etapaId: string,
        observadorId: string,
        aplicarASiguientesEtapas: boolean,
        user: User
    ) {
        const [etapa, observador] = await Promise.all([
            this.prisma.mareaEtapa.findFirst({ where: { id: etapaId, mareaId } }),
            this.prisma.observador.findUnique({ where: { id: observadorId }, select: { id: true, activo: true, nombre: true, apellido: true } })
        ]);

        if (!etapa) throw new NotFoundException('Etapa no encontrada para esta marea.');
        if (!observador) throw new NotFoundException('Observador no encontrado.');

        const yaExiste = await this.prisma.mareaEtapaObservador.findFirst({ where: { etapaId, observadorId } });
        if (yaExiste) throw new BadRequestException('El observador ya se encuentra asignado a esta etapa.');

        await this.prisma.$transaction(async (tx) => {
            await tx.mareaEtapaObservador.create({
                data: { etapaId, observadorId, rol: 'SECUNDARIO', esDesignado: false }
            });

            if (aplicarASiguientesEtapas) {
                const mareaData = await (tx.marea as any).findUnique({ where: { id: mareaId }, select: { metadata: true } });
                const metadataActual = ((mareaData as any)?.metadata as MareaMetadata) ?? {};
                const borradorActual = metadataActual.observadoresSecundariosPlanificados ?? [];
                const nuevaEntrada = { observadorId, etapaDesde: etapa.nroEtapa + 1, etapaHasta: null, notas: `Agregado manualmente a partir de Etapa #${etapa.nroEtapa}` };
                await (tx.marea as any).update({
                    where: { id: mareaId },
                    data: { metadata: { ...metadataActual, observadoresSecundariosPlanificados: [...borradorActual, nuevaEntrada] } }
                });
            }
        });

        return this.findOne(mareaId);
    }


    /** Quita un observador secundario de una etapa existente. */
    async removeObservadorEtapa(mareaId: string, etapaId: string, observadorId: string, user: User) {
        const registro = await this.prisma.mareaEtapaObservador.findFirst({ where: { etapaId, observadorId } });
        if (!registro) throw new NotFoundException('El observador no se encuentra asignado a esta etapa.');

        await this.prisma.mareaEtapaObservador.delete({ where: { id: registro.id } });
        return this.findOne(mareaId);
    }

    /** Actualiza/reemplaza un observador secundario de una etapa existente. */
    async updateObservadorEtapa(mareaId: string, etapaId: string, observadorId: string, nuevoObservadorId: string, user: User) {
        const registro = await this.prisma.mareaEtapaObservador.findFirst({ where: { etapaId, observadorId } });
        if (!registro) throw new NotFoundException('El observador no se encuentra asignado a esta etapa.');

        const nuevoObs = await this.prisma.observador.findUnique({ where: { id: nuevoObservadorId } });
        if (!nuevoObs) throw new NotFoundException('El nuevo observador no existe.');

        await this.prisma.mareaEtapaObservador.update({
            where: { id: registro.id },
            data: { observadorId: nuevoObservadorId }
        });
        return this.findOne(mareaId);
    }

    /** Realiza la migración en batch de todos los informes locales pendientes a Google Drive */
    async migrarInformesADrive() {
        this.logger.log('Iniciando migración de informes locales a Google Drive...');
        
        const archivos = await this.prisma.mareaArchivo.findMany({
            where: {
                tipoArchivo: {
                    in: ['INFORME_APROBACION', 'INFORME_PROTOCOLIZACION']
                },
                NOT: {
                    rutaArchivo: { startsWith: 'http' }
                }
            }
        });

        const folderId = this.configService.get<string>('GOOGLE_DRIVE_MAREAS_FOLDER_ID');
        if (!folderId) {
            throw new Error('La variable GOOGLE_DRIVE_MAREAS_FOLDER_ID no está configurada.');
        }

        let procesados = 0;
        let errores = 0;

        for (const archivo of archivos) {
            try {
                if (!fs.existsSync(archivo.rutaArchivo)) {
                    this.logger.warn(`Archivo local no encontrado para registro ${archivo.id}: ${archivo.rutaArchivo}`);
                    errores++;
                    continue;
                }

                const fileBuffer = await fs.promises.readFile(archivo.rutaArchivo);
                const metadata: any = archivo.metadata || {};
                const originalName = metadata.originalName || path.basename(archivo.rutaArchivo);
                const mimetype = metadata.mimetype || 'application/pdf'; // Default fallback

                const driveResult = await this.driveStorageService.uploadFile(
                    originalName,
                    mimetype,
                    fileBuffer,
                    folderId
                );

                metadata.driveFileId = driveResult.fileId;
                metadata.migradoDrive = true;
                
                await this.prisma.mareaArchivo.update({
                    where: { id: archivo.id },
                    data: {
                        rutaArchivo: driveResult.webViewLink,
                        metadata
                    }
                });

                this.logger.log(`Archivo ${archivo.id} migrado exitosamente a Drive.`);
                procesados++;
            } catch (error) {
                this.logger.error(`Error migrando archivo ${archivo.id}: ${error.message}`);
                errores++;
            }
        }

        this.logger.log(`Migración finalizada. Procesados: ${procesados}, Errores: ${errores}`);
        return { procesados, errores, total: archivos.length };
    }

    async getArchivoDriveId(archivoId: string): Promise<string> {
        const archivo = await this.prisma.mareaArchivo.findUnique({
            where: { id: archivoId }
        });
        if (!archivo) throw new NotFoundException('Archivo no encontrado');
        
        const driveFileId = this.extraerDriveFileId(archivo);
        if (!driveFileId) throw new BadRequestException('El archivo no está en Google Drive o no tiene un ID válido');
        return driveFileId;
    }

    /**
     * Obtiene el ID de Google Drive de un MareaArchivo.
     * Prioriza metadata.driveFileId; como respaldo lo extrae de la URL remota
     * (soporta drive.google.com/file/d/ y docs.google.com/{document|spreadsheets|...}/d/).
     */
    private extraerDriveFileId(archivo: { rutaArchivo?: string | null; metadata?: any }): string | null {
        const metadata = archivo.metadata && typeof archivo.metadata === 'object' ? archivo.metadata : null;
        if (metadata?.driveFileId) return String(metadata.driveFileId);

        const ruta = archivo.rutaArchivo || '';
        if (/^https?:\/\//i.test(ruta) && /(drive|docs)\.google\.com/i.test(ruta)) {
            const match = ruta.match(/\/d\/([a-zA-Z0-9_-]+)/) || ruta.match(/[?&]id=([a-zA-Z0-9_-]+)/);
            if (match?.[1]) return match[1];
        }
        return null;
    }

    /**
     * Determina si un archivo está en la nube o en disco local y devuelve
     * la configuración de adjunto para el email en consecuencia.
     */
    private async resolverAdjuntoArchivo(
        archivo: { id: string; rutaArchivo: string | null; metadata: any },
        marea: { nroMarea: number; anioMarea: number }
    ): Promise<{ filename: string; content?: Buffer; path?: string; contentType?: string }> {
        const metadata = (archivo.metadata && typeof archivo.metadata === 'object') ? archivo.metadata : {};
        const filename = metadata.originalName || `INFORME_APROBACION_MAREA_${marea.nroMarea}_${marea.anioMarea}.docx`;
        const contentType = metadata.mimetype || undefined;
        const etiqueta = `${marea.nroMarea}/${marea.anioMarea}`;

        const rutasLocales = [archivo.rutaArchivo, metadata.tempFilePath]
            .filter((r): r is string => !!r && !/^https?:\/\//i.test(r));
        const rutaLocalExistente = rutasLocales.find(r => fs.existsSync(r));

        const driveFileId = this.extraerDriveFileId(archivo);
        const urlRemota = (archivo.rutaArchivo && /^https?:\/\//i.test(archivo.rutaArchivo)) ? archivo.rutaArchivo : null;
        const targetDescarga = driveFileId || urlRemota;

        if (targetDescarga) {
            try {
                const content = await this.driveStorageService.downloadFile(targetDescarga);
                return { filename, content, contentType };
            } catch (error: any) {
                this.logger.error(`Error al descargar desde Drive o URL remota el archivo ${archivo.id} (${targetDescarga}) de la marea ${etiqueta}: ${error?.message}`, error?.stack);
                if (!rutaLocalExistente) {
                    throw new BadRequestException(`No se pudo recuperar el archivo desde Google Drive para la marea ${etiqueta}. Por favor, vuelva a adjuntarlo.`);
                }
                this.logger.warn(`Se utilizará la copia local ${rutaLocalExistente} como respaldo.`);
            }
        }

        if (rutaLocalExistente) {
            return { filename, path: rutaLocalExistente, contentType };
        }

        this.logger.warn(`Archivo ${archivo.id} de la marea ${etiqueta} no disponible ni en Drive ni en disco (ruta: ${archivo.rutaArchivo}).`);
        throw new BadRequestException(`El archivo de protocolización para la marea ${etiqueta} no se encuentra disponible. Por favor, vuelva a adjuntarlo.`);
    }
}

