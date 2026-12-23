import { Injectable } from '@nestjs/common';
import { DateTime } from 'luxon';
import { PrismaService } from '../prisma/prisma.service';
import { PlanificacionService } from '../planificacion/planificacion.service';
import { DateUtils } from '../common/utils/date.utils';
import { Prisma } from '@prisma/client';
import { StatsDetailItem, DashboardStats, MareaDistributionItem, UniqueVesselsResult } from './interfaces/dashboard.interface';
import { MareaUtils } from '../common/utils/marea.utils';
import { TipoMarea, MareaEstado } from '../mareas/mareas.constants';
import { FilterType } from './dto/get-stats.dto';
import { BusinessRulesService } from '../common/business-rules/business-rules.service';
import * as ExcelJS from 'exceljs';
import { Sexo } from '@prisma/client';

import { MareasService } from '../mareas/mareas.service';

@Injectable()
export class StatsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly planificacion: PlanificacionService,
        private readonly businessRules: BusinessRulesService,
        private readonly mareasService: MareasService
    ) { }

    /**
     * Reconstruye el estado de una marea en una fecha específica.
     * Prioriza la tabla de movimientos, pero tiene fallbacks basados en la navegación
     * para casos donde el historial de movimientos esté incompleto.
     */
    private reconstructStateAtDate(marea: any, snapshotDate?: Date): string {
        if (!snapshotDate) return marea.estadoActual?.codigo || MareaEstado.DESIGNADA;

        // 1. Prioridad Máxima: Si hay CUALQUIER etapa navegando en la fecha del snapshot, el estado es EN_EJECUCION
        const activeStage = marea.etapas?.find(e => {
            if (!e.fechaZarpada) return false;
            const zarpada = new Date(e.fechaZarpada);
            const arribo = e.fechaArribo ? new Date(e.fechaArribo) : null;

            // Está navegando si: zarpó antes o el día del snapshot Y (no arribó aún O arribó después del snapshot)
            return zarpada <= snapshotDate && (!arribo || arribo > snapshotDate);
        });

        if (activeStage) return MareaEstado.EN_EJECUCION;

        // 2. Si no está navegando, buscamos el último movimiento (hasta la fecha de corte) que efectivamente cambió el estado
        const lastStateMov = marea.movimientos?.find(mov => {
            if (!mov.estadoHasta?.codigo) return false;
            const movDate = new Date(mov.fechaHora);
            return movDate <= snapshotDate;
        });
        if (lastStateMov) return lastStateMov.estadoHasta.codigo;

        // 3. Fallback adicional por si no hay historial de movimientos (basado en la primera/última etapa)
        const firstStage = marea.etapas?.[0];
        const lastStage = marea.etapas?.[marea.etapas.length - 1];

        if (firstStage?.fechaZarpada && new Date(firstStage.fechaZarpada) <= snapshotDate) {
            const lastArribo = lastStage?.fechaArribo ? new Date(lastStage.fechaArribo) : null;
            if (!lastArribo || lastArribo > snapshotDate) {
                return MareaEstado.EN_EJECUCION;
            }
            return marea.estadoActual?.codigo || MareaEstado.ESPERANDO_ENTREGA;
        }

        return MareaEstado.DESIGNADA;
    }

    /**
     * Mapeo de códigos de estado a orden numérico (según catálogo institucional)
     */
    private getStateOrder(codigo: string): number {
        const orderMap: Record<string, number> = {
            [MareaEstado.DESIGNADA]: 1,
            [MareaEstado.EN_EJECUCION]: 2,
            [MareaEstado.ESPERANDO_ENTREGA]: 3,
            [MareaEstado.ENTREGADA_RECIBIDA]: 4,
            [MareaEstado.VERIFICACION_INICIAL]: 5,
            [MareaEstado.EN_CORRECCION]: 6,
            [MareaEstado.DELEGADA_EXTERNA]: 7,
            [MareaEstado.PENDIENTE_DE_INFORME]: 8,
            [MareaEstado.ESPERANDO_REVISION]: 9,
            [MareaEstado.PARA_PROTOCOLIZAR]: 10,
            [MareaEstado.ESPERANDO_PROTOCOLIZACION]: 11,
            [MareaEstado.PROTOCOLIZADA]: 12,
            [MareaEstado.CANCELADA]: 13,
            [MareaEstado.DESESTIMADA]: 13
        };
        return orderMap[codigo] || 0;
    }

    private getSharedWhereClause(
        activityStart: Date,
        activityEnd: Date,
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod: boolean,
        protocolizationStart?: Date,
        protocolizationEnd?: Date
    ): Prisma.MareaWhereInput {
        const where: Prisma.MareaWhereInput = {
            activo: true,
            estadoActual: {
                codigo: {
                    notIn: ['A_REASIGNAR', 'CANCELADA', 'DESESTIMADA']
                }
            }
        };

        const protStart = protocolizationStart || activityStart;
        const protEnd = protocolizationEnd || activityEnd;

        // Source of Truth: Stages (Etapas)
        // A marea is ACTIVE in the period if it has at least one stage overlapping the period.
        // Overlap Logic: Stage Start <= Period End AND (Stage End >= Period Start OR Stage End is NULL)
        // CRITICAL: We must also filter out activity that is in the future relative to "Now"
        const now = DateUtils.getNow(true);

        // If the period requested START after NOW, it's a future period.
        if (activityStart > now) {
            return { anioMarea: -1 }; // Prisma will return empty safely
        }

        const effectivePeriodEnd = activityEnd < now ? activityEnd : now;

        const activityOverlapCondition: Prisma.MareaWhereInput = {
            etapas: {
                some: {
                    AND: [
                        { fechaZarpada: { lte: effectivePeriodEnd } },
                        {
                            OR: [
                                { fechaArribo: { gte: activityStart } },
                                { fechaArribo: null }
                            ]
                        }
                    ]
                }
            }
        };

        const protocolizedInYearCondition: Prisma.MareaWhereInput = {
            fechaProtocolizacion: {
                gte: protStart,
                lte: protEnd,
            },
        };

        const finalActivityOverlapCondition = activityOverlapCondition;

        if (!includeNonProtocolized) {
            if (includeProtocolizedOutOfPeriod) {
                where.AND = protocolizedInYearCondition;
            } else {
                where.AND = [
                    finalActivityOverlapCondition,
                    protocolizedInYearCondition
                ];
            }
        } else {
            where.AND = finalActivityOverlapCondition;
        }

        return where;
    }

    async getDashboardStats(
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod = false,
        daysCalculationMode: 'SHIP' | 'OBSERVER' = 'OBSERVER',
        includeCampaigns: boolean = true,
        startDate?: string,
        endDate?: string,
        protocolizationStartDate?: string,
        protocolizationEndDate?: string,
        snapshotDate?: Date
    ) {
        const yearStart = startDate ? new Date(startDate) : new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
        const yearEnd = endDate ? new Date(endDate) : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

        if (startDate) yearStart.setUTCHours(0, 0, 0, 0);
        if (endDate) yearEnd.setUTCHours(23, 59, 59, 999);

        // Optional protocolization range
        let protStart: Date | undefined;
        let protEnd: Date | undefined;
        if (protocolizationStartDate) {
            protStart = new Date(protocolizationStartDate);
            protStart.setUTCHours(0, 0, 0, 0);
        }
        if (protocolizationEndDate) {
            protEnd = new Date(protocolizationEndDate);
            protEnd.setUTCHours(23, 59, 59, 999);
        }

        const where = this.getSharedWhereClause(
            yearStart,
            yearEnd,
            includeNonProtocolized,
            includeProtocolizedOutOfPeriod,
            protStart,
            protEnd
        );

        // Filter Campaigns
        if (!includeCampaigns) {
            where.tipoMarea = { not: TipoMarea.CI };
        }

        const mareas = await this.prisma.marea.findMany({
            where,
            include: {
                buque: {
                    include: {
                        tipoFlota: true,
                        pesqueriaHabitual: true,
                    }
                },
                observadorPrincipal: true,
                pesqueria: true,
                estadoActual: true,
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: {
                        pesqueria: true,
                        observadores: {
                            include: { observador: true }
                        }
                    }
                },
                movimientos: snapshotDate ? {
                    where: { fechaHora: { lte: snapshotDate }, estadoHastaId: { not: null } },
                    orderBy: { fechaHora: 'desc' as const },
                    take: 1,
                    include: { estadoHasta: true }
                } : false
            },
        });

        // 3. Process & Aggregate
        let totalMareas = 0;
        let totalDaysCalculated = 0;

        // Monthly aggregations
        const mareasByMonth = new Array(12).fill(0);
        const daysByMonth = new Array(12).fill(0);

        // Groupings
        const byFishery: Record<string, {
            name: string;
            mareas: number;
            etapas: number;
            days: number;
            vessels: Map<string, { code: string; nombre: string }> // VesselID -> FleetInfo
        }> = {};
        const byFleet: Record<string, { name: string; mareas: number; days: number }> = {};
        const byObserver: Record<string, { id: string; name: string; mareas: number; days: number; active: boolean }> = {};
        const byEstimationDeviation: Record<string, {
            vesselId: string;
            buque: string;
            mareas: number;
            totalDiasReales: number;
            totalDiasEstimados: number;
        }> = {};

        for (const marea of mareas) {
            // Source of Truth: Start with the first stage's departure
            const overallStart = marea.etapas[0]?.fechaZarpada;
            if (!overallStart) continue;

            const stateCode = this.reconstructStateAtDate(marea, snapshotDate);

            const now = snapshotDate || DateUtils.getNow(true);
            const intervals = marea.etapas.map(e => ({
                start: e.fechaZarpada,
                end: e.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null)
            })).filter(i => i.start && i.start <= now);

            let days = 0;

            // 1. Calculate uniquely navigated days for the Principal Observer (the whole marea)
            // Limit the calculation to the MIN of (PeriodEnd, CurrentDate)
            const calculationLimit = yearEnd < now ? yearEnd : now;
            const periodRange = mode === 'CALENDAR' ? { start: yearStart, end: yearEnd } : undefined;
            const totalMareaDays = DateUtils.calculateUniqueDays(intervals, periodRange, calculationLimit);

            const mareaObserverMap: Record<string, number> = {}; // ObsID -> Days attributed in this marea

            if (marea.observadorPrincipal) {
                mareaObserverMap[marea.observadorPrincipal.id] = totalMareaDays;
            }

            // 2. Calculate unique days for EACH additional observer involved in stages
            const additionalsMap: Record<string, Array<{ start: Date, end: Date }>> = {};
            marea.etapas.forEach(etapa => {
                if (!etapa.fechaZarpada || etapa.fechaZarpada > now) return;
                const start = etapa.fechaZarpada;
                const end = etapa.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null);

                etapa.observadores.forEach(obsRel => {
                    if (obsRel.observador && obsRel.observador.id !== marea.observadorPrincipalId) {
                        if (!additionalsMap[obsRel.observador.id]) additionalsMap[obsRel.observador.id] = [];
                        additionalsMap[obsRel.observador.id].push({ start, end });
                    }
                });
            });

            // Sum additional efforts
            Object.entries(additionalsMap).forEach(([obsId, obsIntervals]) => {
                mareaObserverMap[obsId] = DateUtils.calculateUniqueDays(obsIntervals, periodRange, calculationLimit);
            });

            if (daysCalculationMode === 'SHIP') {
                days = totalMareaDays;
            } else {
                // OBSERVER Mode Effort = Sum of all individual unique contributions
                days = Object.values(mareaObserverMap).reduce((sum, d) => sum + d, 0);
            }

            // Add to Totals
            totalMareas++;
            totalDaysCalculated += days;

            // Aggregations: Fishery & Fleet
            // Instead of one fishery per marea, we iterate stages
            // We group stages by fishery within this marea to avoid double-counting days if stages of the SAME fishery overlap
            const fisheryStagesMap = new Map<string, any[]>();

            marea.etapas.forEach(etapa => {
                const fisheryName = etapa.pesqueria?.nombre || marea.buque?.pesqueriaHabitual?.nombre || 'Desconocida';

                if (etapa.fechaZarpada && etapa.fechaZarpada <= now) {
                    if (!fisheryStagesMap.has(fisheryName)) {
                        fisheryStagesMap.set(fisheryName, []);
                    }
                    fisheryStagesMap.get(fisheryName)!.push(etapa);
                }
            });

            // Count marea only once per fishery it touched in the period (if it had days)
            fisheryStagesMap.forEach((stages, fisheryName) => {
                const intervals = stages.map(e => ({
                    start: e.fechaZarpada,
                    end: e.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null)
                }));

                // Calculate unique days for this specific fishery combining all stages within this marea
                const baseFisheryDays = DateUtils.calculateUniqueDays(intervals, periodRange, calculationLimit);
                let fisheryNavigatedDays = 0;

                if (daysCalculationMode === 'SHIP') {
                    fisheryNavigatedDays = baseFisheryDays;
                } else {
                    if (marea.observadorPrincipal) {
                        fisheryNavigatedDays += baseFisheryDays;
                    }

                    const fisheryAdditionalsMap: Record<string, Array<{ start: Date, end: Date }>> = {};
                    stages.forEach(etapa => {
                        const start = etapa.fechaZarpada;
                        const end = etapa.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null);

                        etapa.observadores.forEach(obsRel => {
                            if (obsRel.observador && obsRel.observador.id !== marea.observadorPrincipalId) {
                                if (!fisheryAdditionalsMap[obsRel.observador.id]) fisheryAdditionalsMap[obsRel.observador.id] = [];
                                fisheryAdditionalsMap[obsRel.observador.id].push({ start, end });
                            }
                        });
                    });

                    Object.values(fisheryAdditionalsMap).forEach(obsIntervals => {
                        fisheryNavigatedDays += DateUtils.calculateUniqueDays(obsIntervals, periodRange, calculationLimit);
                    });
                }

                if (fisheryNavigatedDays > 0) {
                    if (!byFishery[fisheryName]) {
                        byFishery[fisheryName] = { name: fisheryName, mareas: 0, etapas: 0, days: 0, vessels: new Map() };
                    }
                    byFishery[fisheryName].days += fisheryNavigatedDays;
                    byFishery[fisheryName].mareas++;
                    byFishery[fisheryName].etapas += intervals.length;

                    if (marea.buque) {
                        const fleetCode = marea.buque.tipoFlota?.codigo || 'INDETERMINADO';
                        const fleetName = marea.buque.tipoFlota?.nombre || 'Indeterminado';
                        byFishery[fisheryName].vessels.set(marea.buque.id, { code: fleetCode, nombre: fleetName });
                    }
                }
            });

            // Fleet: Keep global for the marea (the vessel belongs to a fleet)
            const fleetName = marea.buque?.tipoFlota?.nombre || 'Desconocida';
            if (!byFleet[fleetName]) byFleet[fleetName] = { name: fleetName, mareas: 0, days: 0 };
            byFleet[fleetName].mareas++;
            byFleet[fleetName].days += days;

            // Observer Ranking
            Object.entries(mareaObserverMap).forEach(([oId, d]) => {
                // Ensure observer exists in byObserver (names/active status)
                if (!byObserver[oId]) {
                    let obsObj = null;
                    if (marea.observadorPrincipalId === oId) {
                        obsObj = marea.observadorPrincipal;
                    } else {
                        for (const etapa of marea.etapas) {
                            const found = etapa.observadores.find(rel => rel.observador?.id === oId);
                            if (found) {
                                obsObj = found.observador;
                                break;
                            }
                        }
                    }
                    if (obsObj) {
                        byObserver[oId] = {
                            id: oId,
                            name: `${obsObj.apellido}, ${obsObj.nombre}`,
                            mareas: 0,
                            days: 0,
                            active: obsObj.activo
                        };
                    }
                }

                if (byObserver[oId]) {
                    byObserver[oId].days += d;
                    byObserver[oId].mareas++;
                }
            });

            // Calculate Estimation Deviations (Only for completed or ongoing with valid dates)
            if (marea.diasEstimados && marea.diasEstimados > 0 && marea.fechaInicioObservador && marea.fechaFinObservador) {
                const bId = marea.buque.id;
                if (!byEstimationDeviation[bId]) {
                    byEstimationDeviation[bId] = {
                        vesselId: bId,
                        buque: marea.buque.nombreBuque,
                        mareas: 0,
                        totalDiasReales: 0,
                        totalDiasEstimados: 0
                    };
                }
                const diasMarea = DateUtils.calculateInclusiveDays(marea.fechaInicioObservador, marea.fechaFinObservador);
                byEstimationDeviation[bId].mareas++;
                byEstimationDeviation[bId].totalDiasReales += diasMarea;
                byEstimationDeviation[bId].totalDiasEstimados += marea.diasEstimados;
            }

            // Distribute Days in Month
            if (daysCalculationMode === 'SHIP') {
                if (days > 0) {
                    // Existing logic for SHIP days distribution
                    const normalized = intervals
                        .map(i => {
                            const s = new Date(i.start);
                            const e = i.end ? new Date(i.end) : new Date(s);
                            if (e > now) e.setTime(now.getTime());
                            s.setUTCHours(0, 0, 0, 0);
                            e.setUTCHours(0, 0, 0, 0);
                            return { start: s, end: e };
                        })
                        .filter(i => !isNaN(i.start.getTime()) && !isNaN(i.end.getTime()) && i.end >= i.start)
                        .sort((a, b) => a.start.getTime() - b.start.getTime());

                    const merged: Array<{ start: Date; end: Date }> = [];
                    if (normalized.length > 0) {
                        let curr = normalized[0];
                        for (let i = 1; i < normalized.length; i++) {
                            if (normalized[i].start.getTime() <= curr.end.getTime()) {
                                if (normalized[i].end.getTime() > curr.end.getTime()) curr.end = normalized[i].end;
                            } else {
                                merged.push(curr);
                                curr = normalized[i];
                            }
                        }
                        merged.push(curr);
                    }

                    for (const interval of merged) {
                        let cursor = new Date(interval.start);
                        if (mode === 'CALENDAR') {
                            if (cursor < yearStart) cursor = new Date(yearStart);
                        }
                        const limitEndForDistribution = calculationLimit < interval.end ? calculationLimit : interval.end;

                        while (cursor <= limitEndForDistribution) {
                            if (cursor.getUTCFullYear() === year) {
                                daysByMonth[cursor.getUTCMonth()]++;
                            }
                            cursor.setUTCDate(cursor.getUTCDate() + 1);
                        }
                    }
                }
            } else {
                // OBSERVER MODE: Distribute DAYS * OBSERVERS
                marea.etapas.forEach(etapa => {
                    if (!etapa.fechaZarpada) return;
                    const count = (etapa.observadores && etapa.observadores.length > 0)
                        ? etapa.observadores.length
                        : (marea.observadorPrincipal ? 1 : 0);

                    if (count === 0) return;

                    const s = new Date(etapa.fechaZarpada);
                    const e = etapa.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null) || new Date(s);
                    if (e > now) e.setTime(now.getTime());

                    s.setUTCHours(0, 0, 0, 0);
                    e.setUTCHours(0, 0, 0, 0);

                    let cursor = new Date(s);
                    if (mode === 'CALENDAR') {
                        if (cursor < yearStart) cursor = new Date(yearStart);
                    }
                    const limitEnd = calculationLimit < e ? calculationLimit : e;

                    while (cursor <= limitEnd) {
                        if (cursor.getUTCFullYear() === year) {
                            daysByMonth[cursor.getUTCMonth()] += count; // Add N days for this day
                        }
                        cursor.setUTCDate(cursor.getUTCDate() + 1);
                    }
                });
            }
        }
        
        const estimationDeviations = Object.values(byEstimationDeviation).map(v => {
            const avgReales = v.totalDiasReales / v.mareas;
            const avgEstimados = v.totalDiasEstimados / v.mareas;
            const desviacionDias = avgReales - avgEstimados;
            const desviacionPorcentual = (desviacionDias / avgEstimados) * 100;
            return {
                buque: v.buque,
                mareas: v.mareas,
                avgReales: Math.round(avgReales * 10) / 10,
                avgEstimados: Math.round(avgEstimados * 10) / 10,
                desviacionDias: Math.round(desviacionDias * 10) / 10,
                desviacionPorcentual: Math.round(desviacionPorcentual * 10) / 10
            };
        }).sort((a, b) => b.desviacionPorcentual - a.desviacionPorcentual); // sort descending

        return {
            year,
            mode,
            totalMareas,
            totalDaysNavigated: totalDaysCalculated,
            avgDaysPerMarea: totalMareas ? Math.round(totalDaysCalculated / totalMareas) : 0,
            estimationDeviations,
            monthly: {
                mareas: mareasByMonth,
                days: daysByMonth,
            },
            fisheries: Object.values(byFishery).map(f => {
                const stats: Record<string, { count: number, nombre: string }> = {};
                f.vessels.forEach(v => {
                    if (!stats[v.code]) stats[v.code] = { count: 0, nombre: v.nombre };
                    stats[v.code].count++;
                });
                return {
                    name: f.name,
                    mareas: f.mareas,
                    etapas: f.etapas,
                    days: f.days,
                    stats: Object.keys(stats).length > 0 ? stats : undefined
                };
            }).sort((a, b) => b.days - a.days),
            fleets: Object.values(byFleet).sort((a, b) => b.days - a.days),
            observers: Object.values(byObserver).sort((a, b) => b.days - a.days),
        };
    }

    async getDashboardStatsDetail(
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod = false,
        filterType: FilterType,
        filterValue: string,
        daysCalculationMode: 'SHIP' | 'OBSERVER' = 'OBSERVER',
        includeCampaigns: boolean = true,
        startDate?: string,
        endDate?: string,
        protocolizationStartDate?: string,
        protocolizationEndDate?: string,
        snapshotDate?: Date
    ): Promise<StatsDetailItem[]> {
        const yearStart = startDate ? new Date(startDate) : new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
        const yearEnd = endDate ? new Date(endDate) : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

        if (startDate) yearStart.setUTCHours(0, 0, 0, 0);
        if (endDate) yearEnd.setUTCHours(23, 59, 59, 999);

        // Optional protocolization range
        let protStart: Date | undefined;
        let protEnd: Date | undefined;
        if (protocolizationStartDate) {
            protStart = new Date(protocolizationStartDate);
            protStart.setUTCHours(0, 0, 0, 0);
        }
        if (protocolizationEndDate) {
            protEnd = new Date(protocolizationEndDate);
            protEnd.setUTCHours(23, 59, 59, 999);
        }

        const where = this.getSharedWhereClause(
            yearStart,
            yearEnd,
            includeNonProtocolized,
            includeProtocolizedOutOfPeriod,
            protStart,
            protEnd
        );

        if (!includeCampaigns) {
            where.tipoMarea = { not: TipoMarea.CI };
        }

        // Apply dynamic filter
        if (filterType === FilterType.FISHERY) {
            where.etapas = {
                some: {
                    pesqueria: { nombre: { contains: filterValue, mode: 'insensitive' } }
                }
            };
        } else if (filterType === FilterType.FLEET) {
            where.buque = {
                tipoFlota: { nombre: filterValue }
            };
        } else if (filterType === FilterType.OBSERVER) {
            // Robust UUID check: Length 36 and hex chars + dashes
            const isUUID = filterValue.length === 36 && /^[0-9a-f-]{36}$/i.test(filterValue);
            if (isUUID) {
                where.observadorPrincipalId = filterValue;
            } else {
                where.observadorPrincipal = {
                    OR: [
                        { nombre: { contains: filterValue, mode: 'insensitive' } },
                        { apellido: { contains: filterValue, mode: 'insensitive' } }
                    ]
                };
            }
        }

        const mareas = await this.prisma.marea.findMany({
            where,
            include: {
                buque: {
                    include: {
                        tipoFlota: true,
                        pesqueriaHabitual: true,
                    }
                },
                observadorPrincipal: true,
                pesqueria: true,
                estadoActual: true,
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: {
                        pesqueria: true,
                        observadores: { include: { observador: true } }
                    }
                },
                movimientos: {
                    where: snapshotDate ? { fechaHora: { lte: snapshotDate }, estadoHastaId: { not: null } } : {
                        estadoHasta: { codigo: MareaEstado.DELEGADA_EXTERNA }
                    },
                    orderBy: { fechaHora: 'desc' as const },
                    take: 1,
                    include: { estadoHasta: true }
                }
            },
            orderBy: [
                { anioMarea: 'asc' },
                { nroMarea: 'asc' }
            ]
        });

        // Format for list display
        return mareas.map(m => {
            const now = snapshotDate || DateUtils.getNow(true);
            const stateCode = this.reconstructStateAtDate(m, snapshotDate);

            const overallStart = m.etapas[0]?.fechaZarpada;
            const overallEnd = m.etapas[m.etapas.length - 1]?.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null);

            let calendarDays = 0;
            let totalMareaDays = 0;
            let diasPeriodo = 0;

            // Filter stages by fishery if applicable
            const relevantStages = filterType === FilterType.FISHERY
                ? m.etapas.filter(e => {
                    const fName = e.pesqueria?.nombre || m.buque?.pesqueriaHabitual?.nombre || 'Desconocida';
                    return fName.toLowerCase() === filterValue.toLowerCase();
                })
                : m.etapas;

            const intervals = relevantStages.map(e => ({
                start: e.fechaZarpada,
                end: e.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null)
            })).filter(i => i.start && i.start <= now);

            const calculationLimit = yearEnd < now ? yearEnd : now;
            const periodRange = mode === 'CALENDAR' ? { start: yearStart, end: yearEnd } : undefined;
            const strictPeriodRange = { start: yearStart, end: yearEnd };

            if (daysCalculationMode === 'SHIP') {
                calendarDays = DateUtils.calculateUniqueDays(intervals, periodRange, calculationLimit);
                totalMareaDays = DateUtils.calculateUniqueDays(intervals, undefined, now);
                diasPeriodo = DateUtils.calculateUniqueDays(intervals, strictPeriodRange, calculationLimit);
            } else {
                // OBSERVER Mode
                // Case A: Filtered by a specific observer -> Show ONLY their individual contribution
                if (filterType === FilterType.OBSERVER && filterValue) {
                    let obsIntervals: Array<{ start: Date, end: Date }> = [];
                    const isPrincipal = (m.observadorPrincipalId === filterValue);

                    if (isPrincipal) {
                        obsIntervals = intervals; // Use the already filtered fishery intervals if applicable
                    } else {
                        // Find stages where they are additional (also respecting fishery filter)
                        relevantStages.forEach(etapa => {
                            const isAdditional = etapa.observadores.some(rel => rel.observadorId === filterValue);
                            if (isAdditional) {
                                obsIntervals.push({
                                    start: etapa.fechaZarpada,
                                    end: etapa.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null)
                                });
                            }
                        });
                    }

                    calendarDays = DateUtils.calculateUniqueDays(obsIntervals, periodRange, calculationLimit);
                    totalMareaDays = DateUtils.calculateUniqueDays(obsIntervals, undefined, now);
                    diasPeriodo = DateUtils.calculateUniqueDays(obsIntervals, strictPeriodRange, calculationLimit);
                } else {
                    // Case B: General Detail (by Fishery/Fleet/All) -> Show total EFFORT (sum of all unique contributions)
                    let effortCal = m.observadorPrincipal ? DateUtils.calculateUniqueDays(intervals, periodRange, calculationLimit) : 0;
                    let effortTotal = m.observadorPrincipal ? DateUtils.calculateUniqueDays(intervals, undefined, now) : 0;
                    let effortPeriodo = m.observadorPrincipal ? DateUtils.calculateUniqueDays(intervals, strictPeriodRange, calculationLimit) : 0;

                    const additionalsMap: Record<string, Array<{ start: Date, end: Date }>> = {};
                    relevantStages.forEach(etapa => {
                        if (!etapa.fechaZarpada) return;
                        const start = etapa.fechaZarpada;
                        const end = etapa.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null);

                        etapa.observadores.forEach(obsRel => {
                            if (obsRel.observador && obsRel.observador.id !== m.observadorPrincipalId) {
                                if (!additionalsMap[obsRel.observador.id]) additionalsMap[obsRel.observador.id] = [];
                                additionalsMap[obsRel.observador.id].push({ start, end });
                            }
                        });
                    });

                    Object.values(additionalsMap).forEach(obsInts => {
                        effortCal += DateUtils.calculateUniqueDays(obsInts, periodRange, calculationLimit);
                        effortTotal += DateUtils.calculateUniqueDays(obsInts, undefined, now);
                        effortPeriodo += DateUtils.calculateUniqueDays(obsInts, strictPeriodRange, calculationLimit);
                    });

                    calendarDays = effortCal;
                    totalMareaDays = effortTotal;
                    diasPeriodo = effortPeriodo;
                }
            }

            const days = mode === 'CALENDAR' ? calendarDays : totalMareaDays;

            const firstEtapa = m.etapas[0];
            const lastEtapa = m.etapas[m.etapas.length - 1];

            return {
                id: m.id,
                id_marea: MareaUtils.formatCodigo(m),
                anioMarea: m.anioMarea,
                nroMarea: m.nroMarea,
                tipoMarea: m.tipoMarea,
                buque: m.buque?.nombreBuque || 'Desconocido',
                flota: m.buque?.tipoFlota?.nombre || '-',
                pesqueria: filterType === FilterType.FISHERY
                    ? filterValue
                    : (m.etapas[0]?.pesqueria?.nombre || m.buque?.pesqueriaHabitual?.nombre || '-'),
                observador: m.observadorPrincipal ? `${m.observadorPrincipal.nombre} ${m.observadorPrincipal.apellido}` : 'Sin asignar',
                estado: stateCode === MareaEstado.EN_EJECUCION ? 'En ejecución' : 'Finalizada',
                estadoActual: stateCode || '',
                diasContabilizados: days,
                diasCalendario: calendarDays,
                diasTotales: totalMareaDays,
                diasPeriodo: diasPeriodo,
                fechaInicio: overallStart,
                fechaFin: overallEnd,
                fechaZarpada: firstEtapa?.fechaZarpada || null,
                fechaArribo: lastEtapa?.fechaArribo || null,
                fechaDerivacion: m.movimientos?.[0]?.fechaHora || null,
                fechaEnvioProtocolizacion: m.fechaEnvioProtocolizacion || null,
                nroProtocolizacion: m.nroProtocolizacion ?? null,
                anioProtocolizacion: m.anioProtocolizacion ?? null,
                fechaProtocolizacion: m.fechaProtocolizacion || null,
                observadorId: m.observadorPrincipalId || null,
                estadoOrden: m.estadoActual?.orden ?? 0,
            };
        });
    }

    async getExportWorkbook(
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod: boolean,
        daysCalculationMode: 'SHIP' | 'OBSERVER' = 'OBSERVER',
        includeCampaigns: boolean = true,
        filterType?: FilterType,
        filterValue?: string,
        startDate?: string,
        endDate?: string,
        filterByStart: boolean = false,
        protocolizationStartDate?: string,
        protocolizationEndDate?: string,
        includeSummaries = false,
        snapshotDate?: Date,
        includeAnnualAnnex?: boolean
    ): Promise<ExcelJS.Workbook> {
        if (filterType === FilterType.COVERAGE) {
            return this.getCoverageExportWorkbook(year, mode, includeNonProtocolized, includeProtocolizedOutOfPeriod, includeCampaigns, startDate, endDate, filterValue, protocolizationStartDate, protocolizationEndDate);
        }

        if (filterType === FilterType.WORKFORCE) {
            return this.getWorkforceExportWorkbook(filterValue);
        }

        if (filterType?.startsWith('CHART_')) {
            return this.getChartDataExportWorkbook(year, mode, includeNonProtocolized, includeProtocolizedOutOfPeriod, daysCalculationMode, includeCampaigns, filterType, startDate, endDate, protocolizationStartDate, protocolizationEndDate, filterValue);
        }

        const yearStart = startDate ? new Date(startDate) : new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
        const yearEnd = endDate ? new Date(endDate) : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

        if (startDate) yearStart.setUTCHours(0, 0, 0, 0);
        if (endDate) yearEnd.setUTCHours(23, 59, 59, 999);

        // Optional protocolization range
        let protStart: Date | undefined;
        let protEnd: Date | undefined;
        if (protocolizationStartDate) {
            protStart = new Date(protocolizationStartDate);
            protStart.setUTCHours(0, 0, 0, 0);
        }
        if (protocolizationEndDate) {
            protEnd = new Date(protocolizationEndDate);
            protEnd.setUTCHours(23, 59, 59, 999);
        }

        const where = this.getSharedWhereClause(
            yearStart,
            yearEnd,
            includeNonProtocolized,
            includeProtocolizedOutOfPeriod,
            protStart,
            protEnd
        );

        if (!includeCampaigns) {
            where.tipoMarea = { not: TipoMarea.CI };
        }

        if (filterType && filterValue) {
            if (filterType === 'FISHERY') {
                where.etapas = {
                    some: {
                        pesqueria: { nombre: { contains: filterValue, mode: 'insensitive' } }
                    }
                };
            } else if (filterType === 'FLEET') {
                where.buque = { tipoFlota: { nombre: filterValue } };
            } else if (filterType === 'OBSERVER') {
                const isUUID = filterValue.length === 36 && /^[0-9a-f-]{36}$/i.test(filterValue);
                if (isUUID) {
                    where.observadorPrincipalId = filterValue;
                } else {
                    where.observadorPrincipal = {
                        OR: [
                            { nombre: { contains: filterValue, mode: 'insensitive' } },
                            { apellido: { contains: filterValue, mode: 'insensitive' } }
                        ]
                    };
                }
            }
        }

        const mareas = await this.prisma.marea.findMany({
            where,
            include: {
                buque: {
                    include: {
                        tipoFlota: true,
                        pesqueriaHabitual: true,
                    }
                },
                observadorPrincipal: true,
                pesqueria: true,
                estadoActual: true,
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: {
                        pesqueria: true,
                        puertoZarpada: true,
                        puertoArribo: true,
                        observadores: { include: { observador: true } }
                    }
                },
                movimientos: snapshotDate ? {
                    where: { fechaHora: { lte: snapshotDate }, estadoHastaId: { not: null } },
                    orderBy: { fechaHora: 'desc' as const },
                    take: 1,
                    include: { estadoHasta: true }
                } : false
            },
            orderBy: [
                { anioMarea: 'asc' },
                { nroMarea: 'asc' }
            ]
        });

        // Filtrado global por estado: Solo EN_EJECUCION o posteriores (excluyendo CANCELADA)
        const mareasFiltradas = mareas.filter(m => {
            const estado = this.reconstructStateAtDate(m, snapshotDate);
            return estado &&
                estado !== MareaEstado.DESIGNADA &&
                estado !== MareaEstado.A_REASIGNAR &&
                estado !== MareaEstado.CANCELADA;
        });

        if (filterType === 'AUDIT') {
            return this.getAuditExportWorkbook(
                year,
                mode,
                includeNonProtocolized,
                includeProtocolizedOutOfPeriod,
                includeCampaigns,
                startDate,
                endDate,
                protocolizationStartDate,
                protocolizationEndDate,
                snapshotDate,
                includeAnnualAnnex
            );
        }

        if (filterType === 'CHART_ESTIMATION_DEVIATION') {
            return this.getEstimationDeviationExportWorkbook(mareasFiltradas, filterValue);
        }

        const workbook = new ExcelJS.Workbook();

        // Hoja General
        this.buildGeneralSheet(workbook, mareasFiltradas, {
            year,
            yearStart,
            yearEnd,
            mode,
            daysCalculationMode,
            filterType,
            filterValue,
            startDate,
            endDate,
            snapshotDate
        });

        // Hoja Resumen por Pesquería (Resumen General)
        if (includeSummaries) {
            const summaryMC = new Map<string, any>();
            const summaryCI = new Map<string, any>();

            mareasFiltradas.forEach(m => {
                const rowData = this.calculateMareaRowData(m, { yearStart, yearEnd, mode, daysCalculationMode, filterType, filterValue, snapshotDate });
                const summaryMap = m.tipoMarea === TipoMarea.CI ? summaryCI : summaryMC;
                const key = `${rowData.pesqueria}|${rowData.flota}`;
                if (!summaryMap.has(key)) {
                    summaryMap.set(key, { pesqueria: rowData.pesqueria, flota: rowData.flota, mareas: 0, etapas: 0, dias: 0 });
                }
                const current = summaryMap.get(key)!;
                current.mareas += 1;
                current.etapas += m.etapas.length;
                current.dias += rowData.dias_calendario;
            });

            this.buildSummarySheet(workbook, summaryMC, summaryCI);
        }

        // Hoja Días por Observador - Comercial (Debe ir después de los resúmenes)
        this.buildObserverDaysSheet(workbook, 'Días por Observador - Comercial', mareasFiltradas, TipoMarea.MC, {
            yearStart,
            yearEnd,
            mode,
            daysCalculationMode,
            filterType,
            filterValue,
            snapshotDate
        });

        // Hoja Días por Observador - Institucional (Solo si se incluyeron campañas)
        if (includeCampaigns) {
            this.buildObserverDaysSheet(workbook, 'Días por Observador - Institucional', mareasFiltradas, TipoMarea.CI, {
                yearStart,
                yearEnd,
                mode,
                daysCalculationMode,
                filterType,
                filterValue,
                snapshotDate
            });
        }

        // Hoja Resumen Obs-Flota-Especie - Com
        this.buildObserverSummarySheet(workbook, 'Resumen Obs-Flota-Especie - Com', mareasFiltradas, TipoMarea.MC, {
            yearStart,
            yearEnd,
            mode,
            daysCalculationMode,
            filterType,
            filterValue,
            snapshotDate
        });

        // Hoja Resumen Obs-Flota-Especie - Ins
        if (includeCampaigns) {
            this.buildObserverSummarySheet(workbook, 'Resumen Obs-Flota-Especie - Ins', mareasFiltradas, TipoMarea.CI, {
                yearStart,
                yearEnd,
                mode,
                daysCalculationMode,
                filterType,
                filterValue,
                snapshotDate
            });
        }

        // Hoja Campañas Institucionales
        if (includeCampaigns) {
            this.buildInstitucionalesSheet(workbook, mareasFiltradas, {
                year,
                yearStart,
                yearEnd,
                mode,
                daysCalculationMode,
                filterType,
                filterValue,
                snapshotDate
            });
        }

        // Hoja Resumen Total por Observador
        this.buildObserverTotalSummarySheet(workbook, mareasFiltradas, {
            year,
            yearStart,
            yearEnd,
            mode,
            daysCalculationMode,
            snapshotDate
        });

        // Inmovilizar primera fila en todas las hojas
        workbook.eachSheet((sheet) => {
            // Solo si tiene al menos una fila y no es la de resumen por pesquería que tiene un header especial
            if (sheet.name !== 'Resumen por Pesquería') {
                sheet.views = [
                    { state: 'frozen', xSplit: 0, ySplit: 1, topLeftCell: 'A2', activeCell: 'A2' }
                ];
            } else {
                // Para la hoja de resumen, inmovilizamos después del título de la tabla (fila 3 es el header)
                // Pero el usuario pidió "todos los excels que tengan los encabezados en la primera fila"
                // Así que mantenemos la lógica general. Si en el futuro se quiere algo diferente para el resumen se ajustará.
                sheet.views = [
                    { state: 'frozen', xSplit: 0, ySplit: 3, topLeftCell: 'A4', activeCell: 'A4' }
                ];
            }
        });

        return workbook;
    }

    private buildGeneralSheet(workbook: ExcelJS.Workbook, mareas: any[], options: any) {
        const sheet = workbook.addWorksheet('General');

        // Determinar max etapas y observadores adicionales
        let maxEtapas = 0;
        let maxExtraObservers = 0;

        mareas.forEach(m => {
            if (m.etapas.length > maxEtapas) maxEtapas = m.etapas.length;
            const extras = new Set<string>();
            m.etapas.forEach(e => {
                e.observadores.forEach(obsRel => {
                    const oid = obsRel.observadorId;
                    if (oid && (!m.observadorPrincipal || oid !== m.observadorPrincipal.id)) {
                        extras.add(oid);
                    }
                });
            });
            if (extras.size > maxExtraObservers) maxExtraObservers = extras.size;
        });

        // Determinar si es exportación mensual
        let isMonthlyDetail = false;
        let monthName = '';
        const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

        if (options.startDate && options.endDate) {
            const sDate = new Date(options.startDate);
            const eDate = new Date(options.endDate);
            if (sDate.getUTCFullYear() === eDate.getUTCFullYear() && sDate.getUTCMonth() === eDate.getUTCMonth()) {
                isMonthlyDetail = true;
                monthName = monthNames[sDate.getUTCMonth()];
            }
        }

        // Columnas
        const columns: Partial<ExcelJS.Column>[] = [
            { header: 'Tipo', key: 'tipo_marea', width: 10 },
            { header: 'Marea', key: 'nro_marea', width: 10 },
            { header: 'Año', key: 'anio_marea', width: 10 },
            { header: 'Buque', key: 'buque', width: 25 },
            { header: 'Flota', key: 'flota', width: 20 },
            { header: 'Pesquería', key: 'pesqueria', width: 20 },
            { header: 'Observador Principal', key: 'observador', width: 25 },
            { header: 'Contrato', key: 'contrato', width: 15 },
            { header: 'Tipo Obs.', key: 'tipo_observador', width: 15 },
        ];

        for (let i = 1; i <= maxExtraObservers; i++) {
            columns.push({ header: `Observador Adic. ${i}`, key: `obs_adic_${i}`, width: 25 });
        }

        columns.push({ header: 'Estado', key: 'estado', width: 20 });

        if (isMonthlyDetail) {
            columns.push({ header: `Días (${monthName})`, key: 'dias_calendario', width: 18 });
        } else {
            columns.push(
                { header: `Navegado en ${options.year}`, key: 'dias_calendario', width: 18 },
                { header: 'Navegado Total', key: 'dias_total', width: 18 },
                { header: 'Inicio', key: 'inicio', width: 15 },
                { header: 'Fin', key: 'fin', width: 15 },
            );
        }

        for (let i = 1; i <= maxEtapas; i++) {
            columns.push(
                { header: `Etapa ${i}: #`, key: `etapa_${i}_nro`, width: 10 },
                { header: `Etapa ${i}: Zarpada`, key: `etapa_${i}_zarpada`, width: 15 },
                { header: `Etapa ${i}: Arribo`, key: `etapa_${i}_arribo`, width: 15 },
                { header: `Etapa ${i}: Días`, key: `etapa_${i}_dias`, width: 10 }
            );
        }

        sheet.columns = columns;

        // Estilo cabecera
        const headerRow = sheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }; // Azul Corporativo (Primary)

        // Autofiltro
        sheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: columns.length }
        };

        // Datos
        mareas.forEach(m => {
            const rowData = this.calculateMareaRowData(m, options);
            sheet.addRow({
                ...rowData,
                estado_label: rowData.estado
            });
        });

        // Fila de Totales (Solo si hay datos)
        if (mareas.length > 0) {
            const totalRowNumber = mareas.length + 2;
            const totalRow = sheet.getRow(totalRowNumber);
            totalRow.getCell(1).value = 'TOTAL';

            // Determinar columnas de días
            let calCol = 10 + maxExtraObservers + 1;
            totalRow.getCell(calCol).value = { formula: `SUM(${sheet.getColumn(calCol).letter}2:${sheet.getColumn(calCol).letter}${totalRowNumber - 1})` };

            if (!isMonthlyDetail) {
                let totalCol = calCol + 1;
                totalRow.getCell(totalCol).value = { formula: `SUM(${sheet.getColumn(totalCol).letter}2:${sheet.getColumn(totalCol).letter}${totalRowNumber - 1})` };
            }

            // Estilo unificado
            const maxCol = columns.length;
            for (let c = 1; c <= maxCol; c++) {
                const cell = totalRow.getCell(c);
                cell.font = { bold: true };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'EFF6FF' } };
                cell.border = {
                    top: { style: 'thin' },
                    left: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    right: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    bottom: { style: 'thin', color: { argb: 'FFD4D4D4' } }
                };
            }
        }
    }

    private calculateMareaRowData(m: any, options: any): any {
        const { yearStart, yearEnd, mode, daysCalculationMode, filterType, filterValue, snapshotDate } = options;
        const now = snapshotDate || DateUtils.getNow(true);
        const stateCode = this.reconstructStateAtDate(m, snapshotDate);

        const overallStart = m.etapas[0]?.fechaZarpada;
        const overallEnd = m.etapas[m.etapas.length - 1]?.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null);

        let calendarDays = 0;
        let totalMareaDays = 0;

        const relevantStages = filterType === FilterType.FISHERY && filterValue
            ? m.etapas.filter(e => {
                const fName = e.pesqueria?.nombre || m.buque?.pesqueriaHabitual?.nombre || 'Desconocida';
                return fName.toLowerCase() === filterValue.toLowerCase();
            })
            : m.etapas;

        const intervals = relevantStages.map(e => ({
            start: e.fechaZarpada,
            end: e.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null)
        })).filter(i => i.start && i.start <= now);

        const calculationLimit = yearEnd < now ? yearEnd : now;
        const periodRange = mode === 'CALENDAR' ? { start: yearStart, end: yearEnd } : undefined;

        if (daysCalculationMode === 'SHIP') {
            calendarDays = DateUtils.calculateUniqueDays(intervals, periodRange, calculationLimit);
            totalMareaDays = DateUtils.calculateUniqueDays(intervals, undefined, now);
        } else {
            if (filterType === 'OBSERVER' && filterValue) {
                let obsIntervals: any[] = [];
                const isPrincipal = (m.observadorPrincipalId === filterValue);
                if (isPrincipal) {
                    obsIntervals = intervals;
                } else {
                    relevantStages.forEach(etapa => {
                        const isAdditional = etapa.observadores.some(rel => rel.observadorId === filterValue);
                        if (isAdditional) {
                            obsIntervals.push({
                                start: etapa.fechaZarpada,
                                end: etapa.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null)
                            });
                        }
                    });
                }
                calendarDays = DateUtils.calculateUniqueDays(obsIntervals, periodRange, calculationLimit);
                totalMareaDays = DateUtils.calculateUniqueDays(obsIntervals, undefined, now);
            } else {
                let effortCal = m.observadorPrincipal ? DateUtils.calculateUniqueDays(intervals, periodRange, calculationLimit) : 0;
                let effortTotal = m.observadorPrincipal ? DateUtils.calculateUniqueDays(intervals, undefined, now) : 0;
                const additionalsMap: Record<string, any[]> = {};
                relevantStages.forEach(etapa => {
                    if (!etapa.fechaZarpada) return;
                    const start = etapa.fechaZarpada;
                    const end = etapa.fechaArribo || (stateCode === 'EN_EJECUCION' ? now : null);
                    etapa.observadores.forEach(obsRel => {
                        if (obsRel.observador && obsRel.observador.id !== m.observadorPrincipalId) {
                            if (!additionalsMap[obsRel.observador.id]) additionalsMap[obsRel.observador.id] = [];
                            additionalsMap[obsRel.observador.id].push({ start, end });
                        }
                    });
                });
                Object.values(additionalsMap).forEach(obsIntervals => {
                    effortCal += DateUtils.calculateUniqueDays(obsIntervals, periodRange, calculationLimit);
                    effortTotal += DateUtils.calculateUniqueDays(obsIntervals, undefined, now);
                });
                calendarDays = effortCal;
                totalMareaDays = effortTotal;
            }
        }

        const rowData: any = {
            tipo_marea: m.tipoMarea,
            nro_marea: m.nroMarea,
            anio_marea: m.anioMarea,
            buque: m.buque?.nombreBuque || 'Desconocido',
            flota: m.buque?.tipoFlota?.nombre || '-',
            pesqueria: filterType === FilterType.FISHERY
                ? filterValue
                : (m.etapas[0]?.pesqueria?.nombre || m.buque?.pesqueriaHabitual?.nombre || '-'),
            observador: m.observadorPrincipal ? `${m.observadorPrincipal.apellido}, ${m.observadorPrincipal.nombre}` : 'Sin asignar',
            contrato: m.observadorPrincipal?.tipoContrato || '-',
            tipo_observador: m.observadorPrincipal?.tipoObservador || '-',
            estado: stateCode === MareaEstado.EN_EJECUCION ? 'En ejecución' : 'Finalizada',
            dias_calendario: calendarDays,
            dias_total: totalMareaDays,
            inicio: DateUtils.formatDate(overallStart),
            fin: overallEnd ? DateUtils.formatDate(overallEnd) : (stateCode === 'EN_EJECUCION' ? 'En curso' : '-')
        };

        const extraObservers = new Set<string>();
        m.etapas.forEach(e => {
            e.observadores.forEach(obsRel => {
                const oid = obsRel.observadorId;
                if (m.observadorPrincipal && oid === m.observadorPrincipal.id) return;
                if (obsRel.observador) extraObservers.add(`${obsRel.observador.apellido}, ${obsRel.observador.nombre}`);
            });
        });
        const extrasArray = Array.from(extraObservers);
        extrasArray.forEach((name, idx) => { rowData[`obs_adic_${idx + 1}`] = name; });

        m.etapas.forEach((e, idx) => {
            const i = idx + 1;
            rowData[`etapa_${i}_nro`] = e.nroEtapa;
            rowData[`etapa_${i}_zarpada`] = DateUtils.formatDate(e.fechaZarpada);
            rowData[`etapa_${i}_arribo`] = DateUtils.formatDate(e.fechaArribo);
            rowData[`etapa_${i}_dias`] = DateUtils.calculateInclusiveDays(e.fechaZarpada, e.fechaArribo);
        });

        return rowData;
    }

    private buildObserverDaysSheet(workbook: ExcelJS.Workbook, sheetName: string, mareas: any[], tipoMarea: TipoMarea, options: any) {
        const sheet = workbook.addWorksheet(sheetName);

        const columns: Partial<ExcelJS.Column>[] = [
            { header: 'Observador', key: 'observador', width: 30 },
            { header: 'Buque', key: 'buque', width: 25 },
            { header: 'Pesquería', key: 'pesqueria', width: 25 },
            { header: 'Flota', key: 'flota', width: 20 },
            { header: 'Año Marea', key: 'anio_marea', width: 12 },
            { header: 'Número Marea', key: 'nro_marea', width: 15 },
            { header: 'Cantidad Etapas', key: 'etapas_count', width: 15 },
            { header: 'Días Navegados', key: 'dias_navegados', width: 18 },
            { header: 'Estado', key: 'estado_label', width: 15 },
        ];

        sheet.columns = columns;

        // Estilo cabecera
        const headerRow = sheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }; // Azul Corporativo (Primary)

        // Autofiltro
        sheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: columns.length }
        };

        // Filtrar por tipo y preparar datos
        const rowsReport: any[] = [];
        const filteredMareas = mareas.filter(m => m.tipoMarea === tipoMarea);

        filteredMareas.forEach(m => {
            const rowData = this.calculateMareaRowData(m, options);
            rowsReport.push({
                observador: rowData.observador,
                buque: rowData.buque,
                pesqueria: rowData.pesqueria,
                flota: rowData.flota,
                anio_marea: rowData.anio_marea,
                nro_marea: rowData.nro_marea,
                etapas_count: m.etapas.length,
                dias_navegados: rowData.dias_calendario,
                estado_label: rowData.estado
            });
        });

        // Ordenar alfabéticamente por Observador
        rowsReport.sort((a, b) => a.observador.localeCompare(b.observador));

        // Agregar filas
        rowsReport.forEach(row => sheet.addRow(row));

        // Fila de Totales (Solo si hay datos)
        if (rowsReport.length > 0) {
            const totalRowNumber = rowsReport.length + 2;
            const totalRow = sheet.getRow(totalRowNumber);
            totalRow.getCell(1).value = 'TOTAL';
            // Columna G (7) es Cantidad Etapas, Columna H (8) es Días Navegados
            totalRow.getCell(7).value = { formula: `SUM(G2:G${totalRowNumber - 1})` };
            totalRow.getCell(8).value = { formula: `SUM(H2:H${totalRowNumber - 1})` };

            // Estilo unificado (de Resumen por Pesquería)
            const maxCol = columns.length;
            for (let c = 1; c <= maxCol; c++) {
                const cell = totalRow.getCell(c);
                cell.font = { bold: true };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'EFF6FF' } };
                cell.border = {
                    top: { style: 'thin' },
                    left: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    right: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    bottom: { style: 'thin', color: { argb: 'FFD4D4D4' } }
                };
            }
        }
    }

    private buildObserverTotalSummarySheet(workbook: ExcelJS.Workbook, mareas: any[], options: any) {
        const sheet = workbook.addWorksheet('Resumen Total por Observador');

        const columns: Partial<ExcelJS.Column>[] = [
            { header: 'Observador', key: 'observador', width: 40 },
            { header: 'Días Navegados', key: 'dias_navegados', width: 25 },
        ];

        sheet.columns = columns;

        // Estilo cabecera
        const headerRow = sheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }; // Azul Corporativo (Primary)

        // Autofiltro
        sheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: columns.length }
        };

        // Agrupar por observador (usando días del periodo)
        const observerMap = new Map<string, number>();

        mareas.forEach(m => {
            const rowData = this.calculateMareaRowData(m, options);
            const mainObserver = rowData.observador || 'Sin Observador';

            // Sumar días del observador principal
            const currentDays = observerMap.get(mainObserver) || 0;
            observerMap.set(mainObserver, currentDays + (rowData.dias_calendario || 0));

            // Sumar días para observadores adicionales si existen
            const extraObservers = new Set<string>();
            m.etapas.forEach(e => {
                e.observadores?.forEach(oa => {
                    const name = `${oa.observador.apellido}, ${oa.observador.nombre}`;
                    if (name !== mainObserver) extraObservers.add(name);
                });
            });

            extraObservers.forEach(name => {
                const currentExtraDays = observerMap.get(name) || 0;
                observerMap.set(name, currentExtraDays + (rowData.dias_calendario || 0));
            });
        });

        // Convertir a array para ordenar
        const list = Array.from(observerMap.entries()).map(([name, days]) => ({
            observador: name,
            dias_navegados: days
        }));

        // Ordenar alfabéticamente por Observador
        list.sort((a, b) => a.observador.localeCompare(b.observador));

        // Agregar filas
        list.forEach(row => sheet.addRow(row));

        // Fila de Totales (Solo si hay datos)
        if (list.length > 0) {
            const totalRowNumber = list.length + 2;
            const totalRow = sheet.getRow(totalRowNumber);
            totalRow.getCell(1).value = 'TOTAL';
            totalRow.getCell(2).value = { formula: `SUM(B2:B${totalRowNumber - 1})` };

            // Estilo unificado (de Resumen por Pesquería)
            const maxCol = columns.length;
            for (let c = 1; c <= maxCol; c++) {
                const cell = totalRow.getCell(c);
                cell.font = { bold: true };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'EFF6FF' } };
                cell.border = {
                    top: { style: 'thin' },
                    left: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    right: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    bottom: { style: 'thin', color: { argb: 'FFD4D4D4' } }
                };
            }
        }
    }

    private buildSummarySheet(
        workbook: ExcelJS.Workbook,
        summaryMC: Map<string, { pesqueria: string; flota: string; mareas: number; etapas: number; dias: number }>,
        summaryCI: Map<string, { pesqueria: string; flota: string; mareas: number; etapas: number; dias: number }>
    ) {
        const sheet = workbook.addWorksheet('Resumen por Pesquería');
        sheet.getColumn(1).width = 30; // Pesquería
        sheet.getColumn(2).width = 30; // Flota
        sheet.getColumn(3).width = 20; // Cantidad Mareas
        sheet.getColumn(4).width = 20; // Cantidad Etapas
        sheet.getColumn(5).width = 20; // Días navegados

        // Autofiltro para el resumen (cubriendo las primeras 2 columnas al menos)
        sheet.autoFilter = {
            from: { row: 3, column: 1 },
            to: { row: 3, column: 5 }
        };

        let currentRow = 2;
        if (summaryMC.size > 0) {
            currentRow = this.buildSummaryTable(sheet, 'Resumen de Mareas Comerciales (MC)', summaryMC, currentRow);
        }
        if (summaryCI.size > 0) {
            this.buildSummaryTable(sheet, 'Resumen de Campañas Institucionales (CI)', summaryCI, currentRow + 4);
        }
    }

    private buildSummaryTable(
        sheet: ExcelJS.Worksheet,
        title: string,
        data: Map<string, { pesqueria: string; flota: string; mareas: number; etapas: number; dias: number }>,
        startRow: number
    ): number {
        // Title
        sheet.mergeCells(startRow, 1, startRow, 5);
        const titleCell = sheet.getCell(startRow, 1);
        titleCell.value = title;
        titleCell.font = { bold: true, size: 14 };
        titleCell.alignment = { horizontal: 'center' };

        // Headers
        const headerRowIdx = startRow + 1;
        const headers = ['Pesquería', 'Flota', 'Cantidad Mareas', 'Cantidad Etapas', 'Días navegados'];
        headers.forEach((h, i) => {
            const cell = sheet.getCell(headerRowIdx, i + 1);
            cell.value = h;
            cell.font = { bold: true, color: { argb: 'FFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '2563EB' } };
            cell.alignment = { horizontal: 'center' };
        });

        // Aplicar autofiltro a la primera tabla encontrada
        if (startRow === 2) {
            sheet.autoFilter = {
                from: { row: headerRowIdx, column: 1 },
                to: { row: headerRowIdx, column: headers.length }
            };
        }

        // Rows
        let currentRowIdx = headerRowIdx + 1;
        const sortedData = Array.from(data.values()).sort((a, b) => {
            if (a.pesqueria !== b.pesqueria) return a.pesqueria.localeCompare(b.pesqueria);
            return a.flota.localeCompare(b.flota);
        });

        sortedData.forEach(row => {
            const r = sheet.getRow(currentRowIdx);
            r.values = [row.pesqueria, row.flota, row.mareas, row.etapas, row.dias];
            currentRowIdx++;
        });

        // Totals
        const totalRowIdx = currentRowIdx;
        const totalRow = sheet.getRow(totalRowIdx);
        totalRow.getCell(1).value = 'TOTALES';
        totalRow.getCell(3).value = { formula: `SUM(C${headerRowIdx + 1}:C${currentRowIdx - 1})` };
        totalRow.getCell(4).value = { formula: `SUM(D${headerRowIdx + 1}:D${currentRowIdx - 1})` };
        totalRow.getCell(5).value = { formula: `SUM(E${headerRowIdx + 1}:E${currentRowIdx - 1})` };

        const maxCol = headers.length;
        for (let c = 1; c <= maxCol; c++) {
            const cell = totalRow.getCell(c);
            cell.font = { bold: true };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'EFF6FF' } };
            cell.border = {
                top: { style: 'thin' },
                left: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                right: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                bottom: { style: 'thin', color: { argb: 'FFD4D4D4' } }
            };
        }

        return totalRowIdx;
    }

    async getMareaDistribution(
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod = false,
        includeCampaigns: boolean = true,
        startDate?: string,
        endDate?: string,
        protocolizationStartDate?: string,
        protocolizationEndDate?: string,
        snapshotDate?: Date
    ): Promise<MareaDistributionItem[]> {
        const yearStart = startDate ? new Date(startDate) : new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
        const yearEnd = endDate ? new Date(endDate) : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

        if (startDate) yearStart.setUTCHours(0, 0, 0, 0);
        if (endDate) yearEnd.setUTCHours(23, 59, 59, 999);

        // Optional protocolization range
        let protStart: Date | undefined;
        let protEnd: Date | undefined;
        if (protocolizationStartDate) {
            protStart = new Date(protocolizationStartDate);
            protStart.setUTCHours(0, 0, 0, 0);
        }
        if (protocolizationEndDate) {
            protEnd = new Date(protocolizationEndDate);
            protEnd.setUTCHours(23, 59, 59, 999);
        }

        const where = this.getSharedWhereClause(
            yearStart,
            yearEnd,
            includeNonProtocolized,
            includeProtocolizedOutOfPeriod,
            protStart,
            protEnd
        );

        if (!includeCampaigns) {
            where.tipoMarea = { not: TipoMarea.CI };
        }

        const mareas = await this.prisma.marea.findMany({
            where,
            include: {
                buque: {
                    include: {
                        pesqueriaHabitual: true,
                        tipoFlota: true
                    }
                },
                pesqueria: true,
                observadorPrincipal: true,
                estadoActual: true,
                etapas: {
                    orderBy: { nroEtapa: 'asc' },
                    include: {
                        pesqueria: true,
                        observadores: { include: { observador: true } }
                    }
                }
            }
        });

        const items: MareaDistributionItem[] = [];

        for (const marea of mareas) {
            for (const etapa of marea.etapas) {
                if (!etapa.fechaZarpada) continue;

                let zarpada = new Date(etapa.fechaZarpada);
                let arribo = etapa.fechaArribo ? new Date(etapa.fechaArribo) : (this.reconstructStateAtDate(marea, snapshotDate) === 'EN_EJECUCION' ? DateUtils.getNow() : null);

                // Si estamos en modo CALENDAR, recortamos los días fuera del año seleccionado
                if (mode === 'CALENDAR') {
                    if (zarpada < yearStart) zarpada = new Date(yearStart);
                    if (arribo && arribo > yearEnd) arribo = new Date(yearEnd);
                }

                // Verificar solapamiento tras recorte
                if (zarpada > yearEnd || (arribo && arribo < yearStart)) continue;

                items.push({
                    mareaId: marea.id,
                    id_marea: MareaUtils.formatCodigo(marea),
                    buque: marea.buque?.nombreBuque || 'Desconocido',
                    flota: marea.buque?.tipoFlota?.nombre || 'Desconocida',
                    pesqueria: etapa.pesqueria?.nombre || marea.pesqueria?.nombre || marea.buque?.pesqueriaHabitual?.nombre || 'Desconocida',
                    pesqueriaId: etapa.pesqueriaId || marea.pesqueriaId,
                    nroEtapa: etapa.nroEtapa,
                    fechaZarpada: zarpada,
                    fechaArribo: arribo,
                    observador: marea.observadorPrincipal ? `${marea.observadorPrincipal.apellido}, ${marea.observadorPrincipal.nombre}` : 'Sin asignar',
                    tipoMarea: marea.tipoMarea
                });
            }
        }

        // Ordenamiento: Por fecha de zarpada y luego por buque
        return items.sort((a, b) => {
            const dateA = new Date(a.fechaZarpada).getTime();
            const dateB = new Date(b.fechaZarpada).getTime();
            if (dateA !== dateB) return dateA - dateB;
            return a.buque.localeCompare(b.buque);
        });
    }

    async getUniqueVesselsCount(
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod: boolean,
        includeCampaigns: boolean = true,
        startDate?: string,
        endDate?: string,
        fisheryName?: string,
        protocolizationStartDate?: string,
        protocolizationEndDate?: string,
    ): Promise<UniqueVesselsResult> {
        const yearStart = startDate ? new Date(startDate) : new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
        const yearEnd = endDate ? new Date(endDate) : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

        if (startDate) yearStart.setUTCHours(0, 0, 0, 0);
        if (endDate) yearEnd.setUTCHours(23, 59, 59, 999);

        // Optional protocolization range
        let protStart: Date | undefined;
        let protEnd: Date | undefined;
        if (protocolizationStartDate) {
            protStart = new Date(protocolizationStartDate);
            protStart.setUTCHours(0, 0, 0, 0);
        }
        if (protocolizationEndDate) {
            protEnd = new Date(protocolizationEndDate);
            protEnd.setUTCHours(23, 59, 59, 999);
        }

        const where = this.getSharedWhereClause(
            yearStart,
            yearEnd,
            includeNonProtocolized,
            includeProtocolizedOutOfPeriod,
            protStart,
            protEnd
        );

        if (!includeCampaigns) {
            where.tipoMarea = { not: TipoMarea.CI };
        }

        const mareas = await this.prisma.marea.findMany({
            where,
            include: {
                buque: {
                    include: { tipoFlota: true }
                },
                etapas: {
                    include: { pesqueria: true },
                    orderBy: { nroEtapa: 'asc' }
                },
                estadoActual: true
            }
        });

        const now = DateUtils.getNow(true);
        const uniqueVesselsTotal = new Set<string>();

        // Track vessels and days per month/fleet
        // monthlyVesselsMap[monthIndex][fleetName] = { vessels: Set<string>, days: number }
        const monthlyDataMap = new Array(12).fill(null).map(() => ({} as Record<string, { vessels: Set<string>, days: number }>));

        const effectivePeriodEnd = yearEnd < now ? yearEnd : now;

        for (const marea of mareas) {
            const fleetName = marea.buque?.tipoFlota?.nombre || 'Desconocida';

            for (const etapa of marea.etapas) {
                if (!etapa.fechaZarpada) continue;

                const zarpadaOriginal = new Date(etapa.fechaZarpada);
                const arriboOriginal = etapa.fechaArribo ? new Date(etapa.fechaArribo) : (this.reconstructStateAtDate(marea) === 'EN_EJECUCION' ? now : null);

                let zarpada = new Date(zarpadaOriginal);
                let arribo = arriboOriginal ? new Date(arriboOriginal) : null;

                if (mode === 'CALENDAR') {
                    if (zarpada < yearStart) zarpada = new Date(yearStart);
                    if (arribo && arribo > yearEnd) arribo = new Date(yearEnd);
                }

                if (zarpada > effectivePeriodEnd || (arribo && arribo < yearStart)) continue;

                if (fisheryName) {
                    const etapaPesqueria = etapa.pesqueria?.nombre || 'Desconocida';
                    if (!etapaPesqueria.toUpperCase().includes(fisheryName.toUpperCase())) continue;
                }

                uniqueVesselsTotal.add(marea.buqueId);

                // Determine monthly activity and sum days
                const s = zarpada > yearStart ? zarpada : yearStart;
                const e = (arribo && arribo < effectivePeriodEnd) ? arribo : effectivePeriodEnd;

                let cursor = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()));
                const last = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()));

                while (cursor <= last) {
                    if (cursor.getUTCFullYear() === year) {
                        const monthIdx = cursor.getUTCMonth();
                        if (!monthlyDataMap[monthIdx][fleetName]) {
                            monthlyDataMap[monthIdx][fleetName] = { vessels: new Set<string>(), days: 0 };
                        }
                        monthlyDataMap[monthIdx][fleetName].vessels.add(marea.buqueId);
                        monthlyDataMap[monthIdx][fleetName].days++;
                    }
                    cursor.setUTCDate(cursor.getUTCDate() + 1);
                }
            }
        }

        return {
            count: uniqueVesselsTotal.size,
            monthly: monthlyDataMap.map((fleetMap, index) => {
                const monthlySet = new Set<string>();
                let totalMonthDays = 0;
                const fleetsArr = Object.entries(fleetMap).map(([name, data]) => {
                    data.vessels.forEach(id => monthlySet.add(id));
                    totalMonthDays += data.days;
                    return { name, count: data.vessels.size, days: data.days };
                });

                return {
                    month: index + 1,
                    count: monthlySet.size,
                    days: totalMonthDays,
                    fleets: fleetsArr.sort((a, b) => b.count - a.count)
                };
            })
        };
    }

    private async getCoverageExportWorkbook(
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod: boolean,
        includeCampaigns: boolean = true,
        startDate?: string,
        endDate?: string,
        fisheryName?: string,
        protocolizationStartDate?: string,
        protocolizationEndDate?: string,
    ): Promise<ExcelJS.Workbook> {
        const coverage = await this.getUniqueVesselsCount(
            year, mode, includeNonProtocolized, includeProtocolizedOutOfPeriod, includeCampaigns, startDate, endDate, fisheryName, protocolizationStartDate, protocolizationEndDate
        );
        let requirements = await this.planificacion.getRequerimientosPorAnio(year);

        if (fisheryName) {
            requirements = requirements.filter(r => r.pesqueria?.nombre.toLowerCase().includes(fisheryName.toLowerCase()));
        }

        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Cobertura Mensual');

        sheet.columns = [
            { header: 'Mes', key: 'mes', width: 15 },
            { header: 'Flota', key: 'flota', width: 25 },
            { header: 'Buques Cubiertos', key: 'cubiertos', width: 20 },
            { header: 'Buques Requeridos', key: 'requeridos', width: 20 },
            { header: 'Diferencia', key: 'diferencia', width: 15 },
            { header: '% Cobertura', key: 'porcentaje', width: 15 },
            { header: 'Días de Marea', key: 'dias', width: 20 },
        ];

        sheet.getRow(1).font = { bold: true };
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };

        const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

        coverage.monthly.forEach(month => {
            const monthName = monthNames[month.month - 1];

            // Si hay desglose por flota en los datos de cobertura
            if (month.fleets && month.fleets.length > 0) {
                month.fleets.forEach(fleet => {
                    const req = requirements.find(r => r.mes === month.month && r.tipoFlota?.nombre === fleet.name);
                    const requeridos = req?.cantidad || 0;
                    const diferencia = fleet.count - requeridos;
                    const porcentaje = requeridos > 0 ? (fleet.count / requeridos) * 100 : 0;

                    sheet.addRow({
                        mes: monthName,
                        flota: fleet.name,
                        cubiertos: fleet.count,
                        requeridos: requeridos,
                        diferencia: diferencia,
                        porcentaje: `${porcentaje.toFixed(1)}%`,
                        dias: fleet.days
                    });
                });
            } else {
                // Si no hay desglose, fila sumaria del mes
                const totalReq = requirements.filter(r => r.mes === month.month).reduce((acc, r) => acc + (r.cantidad || 0), 0);
                const diferencia = month.count - totalReq;
                const porcentaje = totalReq > 0 ? (month.count / totalReq) * 100 : 0;

                sheet.addRow({
                    mes: monthName,
                    flota: 'TODAS',
                    cubiertos: month.count,
                    requeridos: totalReq,
                    diferencia: diferencia,
                    porcentaje: `${porcentaje.toFixed(1)}%`,
                    dias: month.days
                });
            }
        });

        // Aplicar estilos condicionales a la columna de diferencia
        sheet.eachRow((row, rowNumber) => {
            if (rowNumber === 1) return;
            const diffCell = row.getCell('diferencia');
            const diffValue = diffCell.value as number;
            if (diffValue < 0) {
                diffCell.font = { color: { argb: 'FFFF0000' }, bold: true };
            } else if (diffValue > 0) {
                diffCell.font = { color: { argb: 'FF008000' }, bold: true };
            }
        });

        // Autofiltro
        sheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: 7 }
        };

        return workbook;
    }

    private async getChartDataExportWorkbook(
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod: boolean,
        daysCalculationMode: 'SHIP' | 'OBSERVER',
        includeCampaigns: boolean,
        chartType: string,
        startDate?: string,
        endDate?: string,
        protocolizationStartDate?: string,
        protocolizationEndDate?: string,
        filterValue?: string,
    ): Promise<ExcelJS.Workbook> {
        const stats = await this.getDashboardStats(
            year, mode, includeNonProtocolized, includeProtocolizedOutOfPeriod, daysCalculationMode, includeCampaigns, startDate, endDate, protocolizationStartDate, protocolizationEndDate
        );

        let headers: { header: string; key: string; width: number }[] = [];
        let rows: any[] = [];
        let sheetName = 'Datos';

        switch (chartType) {
            case 'CHART_TREND':
                sheetName = 'Tendencia Mensual';
                headers = [
                    { header: 'Mes', key: 'label', width: 20 },
                    { header: 'Mareas Iniciadas', key: 'mareas', width: 20 },
                    { header: 'Días Navegados', key: 'days', width: 20 },
                ];
                const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
                rows = stats.monthly.mareas.map((count, i) => ({
                    label: monthNames[i],
                    mareas: count,
                    days: stats.monthly.days[i]
                }));
                break;

            case 'CHART_FLEET':
                sheetName = 'Distribución por Flota';
                headers = [
                    { header: 'Flota', key: 'name', width: 30 },
                    { header: 'Mareas', key: 'mareas', width: 15 },
                    { header: 'Días Navegados', key: 'days', width: 20 },
                ];
                rows = stats.fleets;
                break;

            case 'CHART_FISHERY':
            case 'CHART_FISHERY_DUAL':
                sheetName = 'Participación por Pesquería';
                headers = [
                    { header: 'Pesquería', key: 'name', width: 30 },
                    { header: 'Mareas', key: 'mareas', width: 15 },
                    { header: 'Días Navegados', key: 'days', width: 20 },
                ];
                rows = stats.fisheries;
                break;

            case 'CHART_OBSERVER':
                sheetName = 'Ranking Observadores';
                headers = [
                    { header: 'Observador', key: 'name', width: 40 },
                    { header: 'Mareas', key: 'mareas', width: 15 },
                    { header: 'Días Navegados', key: 'days', width: 20 },
                ];
                rows = stats.observers;
                break;

            case 'CHART_ESTIMATION_DEVIATION': {
                // Los datos ya vienen pre-calculados desde getDashboardStats
                const tolerance = filterValue ? (parseInt(filterValue, 10) || 0) : 0;
                const deviations = (stats.estimationDeviations ?? []).filter(
                    (d: any) => Math.abs(d.desviacionPorcentual) >= tolerance
                );
                return this.buildEstimationDeviationWorkbook(deviations);
            }
        }

        return this.createGenericWorkbook(sheetName, headers, rows);
    }

    private createGenericWorkbook(sheetName: string, headers: { header: string; key: string; width: number }[], rows: any[]): ExcelJS.Workbook {
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet(sheetName);

        sheet.columns = headers;

        // Header Style
        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
        sheet.getRow(1).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: '4472C4' }
        };
        sheet.getRow(1).alignment = { horizontal: 'center' };

        // Add Rows
        rows.forEach(row => {
            sheet.addRow(row);
        });

        // Alternating row colors
        sheet.eachRow((row, rowNumber) => {
            if (rowNumber > 1 && rowNumber % 2 === 0) {
                row.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: 'F2F2F2' }
                };
            }
        });

        // Auto filter
        sheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: headers.length }
        };



        return workbook;
    }

    private buildObserverSummarySheet(workbook: ExcelJS.Workbook, sheetName: string, mareas: any[], tipoMarea: TipoMarea, options: any) {
        const sheet = workbook.addWorksheet(sheetName);

        const columns: Partial<ExcelJS.Column>[] = [
            { header: 'Observador', key: 'observador', width: 30 },
            { header: 'Pesquería', key: 'pesqueria', width: 25 },
            { header: 'Flota', key: 'flota', width: 20 },
            { header: 'Cantidad de mareas', key: 'mareas_count', width: 18 },
            { header: 'Cantidad etapas', key: 'etapas_count', width: 18 },
            { header: 'Cantidad total de días', key: 'total_dias', width: 20 },
            { header: 'Detalle mareas', key: 'detalle_mareas', width: 50 },
        ];

        sheet.columns = columns;

        // Estilo cabecera
        const headerRow = sheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }; // Azul Corporativo (Primary)

        // Autofiltro
        sheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: columns.length }
        };

        // Agrupación y preparación de datos
        const summaryMap = new Map<string, any>();
        const filteredMareas = mareas.filter(m => m.tipoMarea === tipoMarea);

        filteredMareas.forEach(m => {
            const rowData = this.calculateMareaRowData(m, options);
            const key = `${rowData.observador}|${rowData.pesqueria}|${rowData.flota}`;

            if (!summaryMap.has(key)) {
                summaryMap.set(key, {
                    observador: rowData.observador,
                    pesqueria: rowData.pesqueria,
                    flota: rowData.flota,
                    mareas_count: 0,
                    etapas_count: 0,
                    total_dias: 0,
                    mareas_list: [] as { nro: number, anio: number }[]
                });
            }

            const current = summaryMap.get(key)!;
            current.mareas_count += 1;
            current.etapas_count += m.etapas.length;
            current.total_dias += rowData.dias_calendario;
            current.mareas_list.push({ nro: m.nroMarea, anio: m.anioMarea });
        });

        // Convertir Map a Array y procesar detalles
        const rowsReport = Array.from(summaryMap.values()).map(item => {
            // Ordenar mareas cronológicamente
            item.mareas_list.sort((a, b) => {
                if (a.anio !== b.anio) return a.anio - b.anio;
                return a.nro - b.nro;
            });

            const detalle = item.mareas_list
                .map(ml => `${String(ml.nro).padStart(2, '0')}/${ml.anio}`)
                .join(' - ');

            return {
                ...item,
                detalle_mareas: detalle
            };
        });

        // Ordenar alfabéticamente por Observador, Pesquería, Flota
        rowsReport.sort((a, b) => {
            const obsCompare = a.observador.localeCompare(b.observador);
            if (obsCompare !== 0) return obsCompare;
            const pesqCompare = a.pesqueria.localeCompare(b.pesqueria);
            if (pesqCompare !== 0) return pesqCompare;
            return a.flota.localeCompare(b.flota);
        });

        // Agregar filas
        rowsReport.forEach(row => sheet.addRow(row));

        // Fila de Totales (Solo si hay datos)
        if (rowsReport.length > 0) {
            const totalRowNumber = rowsReport.length + 2;
            const totalRow = sheet.getRow(totalRowNumber);
            totalRow.getCell(1).value = 'TOTAL';
            // Columna D (4) es Cantidad Mareas, Columna E (5) es Cantidad Etapas, Columna F (6) es Cantidad Total de Días
            totalRow.getCell(4).value = { formula: `SUM(D2:D${totalRowNumber - 1})` };
            totalRow.getCell(5).value = { formula: `SUM(E2:E${totalRowNumber - 1})` };
            totalRow.getCell(6).value = { formula: `SUM(F2:F${totalRowNumber - 1})` };

            // Estilo unificado (de Resumen por Pesquería)
            const maxCol = columns.length;
            for (let c = 1; c <= maxCol; c++) {
                const cell = totalRow.getCell(c);
                cell.font = { bold: true };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'EFF6FF' } };
                cell.border = {
                    top: { style: 'thin' },
                    left: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    right: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    bottom: { style: 'thin', color: { argb: 'FFD4D4D4' } }
                };
            }
        }
    }

    private buildInstitucionalesSheet(workbook: ExcelJS.Workbook, mareas: any[], options: any) {
        const sheet = workbook.addWorksheet('Campañas Institucionales');
        const ciMareas = mareas.filter(m => m.tipoMarea === TipoMarea.CI);

        // Determinar max etapas
        let maxEtapas = 0;
        ciMareas.forEach(m => {
            if (m.etapas.length > maxEtapas) maxEtapas = m.etapas.length;
        });

        // Columnas Base
        const columns: Partial<ExcelJS.Column>[] = [
            { header: 'Buque', key: 'buque', width: 25 },
            { header: 'Pesquería', key: 'pesqueria', width: 25 },
            { header: 'Flota', key: 'flota', width: 20 },
            { header: 'Año', key: 'anio_marea', width: 10 },
            { header: 'Marea', key: 'nro_marea', width: 10 },
            { header: `Navegado en ${options.year}`, key: 'dias_calendario', width: 18 },
            { header: 'Navegado Total', key: 'dias_total', width: 18 },
            { header: 'Estado', key: 'estado_label', width: 20 },
        ];

        // Columnas Dinámicas para Etapas
        for (let i = 1; i <= maxEtapas; i++) {
            columns.push(
                { header: `Etapa ${i}: #`, key: `etapa_${i}_nro`, width: 12 },
                { header: `Etapa ${i}: Días`, key: `etapa_${i}_dias`, width: 12 }
            );
        }

        sheet.columns = columns;

        // Estilo cabecera
        const headerRow = sheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }; // Azul Corporativo (Primary)

        // Autofiltro
        sheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: columns.length }
        };

        // Ordenar CI cronológicamente (Año y Nro)
        const sortedCI = ciMareas.sort((a, b) => {
            if (a.anioMarea !== b.anioMarea) return a.anioMarea - b.anioMarea;
            return a.nroMarea - b.nroMarea;
        });

        // Datos
        sortedCI.forEach(m => {
            const rowData = this.calculateMareaRowData(m, options);
            sheet.addRow({
                ...rowData,
                estado_label: this.reconstructStateAtDate(m) === MareaEstado.EN_EJECUCION ? 'En ejecución' : 'Finalizada'
            });
        });

        // Fila de Totales (Solo si hay datos)
        if (ciMareas.length > 0) {
            const totalRowNumber = ciMareas.length + 2;
            const totalRow = sheet.getRow(totalRowNumber);
            totalRow.getCell(1).value = 'TOTAL';
            // Columna F (6) es Navegado Periodo, Columna G (7) es Navegado Total
            totalRow.getCell(6).value = { formula: `SUM(F2:F${totalRowNumber - 1})` };
            totalRow.getCell(7).value = { formula: `SUM(G2:G${totalRowNumber - 1})` };

            // Estilo unificado
            const maxCol = columns.length;
            for (let c = 1; c <= maxCol; c++) {
                const cell = totalRow.getCell(c);
                cell.font = { bold: true };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'EFF6FF' } };
                cell.border = {
                    top: { style: 'thin' },
                    left: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    right: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    bottom: { style: 'thin', color: { argb: 'FFD4D4D4' } }
                };
            }
        }
    }

    private async getWorkforceExportWorkbook(filterValue?: string): Promise<ExcelJS.Workbook> {
        // 1. Obtener datos unificados desde MareasService (Misma fuente que el Dashboard)
        const workforce = await this.mareasService.getWorkforceStatus();

        // Filtrado dinámico de técnicos usando el parámetro filterValue existente
        // El frontend enviará 'ONLY_OBSERVERS' si el filtro de técnicos está desactivado
        if (filterValue === 'ONLY_OBSERVERS') {
            workforce.listNavegando = workforce.listNavegando.filter(obs => obs.tipoObservador !== 'TECNICO');
            workforce.listDescanso = workforce.listDescanso.filter(obs => obs.tipoObservador !== 'TECNICO');
            workforce.listDisponibles = workforce.listDisponibles.filter(obs => obs.tipoObservador !== 'TECNICO');
            workforce.listImpedidos = workforce.listImpedidos.filter(obs => obs.tipoObservador !== 'TECNICO');
        }

        // 2. Aplanar las listas para el reporte Excel
        // Combinamos las listas y asignamos etiquetas/órdenes específicos
        const rawData = [
            ...workforce.listNavegando.map(item => ({ ...item, status: 'NAVEGANDO', statusLabel: 'Navegando', order: 1 })),
            ...workforce.listDescanso.map(item => ({ ...item, status: 'DESCANSO', statusLabel: 'En Descanso', order: 2 })),
            ...workforce.listDisponibles.map(item => ({ ...item, status: 'DISPONIBLE', statusLabel: 'Disponible', order: 3 })),
            ...workforce.listImpedidos.map(item => ({ ...item, status: 'IMPEDIDO', statusLabel: 'Impedidos', order: 4, days: 0 as number }))
        ];

        // 3. Jerarquía interna: Titular Masc (1) > Femenino (2) > Eventual Masc (3)
        const getInternalOrder = (item: any) => {
            if (item.sexo === Sexo.Femenino) return 2;
            if (item.eventual === true) return 3;
            return 1;
        };

        // 4. Ordenar: Por estado (order) y luego por jerarquía interna, finalmente por nombre
        rawData.sort((a, b) => {
            if (a.order !== b.order) return a.order - b.order;
            const orderA = getInternalOrder(a);
            const orderB = getInternalOrder(b);
            if (orderA !== orderB) return orderA - orderB;
            return a.name.localeCompare(b.name);
        });

        // 5. Crear Excel
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Dotación de Personal');

        sheet.columns = [
            { header: 'ESTADO', key: 'statusLabel', width: 15 },
            { header: 'CONDICIÓN', key: 'condicion', width: 15 },
            { header: 'APELLIDO Y NOMBRE', key: 'name', width: 35 },
            { header: 'TIPO', key: 'tipoObservador', width: 15 },
            { header: 'CONTRATO', key: 'tipoContrato', width: 15 },
            { header: 'DÍAS NAVEGADOS', key: 'daysNav', width: 18 },
            { header: 'DÍAS INACTIVO', key: 'daysInact', width: 15 },
            { header: 'BUQUE', key: 'vessel', width: 25 },
            { header: 'MAREA', key: 'mareaCode', width: 15 },
            { header: 'PESQUERÍA', key: 'fishery', width: 25 },
            { header: 'SEXO', key: 'sexo', width: 12 },
            { header: 'OBSERVACIONES', key: 'observaciones', width: 40 },
        ];

        // Estilos de Cabecera (Deep Ocean / Professional Clean Style)
        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
        sheet.getRow(1).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: '1E293B' },
        };

        // 5. Agregar Filas con lógica de estilos
        rawData.forEach((item) => {
            const isNav = item.status === 'NAVEGANDO';
            const isDry = item.status === 'DESCANSO' || item.status === 'DISPONIBLE'; // Sin impedidos

            // Determinar texto condensado de condición
            const condiciones: string[] = [];
            if ((item as any).tieneDesignacionActiva) condiciones.push('Designado/a');
            if ((item as any).eventual) condiciones.push('Eventual');
            if ((item as any).sexo === Sexo.Femenino) condiciones.push('Mujer');

            const row = sheet.addRow({
                statusLabel: item.statusLabel,
                condicion: condiciones.join(' + '),
                name: item.name,
                tipoObservador: item.tipoObservador,
                tipoContrato: (item as any).tipoContrato || '',
                daysNav: isNav ? item.days : '',
                daysInact: isDry ? item.days : '',
                vessel: (item as any).vessel || (item as any).vesselName || '',
                mareaCode: (item as any).mareaCode || '',
                fishery: (item as any).fishery || '',
                sexo: (item as any).sexo || '',
                observaciones: item.observaciones || '',
            });

            // Estilos de celda de estado
            const statusCell = row.getCell(1);
            let statusColor = 'F1F5F9'; // Default Gray
            if (item.status === 'NAVEGANDO') statusColor = 'E0F2FE'; // Celeste (Cian suave)
            if (item.status === 'DESCANSO') statusColor = 'F0FDF4';   // Verde menta suave
            if (item.status === 'DISPONIBLE') statusColor = 'DCFCE7'; // Verde esmeralda suave
            if (item.status === 'IMPEDIDO') statusColor = 'FECACA';   // Rojo más intenso (Red 200)

            statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusColor } };
            statusCell.font = { bold: true };

            // Resaltar observadores con impedimento (fila completa en rojo muy tenue)
            if (item.status === 'IMPEDIDO') {
                row.eachCell((cell) => {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEF2F2' } };
                });
            }

            // Resaltar DESIGNADOS (Toda la fila en cian suave si ya tienen buque/marea pero no están navegando)
            if ((item as any).tieneDesignacionActiva && item.status !== 'NAVEGANDO') {
                row.eachCell((cell) => {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E0F2FE' } };
                });
                statusCell.font = { bold: true, italic: true };
            }

            // Coloreado por género (Femenino: rosa tenue) o condición (Eventual: gris tenue)
            if ((item as any).sexo === Sexo.Femenino) {
                row.eachCell((cell, colNumber) => {
                    // No sobreescribir la columna de estado si ya tiene color específico
                    if (colNumber > 1) {
                        // Solo pintar si no tiene ya un color de impedimento/designado
                        if (cell.fill?.type !== 'pattern') {
                            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FDF2F8' } };
                        }
                    }
                });
            } else if ((item as any).eventual === true) {
                row.eachCell((cell, colNumber) => {
                    if (colNumber > 1) {
                        if (cell.fill?.type !== 'pattern') {
                            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F1F5F9' } };
                        }
                    }
                });
            }

            // Estilo por género o condición aplicado anteriormente
        });

        // 6. Configuración final de la hoja - Rango completo para que funcione el filtro
        sheet.autoFilter = `A1:L${sheet.rowCount}`;

        // Bordes suaves
        sheet.eachRow((row) => {
            row.eachCell((cell) => {
                cell.border = {
                    top: { style: 'thin', color: { argb: 'E2E8F0' } },
                    left: { style: 'thin', color: { argb: 'E2E8F0' } },
                    bottom: { style: 'thin', color: { argb: 'E2E8F0' } },
                    right: { style: 'thin', color: { argb: 'E2E8F0' } }
                };
            });
        });

        // Inmovilizar cabecera
        sheet.views = [
            { state: 'frozen', xSplit: 0, ySplit: 1 }
        ];

        return workbook;
    }

    private async getAuditExportWorkbook(
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod = false,
        includeCampaigns = true,
        startDate?: string,
        endDate?: string,
        protocolizationStartDate?: string,
        protocolizationEndDate?: string,
        snapshotDate?: Date,
        includeAnnualAnnex?: boolean
    ): Promise<ExcelJS.Workbook> {
        const periodStart = startDate ? new Date(startDate) : new Date(Date.UTC(year, 0, 1));
        periodStart.setUTCHours(0, 0, 0, 0);

        const snapEnd = snapshotDate ? new Date(snapshotDate) : (endDate ? new Date(endDate) : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)));
        snapEnd.setUTCHours(23, 59, 59, 999);

        // NUNCA proyectar al futuro: Si el snapEnd calculado es mayor a la fecha actual,
        // lo limitamos a "hoy" para no inventar días navegados futuros en mareas en ejecución.
        const now = new Date();
        if (snapEnd > now) {
            snapEnd.setTime(now.getTime());
        }

        // Si se proveen fechas de inicio y fin, estamos consultando un período específico (ej. trimestre)
        // Por ende, forzamos el modo CALENDAR para que las métricas de esfuerzo (días) no se desborden históricamente.
        const effectiveMode = (startDate && endDate) ? 'CALENDAR' : mode;

        // 1. Obtener datos base
        const stats = await this.getDashboardStats(
            year, effectiveMode, includeNonProtocolized, includeProtocolizedOutOfPeriod, 'OBSERVER', includeCampaigns, startDate, endDate, protocolizationStartDate, protocolizationEndDate,
            snapEnd
        );

        // 2. Obtener dotación activa (observadores no eliminados, activos y disponibles) - Alineado con informe Word
        const allActiveObservers = await this.prisma.observador.findMany({
            where: {
                activo: true,
                disponible: true,
                conImpedimento: false,
                tipoObservador: 'OBSERVADOR',
            },
            select: { id: true, nombre: true, apellido: true }
        });
        const dotacionActiva = allActiveObservers.length;

        // 3. Obtener todos los observadores que navegaron en el período (independientemente de su tipo actual para paridad con lo navegado)
        const observerIds = stats.observers.map((o: any) => o.id);
        const observerIdsSet = new Set(observerIds);
        const obsCientificosQueNavegaron = stats.observers.length; // Usamos el total de los que efectivamente navegaron en el período

        // Obtener mapa de tipos para desgloses posteriores (opcional pero útil)
        const observersData = await this.prisma.observador.findMany({
            where: { id: { in: observerIds } },
            select: { id: true, tipoObservador: true }
        });
        const observerTypeMap = new Map(observersData.map(o => [o.id, o.tipoObservador]));

        // Computar observadores sin actividad (aquellos de la dotación real 44 que no navegaron)
        const observadoresSinActividad = allActiveObservers
            .filter(o => !observerIdsSet.has(o.id))
            .map(o => ({ id: o.id, name: `${o.apellido}, ${o.nombre}` }));

        // Obtener marea distribution (para intervalos y etapas)
        const mareas = await this.getMareaDistribution(
            year, effectiveMode, includeNonProtocolized, includeProtocolizedOutOfPeriod, includeCampaigns, startDate, endDate, protocolizationStartDate, protocolizationEndDate,
            snapEnd
        );

        // Obtener detalle de mareas para paridad exacta con el dashboard
        const detailItems = await this.getDashboardStatsDetail(
            year, effectiveMode, includeNonProtocolized, includeProtocolizedOutOfPeriod, null, '', 'OBSERVER', includeCampaigns, startDate, endDate, protocolizationStartDate, protocolizationEndDate,
            snapEnd
        );

        // 5. Obtener datos adicionales para nuevas hojas (en paralelo)
        const [secondaryStats, specialCases, protocolizationTimeline, fisheryOrdering] = await Promise.all([
            this.getSecondaryObserverStats(year, startDate, endDate, snapEnd),
            this.getAuditSpecialCases(year, startDate, endDate, includeCampaigns, snapEnd),
            this.getProtocolizationTimeline(year, startDate, endDate, snapEnd, includeCampaigns),
            this.prisma.pesqueria.findMany({
                where: { activo: true },
                select: { nombre: true, orden: true }
            }),
        ]);

        const fisheryOrderMap = new Map<string, number>(
            fisheryOrdering.map(f => [f.nombre, f.orden ?? 999])
        );

        // Computar breakdown Observadores vs Técnicos para tabla de Personal
        const emptyBreakdownSlice = () => ({
            dias: 0,
            mareasFinalizadas: 0,
            mareasEnEjecucion: 0,
            canceladas: 0,
            desestimadas: 0,
            esperandoEntrega: 0,
            pendientesDeInforme: 0,
            delegadasExternas: 0,
            listasParaEnvio: 0,
            esperandoProtocolizacion: 0,
            informesDeMarea: 0,
            informesProtocolizados: 0
        });
        const breakdown: import('./interfaces/dashboard.interface').PersonalBreakdown = {
            observadores: emptyBreakdownSlice(),
            tecnicos: emptyBreakdownSlice(),
        };

        const informeStates = new Set([MareaEstado.PARA_PROTOCOLIZAR, MareaEstado.ESPERANDO_PROTOCOLIZACION, MareaEstado.PROTOCOLIZADA]);

        // Días desde stats.observers (ya agrupados por observador)
        stats.observers.forEach((obs: any) => {
            const tipo = observerTypeMap.get(obs.id);
            obs.tipoObservador = tipo; // Adjuntar tipo para uso en buildAuditPersonalSheet
            const target = tipo === 'OBSERVADOR' ? breakdown.observadores : breakdown.tecnicos;
            target.dias += obs.days;
        });

        // Procesar estados desde specialCases para paridad total con la hoja de Casos Especiales
        const processSpecialCaseList = (list: any[], key: keyof import('./interfaces/dashboard.interface').PersonalTypeBreakdown) => {
            list.forEach(m => {
                const target = m.tipoObservador === 'OBSERVADOR' ? breakdown.observadores : breakdown.tecnicos;
                (target[key] as number)++;
            });
        };

        processSpecialCaseList(specialCases.canceladas, 'canceladas');
        processSpecialCaseList(specialCases.desestimadas, 'desestimadas');
        // Nota: Entrega, Delegadas y Pendientes se recalculan en la cascada para el período

        // REINICIAR contadores de cascada para que sean puros del período
        // Estos campos se poblarán exclusivamente en el bucle finalizadasDelPeriodo.forEach
        breakdown.observadores.mareasFinalizadas = 0;
        breakdown.observadores.listasParaEnvio = 0;
        breakdown.observadores.esperandoProtocolizacion = 0;
        breakdown.observadores.informesProtocolizados = 0;
        breakdown.observadores.pendientesDeInforme = 0;
        breakdown.observadores.esperandoEntrega = 0;
        breakdown.observadores.delegadasExternas = 0;

        breakdown.tecnicos.mareasFinalizadas = 0;
        breakdown.tecnicos.listasParaEnvio = 0;
        breakdown.tecnicos.esperandoProtocolizacion = 0;
        breakdown.tecnicos.informesProtocolizados = 0;
        breakdown.tecnicos.pendientesDeInforme = 0;
        breakdown.tecnicos.esperandoEntrega = 0;
        breakdown.tecnicos.delegadasExternas = 0;

        // --- LÓGICA DE MOVIMIENTOS HISTÓRICOS PARA SNAPSHOT ---
        // Identificar IDs de mareas para consulta de movimientos
        const mareaIdsDelPeriodo = detailItems.filter(item => item.estado === 'Finalizada').map(item => item.id);

        // Obtener la última transición de estado para cada marea antes del corte
        const movsAlCorte = await this.prisma.mareaMovimiento.findMany({
            where: {
                mareaId: { in: mareaIdsDelPeriodo },
                fechaHora: { lte: snapEnd },
                estadoHastaId: { not: null }
            },
            orderBy: [
                { mareaId: 'asc' },
                { fechaHora: 'desc' }
            ],
            include: { estadoHasta: true }
        });

        // Crear mapa del último estado al momento del snapshot
        const lastStateMap = new Map<string, string>();
        const processedMareas = new Set<string>();
        for (const mov of movsAlCorte) {
            if (!processedMareas.has(mov.mareaId)) {
                lastStateMap.set(mov.mareaId, mov.estadoHasta.codigo);
                processedMareas.add(mov.mareaId);
            }
        }

        // --- LÓGICA DE CASCADA DE AUDITORÍA ---
        // Universo 1: Mareas finalizadas (arribadas) en el período
        const finalizadasDelPeriodo = detailItems.filter(item => item.estado === 'Finalizada');

        finalizadasDelPeriodo.forEach(item => {
            if (!item.observadorId) return;
            const target = observerTypeMap.get(item.observadorId) === 'OBSERVADOR' ? breakdown.observadores : breakdown.tecnicos;

            // 1. Base: Finalizadas
            target.mareasFinalizadas++;

            // Normalizar fechas para comparación (usando mismo criterio que getProtocolizationTimeline)
            const fEnvio = item.fechaEnvioProtocolizacion ? new Date(item.fechaEnvioProtocolizacion) : null;
            const fProt = item.fechaProtocolizacion ? new Date(item.fechaProtocolizacion) : null;

            // 2. Etapa 1: Enviadas a DNI (Hito máximo externo)
            // Criterio: Fecha de envío dentro del período auditado
            if (fEnvio && fEnvio >= periodStart && fEnvio <= snapEnd) {
                target.listasParaEnvio++; // Balde 1: Enviadas

                // Sub-conteo: Protocolizadas (dentro de las enviadas en el período)
                if (fProt && fProt >= periodStart && fProt <= snapEnd) {
                    target.informesProtocolizados++;
                }
            } else {
                // Etapa Intermedia: Si NO fue enviada, evaluamos su estado al snapshot
                const stateAtSnapshot = lastStateMap.get(item.id);

                if (stateAtSnapshot === MareaEstado.PARA_PROTOCOLIZAR) {
                    target.esperandoProtocolizacion++; // Balde 2: Listas para envío
                } else if (stateAtSnapshot === MareaEstado.ESPERANDO_ENTREGA) {
                    target.esperandoEntrega++; // Bloqueo externo
                } else if (stateAtSnapshot === MareaEstado.DELEGADA_EXTERNA) {
                    target.delegadasExternas++; // Bloqueo externo
                } else {
                    // Balde 3: Remanente absoluto (Pendiente de informe puro)
                    target.pendientesDeInforme++;
                }
            }

        });

        // Informes de marea y otros estados desde detailItems
        detailItems.forEach(item => {
            if (!item.observadorId) return;
            const target = observerTypeMap.get(item.observadorId) === 'OBSERVADOR' ? breakdown.observadores : breakdown.tecnicos;

            if (informeStates.has(item.estadoActual as any)) target.informesDeMarea++;

            // Mareas en ejecución (No son parte de la cascada de cierre)
            if (item.estado !== 'Finalizada') {
                target.mareasEnEjecucion++;
            }
        });

        const workbook = new ExcelJS.Workbook();

        // Hoja 1: Estadísticas de Personal
        this.buildAuditPersonalSheet(workbook, stats, dotacionActiva, obsCientificosQueNavegaron, secondaryStats, breakdown, observadoresSinActividad);

        // Hoja 2: Estadísticas de Navegación
        this.buildAuditNavegacionSheet(workbook, mareas, detailItems, year, effectiveMode, endDate);

        // Hoja 3: Estadísticas por Pesquería
        this.buildAuditPesqueriaSheet(workbook, mareas, detailItems, year, effectiveMode, fisheryOrderMap, endDate);

        // Hoja 4: Mareas según Estado
        this.buildAuditCasosEspecialesSheet(workbook, specialCases);

        // TODO: Re-habilitar una vez que la definición de la hoja de Protocolización esté finalizada por el usuario.
        // Hoja 5: Protocolización (DESHABILITADA PROVISORIAMENTE)
        // this.buildAuditProtocolizacionSheet(workbook, protocolizationTimeline);

        if (includeAnnualAnnex && startDate && endDate) {
            await this.buildAuditAnnexSheet(workbook, year, effectiveMode, includeNonProtocolized, includeProtocolizedOutOfPeriod, includeCampaigns, startDate, endDate, protocolizationStartDate, protocolizationEndDate, snapEnd, fisheryOrderMap);
        }

        return workbook;
    }

    private buildAuditPersonalSheet(
        workbook: ExcelJS.Workbook,
        stats: any,
        dotacionActiva: number,
        obsCientificosQueNavegaron: number,
        secondaryStats: import('./interfaces/dashboard.interface').ObserverSecondaryStats[],
        breakdown: import('./interfaces/dashboard.interface').PersonalBreakdown,
        observadoresSinActividad: { id: string, name: string }[]
    ) {
        const sheet = workbook.addWorksheet('Personal');
        const secondaryMap = new Map(secondaryStats.map(s => [s.observadorId, s.etapasComoSecundario]));

        // Título
        sheet.mergeCells('A1', 'I1');
        const titleCell = sheet.getCell('A1');
        titleCell.value = 'Estadísticas de Personal';
        titleCell.font = { bold: true, size: 16 };
        titleCell.alignment = { horizontal: 'center' };

        // TABLA 1: KPIs DE AUDITORÍA (IZQUIERDA: A-C)
        const startRowKPITitle = 3;
        sheet.mergeCells(startRowKPITitle, 1, startRowKPITitle, 3);
        const kTitle = sheet.getCell(startRowKPITitle, 1);
        kTitle.value = 'Resumen general';
        kTitle.font = { bold: true, size: 12 };
        kTitle.alignment = { horizontal: 'left' };

        const startRowKPI = 4;
        const headersKPI = ['Indicador', 'Valor', 'Metraje'];
        headersKPI.forEach((h, i) => {
            const cell = sheet.getCell(startRowKPI, i + 1);
            cell.value = h;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };
        });

        const totalMareasGlobal = stats.totalMareas;

        // El KPI científico usa solo los observadores (excluye técnicos)
        // Pero la tabla de ranking (Tabla 2) muestra a todos los que navegaron.
        const dotacionRef = obsCientificosQueNavegaron + (observadoresSinActividad?.length || 0);

        // Cobertura alineada con Word: % de la dotación que efectivamente navegó
        const cobertura = dotacionRef > 0 ? (obsCientificosQueNavegaron / dotacionRef) : 0;

        const kpis = [
            { label: 'Dotación Activa (Actual)', val: dotacionActiva, met: 'Obs. Activos' },
            { label: 'Observadores que navegaron', val: obsCientificosQueNavegaron, met: 'Personal' },
            { label: 'Dotación de Referencia', val: dotacionRef, met: 'Mix' },
            { label: 'Total de Mareas', val: totalMareasGlobal, met: 'Mareas' },
            { label: '% Cobertura Dotación', val: (cobertura * 100).toFixed(1) + '%', met: 'Ratio' },
            { label: 'Promedio Mareas/Obs', val: (totalMareasGlobal / (obsCientificosQueNavegaron || 1)).toFixed(2), met: 'Productividad' }
        ];

        kpis.forEach((kpi, index) => {
            const row = startRowKPI + 1 + index;
            sheet.getCell(row, 1).value = kpi.label;
            sheet.getCell(row, 2).value = kpi.val;
            sheet.getCell(row, 3).value = kpi.met;
            sheet.getCell(row, 1).font = { bold: true };
            sheet.getCell(row, 2).alignment = { horizontal: 'center' };
            sheet.getCell(row, 3).alignment = { horizontal: 'center' };
        });

        // TABLA 3: INDICADORES DE ESTADO (UNIFICADA)
        const startRowBreakdown = startRowKPI + kpis.length + 3;
        sheet.mergeCells(startRowBreakdown, 1, startRowBreakdown, 3);
        const bTitle = sheet.getCell(startRowBreakdown, 1);
        bTitle.value = 'Indicadores de estado';
        bTitle.font = { bold: true, size: 12 };
        bTitle.alignment = { horizontal: 'left' };

        const headerRowBreakdown = startRowBreakdown + 1;
        const bHeaders = ['Estado', 'Observadores', 'Técnicos'];
        bHeaders.forEach((h, i) => {
            const cell = sheet.getCell(headerRowBreakdown, i + 1);
            cell.value = h;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };
        });

        const { observadores: obs, tecnicos: tec } = breakdown;
        const breakdownRows = [
            ['Días navegados', obs.dias, tec.dias],
            ['Mareas finalizadas (Período)', obs.mareasFinalizadas, tec.mareasFinalizadas],
            ['  ↳ Pendientes de informe', obs.pendientesDeInforme, tec.pendientesDeInforme],
            ['  ↳ Esperando entrega obs.', obs.esperandoEntrega, tec.esperandoEntrega],
            ['  ↳ Delegadas externas', obs.delegadasExternas, tec.delegadasExternas],
            ['  ↳ Listas para envío a DNI', obs.esperandoProtocolizacion, tec.esperandoProtocolizacion],
            ['  ↳ Enviadas a DNI', obs.listasParaEnvio, tec.listasParaEnvio],
            ['Protocolizadas', obs.informesProtocolizados, tec.informesProtocolizados],
            ['Mareas en ejecución', obs.mareasEnEjecucion, tec.mareasEnEjecucion],
            ['Mareas canceladas', obs.canceladas, tec.canceladas],
            ['Desestimadas', obs.desestimadas, tec.desestimadas]
        ];

        breakdownRows.forEach((r, index) => {
            const row = headerRowBreakdown + 1 + index;
            sheet.getCell(row, 1).value = r[0];
            sheet.getCell(row, 2).value = r[1];
            sheet.getCell(row, 3).value = r[2];

            // Estilo (Sin negritas según pedido del usuario)
            sheet.getCell(row, 1).font = { bold: false };

            sheet.getCell(row, 2).alignment = { horizontal: 'center' };
            sheet.getCell(row, 3).alignment = { horizontal: 'center' };
        });

        // TABLA 2: RANKING DE PERSONAL (DERECHA: E-I)
        const colOffsetRanking = 5; // Columna E
        const headersRanking = ['Pos', 'Apellido y Nombre', 'Mareas', 'Días Navegados'];
        const groupConfigs = [
            { title: 'Ranking Observadores', data: stats.observers.filter((o: any) => o.tipoObservador === 'OBSERVADOR') },
            { title: 'Ranking Técnicos', data: stats.observers.filter((o: any) => o.tipoObservador === 'TECNICO') }
        ];

        let currentRankingRow = 3;

        groupConfigs.forEach(group => {
            if (group.data.length === 0) return;

            // Título de la tabla de ranking
            sheet.mergeCells(currentRankingRow, colOffsetRanking, currentRankingRow, colOffsetRanking + 3);
            const gTitle = sheet.getCell(currentRankingRow, colOffsetRanking);
            gTitle.value = group.title;
            gTitle.font = { bold: true, size: 12 };
            gTitle.alignment = { horizontal: 'left' };
            currentRankingRow++;

            // Cabeceras
            headersRanking.forEach((h, i) => {
                const cell = sheet.getCell(currentRankingRow, colOffsetRanking + i);
                cell.value = h;
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                cell.alignment = { horizontal: 'center' };
            });
            currentRankingRow++;

            let gMareas = 0;
            let gDias = 0;

            group.data.forEach((obs: any, index: number) => {
                sheet.getCell(currentRankingRow, colOffsetRanking).value = index + 1;
                sheet.getCell(currentRankingRow, colOffsetRanking + 1).value = obs.name;
                sheet.getCell(currentRankingRow, colOffsetRanking + 2).value = obs.mareas;
                sheet.getCell(currentRankingRow, colOffsetRanking + 3).value = obs.days;

                gMareas += obs.mareas;
                gDias += obs.days;

                // Formato
                sheet.getCell(currentRankingRow, colOffsetRanking).alignment = { horizontal: 'center' };
                sheet.getCell(currentRankingRow, colOffsetRanking + 2).alignment = { horizontal: 'center' };
                sheet.getCell(currentRankingRow, colOffsetRanking + 3).alignment = { horizontal: 'center' };

                currentRankingRow++;
            });

            // Fila de TOTAL para este grupo
            const totalRow = currentRankingRow;
            const rankingDataStartRow = totalRow - group.data.length;
            sheet.getCell(totalRow, colOffsetRanking).value = 'TOTAL';
            sheet.getCell(totalRow, colOffsetRanking).font = { bold: true };

            const colMareas = colOffsetRanking + 2;
            const colDias = colOffsetRanking + 3;

            sheet.getCell(totalRow, colMareas).value = { formula: `SUM(${sheet.getColumn(colMareas).letter}${rankingDataStartRow}:${sheet.getColumn(colMareas).letter}${totalRow - 1})` };
            sheet.getCell(totalRow, colMareas).font = { bold: true };

            sheet.getCell(totalRow, colDias).value = { formula: `SUM(${sheet.getColumn(colDias).letter}${rankingDataStartRow}:${sheet.getColumn(colDias).letter}${totalRow - 1})` };
            sheet.getCell(totalRow, colDias).font = { bold: true };

            sheet.getCell(totalRow, colMareas).alignment = { horizontal: 'center' };
            sheet.getCell(totalRow, colDias).alignment = { horizontal: 'center' };
            // Aplicar fondo gris y borde superior a las celdas de la tabla
            for (let i = 0; i < 4; i++) {
                const cell = sheet.getCell(totalRow, colOffsetRanking + i);
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
                cell.border = { top: { style: 'thin' } };
            }

            currentRankingRow += 2; // Espacio entre tablas (o nota aclaratoria al final)
        });

        // La nota aclaratoria se posiciona relativa al final de las tablas de ranking
        const finalRankingRow = currentRankingRow;

        // Nota aclaratoria
        const noteRow = finalRankingRow;
        sheet.mergeCells(`A${noteRow}`, `I${noteRow}`);
        const noteCell = sheet.getCell(noteRow, 1);
        noteCell.value = 'Nota: La información de esta hoja incluye a todo el personal que haya registrado navegación en el período consultado, incluso aquellos que actualmente no pertenecen al plantel activo.';
        noteCell.font = { italic: true, size: 10, color: { argb: 'FF475569' } };
        noteCell.alignment = { horizontal: 'left' };

        // Ajustar anchos
        sheet.getColumn(1).width = 30;
        sheet.getColumn(2).width = 15;
        sheet.getColumn(3).width = 15;
        sheet.getColumn(4).width = 5; // Columna en blanco
        sheet.getColumn(5).width = 5;
        sheet.getColumn(6).width = 30;
        sheet.getColumn(7).width = 12;
        sheet.getColumn(8).width = 15;
        sheet.getColumn(9).width = 14;



        // TABLA 4: OBSERVADORES SIN ACTIVIDAD (debajo de Breakdown)
        if (observadoresSinActividad.length > 0) {
            const startRowSinActividad = headerRowBreakdown + breakdownRows.length + 3;
            sheet.mergeCells(startRowSinActividad, 1, startRowSinActividad, 3);
            const saTitle = sheet.getCell(startRowSinActividad, 1);
            saTitle.value = 'Observadores sin actividad en el período';
            saTitle.font = { bold: true, size: 12 };
            saTitle.alignment = { horizontal: 'left' };

            const saHeaderRow = startRowSinActividad + 1;
            sheet.mergeCells(saHeaderRow, 1, saHeaderRow, 3);
            const cell = sheet.getCell(saHeaderRow, 1);
            cell.value = 'Apellido y Nombre';
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };

            observadoresSinActividad.forEach((obs, idx) => {
                const row = saHeaderRow + 1 + idx;
                sheet.mergeCells(row, 1, row, 3);
                const nameCell = sheet.getCell(row, 1);
                nameCell.value = obs.name;
                nameCell.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
            });
        }
    }

    private buildAuditNavegacionSheet(workbook: ExcelJS.Workbook, mareasDistribucion: any[], detailItems: any[], year: number, mode: 'CALENDAR' | 'TOTAL', endDate?: string) {
        const sheet = workbook.addWorksheet('Navegación');

        // Título
        sheet.mergeCells('A1', 'P1');
        const titleCell = sheet.getCell('A1');
        titleCell.value = `Estadísticas de Navegación - Período ${year}`;
        titleCell.font = { bold: true, size: 16 };
        titleCell.alignment = { horizontal: 'center' };

        const headers = ['Marea', 'Tipo', 'Buque', 'Flota', 'Pesquería', 'Inicio', 'Fin', 'Zarpada', 'Arribo', 'Días', 'Etapas', 'Estado', 'Enviado DNI', 'Protocolización', 'Fecha Protoc.', 'Observaciones'];
        headers.forEach((h, i) => {
            const cell = sheet.getCell(3, i + 1);
            cell.value = h;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };
        });

        // Mapa de etapas (mismo criterio que el frontend)
        const etapasPorMarea = new Map<string, number>();
        mareasDistribucion.forEach(item => {
            const key = item.id_marea;
            const current = etapasPorMarea.get(key) || 0;
            etapasPorMarea.set(key, Math.max(current, item.nroEtapa || 0));
        });

        const limitDateStr = endDate ? endDate : `${year}-12-31`;
        const limitDate = new Date(limitDateStr + 'T23:59:59.999Z');

        // Usar detailItems como base (paridad total con la tabla de navegación web)
        const listMareas = detailItems.map(item => {
            const estadoAuditoria = item.estado; // 'En ejecución' o 'Finalizada' ya resuelto por el snapshot

            let fechaMax = item.fechaFin ? new Date(item.fechaFin) : null;
            let fechaArribo = item.fechaArribo ? new Date(item.fechaArribo) : null;

            // Corrección: Si está en ejecución y la fecha fin/arribo escapa al rango, la ocultamos
            if (estadoAuditoria === 'En ejecución') {
                const finStr = item.fechaFin ? new Date(item.fechaFin).toISOString().substring(0, 10) : null;
                const arriboStr = item.fechaArribo ? new Date(item.fechaArribo).toISOString().substring(0, 10) : null;
                const limit = limitDateStr.substring(0, 10);

                if (finStr && finStr > limit) fechaMax = null;
                if (arriboStr && arriboStr > limit) fechaArribo = null;
            }

            return {
                id: item.id_marea,
                tipo: item.id_marea.split('-')[0],
                buque: item.buque,
                flota: item.flota,
                pesqueria: item.pesqueria,
                fechaMin: item.fechaInicio ? new Date(item.fechaInicio) : null,
                fechaMax: fechaMax,
                fechaZarpada: item.fechaZarpada ? new Date(item.fechaZarpada) : null,
                fechaArribo: fechaArribo,
                esDelegada: item.estadoActual === 'DELEGADA_EXTERNA',
                fechaDerivacion: item.fechaDerivacion ? new Date(item.fechaDerivacion) : null,
                fechaEnvioProtocolizacion: item.fechaEnvioProtocolizacion ? new Date(item.fechaEnvioProtocolizacion) : null,
                nroProtocolizacion: item.nroProtocolizacion ?? null,
                anioProtocolizacion: item.anioProtocolizacion ?? null,
                fechaProtocolizacion: item.fechaProtocolizacion ? new Date(item.fechaProtocolizacion) : null,
                etapas: etapasPorMarea.get(item.id_marea) || 1, // Fallback a 1 como en el frontend
                dias: mode === 'CALENDAR' ? item.diasCalendario : item.diasTotales,
                estado: estadoAuditoria
            };
        });

        // Custom Sorting (Tipo DESC, Año ASC, Nro ASC) - Mismo que en Frontend
        listMareas.sort((a, b) => {
            const regex = /^([A-Z]+)-(\d+)-(\d+)$/;
            const matchA = a.id.match(regex);
            const matchB = b.id.match(regex);

            if (matchA && matchB) {
                const [, typeA, numA, yearA] = matchA;
                const [, typeB, numB, yearB] = matchB;

                if (typeA !== typeB) return typeB.localeCompare(typeA);
                if (yearA !== yearB) return yearA.localeCompare(yearB);
                return parseInt(numA) - parseInt(numB);
            }
            return a.id.localeCompare(b.id);
        });

        let currentRow = 4;
        let totalDias = 0;
        let totalEtapas = 0;

        const formatUTCDate = (d: Date): string =>
            `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;

        listMareas.forEach(m => {
            sheet.getCell(currentRow, 1).value = m.id;
            sheet.getCell(currentRow, 2).value = m.tipo;
            sheet.getCell(currentRow, 3).value = m.buque;
            sheet.getCell(currentRow, 4).value = m.flota;
            sheet.getCell(currentRow, 5).value = m.pesqueria;
            sheet.getCell(currentRow, 6).value = m.fechaMin;
            sheet.getCell(currentRow, 7).value = m.fechaMax;
            sheet.getCell(currentRow, 8).value = m.fechaZarpada;
            sheet.getCell(currentRow, 9).value = m.fechaArribo;
            sheet.getCell(currentRow, 10).value = m.dias;
            sheet.getCell(currentRow, 11).value = m.etapas;
            sheet.getCell(currentRow, 12).value = m.estado;
            sheet.getCell(currentRow, 13).value = m.fechaEnvioProtocolizacion;
            sheet.getCell(currentRow, 14).value = (m.nroProtocolizacion && m.anioProtocolizacion)
                ? `${m.nroProtocolizacion}/${m.anioProtocolizacion}`
                : null;
            sheet.getCell(currentRow, 15).value = m.fechaProtocolizacion;

            sheet.getCell(currentRow, 6).numFmt = 'dd/mm/yyyy';
            sheet.getCell(currentRow, 7).numFmt = 'dd/mm/yyyy';
            sheet.getCell(currentRow, 8).numFmt = 'dd/mm/yyyy';
            sheet.getCell(currentRow, 9).numFmt = 'dd/mm/yyyy';
            sheet.getCell(currentRow, 10).alignment = { horizontal: 'center' };
            sheet.getCell(currentRow, 11).alignment = { horizontal: 'center' };
            sheet.getCell(currentRow, 12).alignment = { horizontal: 'center' };
            sheet.getCell(currentRow, 13).numFmt = 'dd/mm/yyyy';
            sheet.getCell(currentRow, 13).alignment = { horizontal: 'center' };
            sheet.getCell(currentRow, 14).alignment = { horizontal: 'center' };
            sheet.getCell(currentRow, 15).numFmt = 'dd/mm/yyyy';
            sheet.getCell(currentRow, 15).alignment = { horizontal: 'center' };

            // Columna Obs. (col 16) para DELEGADA_EXTERNA
            if (m.esDelegada) {
                const obsText = 'Derivada a programa científico externo' +
                    (m.fechaDerivacion ? ` (${formatUTCDate(m.fechaDerivacion)})` : '');
                sheet.getCell(currentRow, 16).value = obsText;
                sheet.getCell(currentRow, 16).alignment = { horizontal: 'left', wrapText: false };

                // Resaltar fila completa en ámbar suave para mayor contraste
                for (let c = 1; c <= 16; c++) {
                    sheet.getCell(currentRow, c).fill = {
                        type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' }
                    };
                }
            }

            totalDias += m.dias;
            totalEtapas += m.etapas;

            currentRow++;
        });

        // Fila de TOTAL para Navegación
        sheet.getCell(currentRow, 1).value = `Total: ${listMareas.length} mareas`;
        sheet.getCell(currentRow, 1).font = { bold: true };
        sheet.getCell(currentRow, 10).value = { formula: `SUM(J4:J${currentRow - 1})` };
        sheet.getCell(currentRow, 10).font = { bold: true };
        sheet.getCell(currentRow, 10).alignment = { horizontal: 'center' };
        sheet.getCell(currentRow, 11).value = { formula: `SUM(K4:K${currentRow - 1})` };
        sheet.getCell(currentRow, 11).font = { bold: true };
        sheet.getCell(currentRow, 11).alignment = { horizontal: 'center' };
        // Aplicar fondo gris y borde superior a las celdas de la tabla (1 a 15)
        for (let i = 1; i <= 15; i++) {
            const cell = sheet.getCell(currentRow, i);
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
            cell.border = { top: { style: 'thin' } };
        }

        // Nota al pie si hay mareas DELEGADA_EXTERNA
        if (listMareas.some(m => m.esDelegada)) {
            const footerRow = currentRow + 1;
            sheet.mergeCells(footerRow, 1, footerRow, 16);
            const footerCell = sheet.getCell(footerRow, 1);
            footerCell.value = 'Nota: Las filas resaltadas corresponden a mareas que se encuentran en espera de validación de datos por parte de programas científicos externos.';
            footerCell.font = { italic: true, size: 10, color: { argb: 'FF475569' } };
            footerCell.alignment = { horizontal: 'left', wrapText: true };
        }

        sheet.columns.forEach((col, i) => {
            col.width = [15, 8, 30, 20, 25, 12, 12, 12, 12, 10, 10, 15, 12, 16, 14, 35][i];
        });
    }

    private buildAuditPesqueriaSheet(
        workbook: ExcelJS.Workbook,
        mareasDistribucion: any[],
        detailItems: any[],
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        fisheryOrderMap: Map<string, number>,
        endDate?: string
    ) {
        const sheet = workbook.addWorksheet('Pesquería');

        const periodRange = mode === 'CALENDAR' ? {
            start: new Date(Date.UTC(year, 0, 1)),
            end: new Date(Date.UTC(year, 11, 31, 23, 59, 59))
        } : undefined;

        const calculationLimit = new Date(); // now

        // Título
        sheet.mergeCells('A1', 'N1');
        const titleCell = sheet.getCell('A1');
        titleCell.value = 'Estadísticas por Pesquería';
        titleCell.font = { bold: true, size: 16 };
        titleCell.alignment = { horizontal: 'center' };

        // 1. Resumen por Pesquería (IZQUIERDA: A-D)
        const startRowResumen = 3;
        const headersResumen = ['Pesquería', 'Cant. Mareas', 'Cant. Etapas', 'Total Días Naveg.'];
        headersResumen.forEach((h, i) => {
            const cell = sheet.getCell(startRowResumen, i + 1);
            cell.value = h;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };
        });

        const fisheryStats = new Map<string, { mareas: Set<string>, etapas: number, dias: number }>();

        // Mapa de etapas (mismo criterio que el frontend)
        const etapasPorMarea = new Map<string, number>();
        mareasDistribucion.forEach(item => {
            const key = item.id_marea;
            const current = etapasPorMarea.get(key) || 0;
            etapasPorMarea.set(key, Math.max(current, item.nroEtapa || 0));
        });

        // Agrupar intervalos de distribución por marea para cálculo de días
        const intervalosPorMarea = new Map<string, any[]>();
        mareasDistribucion.forEach(m => {
            const key = m.id_marea;
            if (!intervalosPorMarea.has(key)) intervalosPorMarea.set(key, []);
            intervalosPorMarea.get(key)!.push({
                start: m.fechaZarpada,
                end: m.fechaArribo || new Date()
            });
        });

        // Procesar detailItems para el resumen
        detailItems.forEach(item => {
            if (!fisheryStats.has(item.pesqueria)) {
                fisheryStats.set(item.pesqueria, { mareas: new Set(), etapas: 0, dias: 0 });
            }
            const stats = fisheryStats.get(item.pesqueria)!;
            stats.mareas.add(item.id_marea);
            stats.etapas += etapasPorMarea.get(item.id_marea) || 1;

            // Sumar directamente los días contabilizados (paridad con dashboard)
            const diasMarea = mode === 'CALENDAR' ? item.diasCalendario : item.diasTotales;
            stats.dias += diasMarea;
        });

        let resRow = startRowResumen + 1;
        let totalDiasPesqueria = 0;
        let totalMareasPesqueria = 0;
        let totalEtapasPesqueria = 0;
        Array.from(fisheryStats.entries()).sort((a, b) => {
            const ordA = fisheryOrderMap.get(a[0]) ?? 999;
            const ordB = fisheryOrderMap.get(b[0]) ?? 999;
            if (ordA !== ordB) return ordA - ordB;
            return a[0].localeCompare(b[0]);
        }).forEach(([name, data]) => {
            sheet.getCell(resRow, 1).value = name;
            sheet.getCell(resRow, 2).value = data.mareas.size;
            sheet.getCell(resRow, 2).alignment = { horizontal: 'center' };
            sheet.getCell(resRow, 3).value = data.etapas;
            sheet.getCell(resRow, 3).alignment = { horizontal: 'center' };
            sheet.getCell(resRow, 4).value = data.dias;
            sheet.getCell(resRow, 4).alignment = { horizontal: 'center' };
            totalDiasPesqueria += data.dias;
            totalMareasPesqueria += data.mareas.size;
            totalEtapasPesqueria += data.etapas;
            resRow++;
        });

        // TOTAL Resumen (Abajo de la tabla resumen)
        sheet.getCell(resRow, 1).value = 'TOTAL';
        sheet.getCell(resRow, 1).font = { bold: true };
        sheet.getCell(resRow, 2).value = { formula: `SUM(B4:B${resRow - 1})` };
        sheet.getCell(resRow, 2).font = { bold: true };
        sheet.getCell(resRow, 2).alignment = { horizontal: 'center' };
        sheet.getCell(resRow, 3).value = { formula: `SUM(C4:C${resRow - 1})` };
        sheet.getCell(resRow, 3).font = { bold: true };
        sheet.getCell(resRow, 3).alignment = { horizontal: 'center' };
        sheet.getCell(resRow, 4).value = { formula: `SUM(D4:D${resRow - 1})` };
        sheet.getCell(resRow, 4).font = { bold: true };
        sheet.getCell(resRow, 4).alignment = { horizontal: 'center' };
        // Aplicar fondo gris y borde superior a las celdas de la tabla (1 a 4)
        for (let i = 1; i <= 4; i++) {
            const cell = sheet.getCell(resRow, i);
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
            cell.border = { top: { style: 'thin' } };
        }

        // 2. Detalle de Mareas (DERECHA: F-N)
        const colOffsetDetalle = 6; // Columna F (col 5 queda como separador)
        const headersDetalle = ['Pesquería', 'Marea', 'Buque', 'Flota', 'Inicio', 'Fin', 'Días', 'Etapas', 'Estado'];
        const headerRow = 3;
        headersDetalle.forEach((h, i) => {
            const cell = sheet.getCell(headerRow, colOffsetDetalle + i);
            cell.value = h;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };
        });

        const limitDateStr = endDate ? endDate : `${year}-12-31`;

        const listMareasDetalle = detailItems.map(item => {
            const estadoAuditoria = item.estado; // 'En ejecución' o 'Finalizada' ya resuelto por el snapshot

            let fechaFin = item.fechaFin ? new Date(item.fechaFin) : null;
            if (estadoAuditoria === 'En ejecución') {
                const finStr = item.fechaFin ? new Date(item.fechaFin).toISOString().substring(0, 10) : null;
                const limit = limitDateStr.substring(0, 10);
                if (finStr && finStr > limit) fechaFin = null;
            }

            return {
                pesqueria: item.pesqueria,
                id: item.id_marea,
                buque: item.buque,
                flota: item.flota,
                inicio: item.fechaInicio ? new Date(item.fechaInicio) : null,
                fin: fechaFin,
                etapas: etapasPorMarea.get(item.id_marea) || 1,
                dias: mode === 'CALENDAR' ? item.diasCalendario : item.diasTotales,
                estado: estadoAuditoria
            };
        });

        let detRow = headerRow + 1;
        let totalDiasDetalle = 0;
        let totalEtapasDetalle = 0;

        listMareasDetalle
            .sort((a, b) => {
                const ordA = fisheryOrderMap.get(a.pesqueria) ?? 999;
                const ordB = fisheryOrderMap.get(b.pesqueria) ?? 999;
                if (ordA !== ordB) return ordA - ordB;

                const pComp = a.pesqueria.localeCompare(b.pesqueria);
                if (pComp !== 0) return pComp;

                const regex = /^([A-Z]+)-(\d+)-(\d+)$/;
                const matchA = a.id.match(regex);
                const matchB = b.id.match(regex);

                if (matchA && matchB) {
                    const [, typeA, numA, yearA] = matchA;
                    const [, typeB, numB, yearB] = matchB;

                    if (typeA !== typeB) return typeB.localeCompare(typeA);
                    if (yearA !== yearB) return yearA.localeCompare(yearB);
                    return parseInt(numA) - parseInt(numB);
                }
                return a.id.localeCompare(b.id);
            })
            .forEach(d => {
                sheet.getCell(detRow, colOffsetDetalle).value = d.pesqueria;
                sheet.getCell(detRow, colOffsetDetalle + 1).value = d.id;
                sheet.getCell(detRow, colOffsetDetalle + 2).value = d.buque;
                sheet.getCell(detRow, colOffsetDetalle + 3).value = d.flota;
                sheet.getCell(detRow, colOffsetDetalle + 4).value = d.inicio;
                sheet.getCell(detRow, colOffsetDetalle + 5).value = d.fin;
                sheet.getCell(detRow, colOffsetDetalle + 6).value = d.dias;
                sheet.getCell(detRow, colOffsetDetalle + 7).value = d.etapas;
                sheet.getCell(detRow, colOffsetDetalle + 8).value = d.estado;

                sheet.getCell(detRow, colOffsetDetalle + 4).numFmt = 'dd/mm/yyyy';
                sheet.getCell(detRow, colOffsetDetalle + 5).numFmt = 'dd/mm/yyyy';
                sheet.getCell(detRow, colOffsetDetalle + 6).alignment = { horizontal: 'center' };
                sheet.getCell(detRow, colOffsetDetalle + 7).alignment = { horizontal: 'center' };
                sheet.getCell(detRow, colOffsetDetalle + 8).alignment = { horizontal: 'center' };

                totalDiasDetalle += d.dias;
                totalEtapasDetalle += d.etapas;
                detRow++;
            });

        // Fila de TOTAL Detalle
        sheet.getCell(detRow, colOffsetDetalle).value = 'TOTAL';
        sheet.getCell(detRow, colOffsetDetalle).font = { bold: true };
        sheet.getCell(detRow, colOffsetDetalle + 6).value = { formula: `SUM(L4:L${detRow - 1})` };
        sheet.getCell(detRow, colOffsetDetalle + 6).font = { bold: true };
        sheet.getCell(detRow, colOffsetDetalle + 7).value = { formula: `SUM(M4:M${detRow - 1})` };
        sheet.getCell(detRow, colOffsetDetalle + 7).font = { bold: true };
        sheet.getCell(detRow, colOffsetDetalle + 6).alignment = { horizontal: 'center' };
        sheet.getCell(detRow, colOffsetDetalle + 7).alignment = { horizontal: 'center' };
        // Aplicar fondo gris y borde superior a las celdas de la tabla (6 a 14)
        for (let i = 0; i < 9; i++) {
            const cell = sheet.getCell(detRow, colOffsetDetalle + i);
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
            cell.border = { top: { style: 'thin' } };
        }

        // Ajustar anchos
        sheet.getColumn(1).width = 25;  // Pesquería
        sheet.getColumn(2).width = 14;  // Cant. Mareas
        sheet.getColumn(3).width = 14;  // Cant. Etapas
        sheet.getColumn(4).width = 16;  // Total Días Naveg.
        sheet.getColumn(5).width = 3;   // Separador
        sheet.getColumn(6).width = 25;  // Pesquería (detalle)
        sheet.getColumn(7).width = 15;  // Marea
        sheet.getColumn(8).width = 25;  // Buque
        sheet.getColumn(9).width = 20;  // Flota
        sheet.getColumn(10).width = 12; // Inicio
        sheet.getColumn(11).width = 12; // Fin
        sheet.getColumn(12).width = 10; // Días
        sheet.getColumn(13).width = 10; // Etapas
        sheet.getColumn(14).width = 15; // Estado
    }

    private buildAuditCasosEspecialesSheet(
        workbook: ExcelJS.Workbook,
        specialCases: any
    ) {
        const sheet = workbook.addWorksheet('Mareas según Estado');

        // Título
        sheet.mergeCells('A1', 'I1');
        const titleCell = sheet.getCell('A1');
        titleCell.value = 'Mareas según Estado';
        titleCell.font = { bold: true, size: 16 };
        titleCell.alignment = { horizontal: 'center' };

        const colHeaders = ['#', 'Marea', 'Buque', 'Pesquería', 'Flota', 'Apellido y Nombre', 'Días Nav.', 'Fecha Estado', 'Observaciones'];

        const sections = [
            {
                label: 'Canceladas',
                color: 'FFFFC107',
                data: specialCases.canceladas,
                getObs: (m: any) => m.motivo ?? '',
            },
            {
                label: 'Desestimadas',
                color: 'FFF44336',
                data: specialCases.desestimadas,
                getObs: (m: any) => m.motivo ?? '',
            },
            {
                label: 'Esperando Entrega de Datos',
                color: 'FFEF6C00',
                data: specialCases.esperandoEntrega,
                getObs: (_: any) => 'Pendiente de rendición por el observador',
            },
            {
                label: 'Pendientes de Informe',
                color: 'FF03A9F4',
                data: specialCases.pendientesDeInforme,
                getObs: (_: any) => '',
            },
            {
                label: 'Delegadas a Programas Externos / Agencias Provinciales',
                color: 'FFFF9800',
                data: specialCases.delegadasExternas,
                getObs: (_: any) => 'Derivada a programa externo',
            },
            {
                label: 'Listas para envío a DNI',
                color: 'FF3F51B5',
                data: specialCases.informesPendientesEnvio,
                getObs: (_: any) => 'Reporte listo para enviar',
            },
            {
                label: 'Enviadas a DNI',
                color: 'FF7C3AED',
                data: specialCases.enviadasADNI,
                getObs: (m: any) => m.nroProtocolo ? `Protocolizada (Protocolo: ${m.nroProtocolo})` : 'Enviada (Pendiente de protocolo)',
            },
        ];

        let currentRow = 3;

        sections.forEach((section, sectionIndex) => {
            // Fila de cabecera de sección
            sheet.mergeCells(currentRow, 1, currentRow, 9);
            const sectionHeaderCell = sheet.getCell(currentRow, 1);
            sectionHeaderCell.value = section.label;
            sectionHeaderCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: section.color } };
            sectionHeaderCell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
            sectionHeaderCell.alignment = { horizontal: 'center' };
            currentRow++;

            // Cabeceras de columna
            colHeaders.forEach((h, i) => {
                const cell = sheet.getCell(currentRow, i + 1);
                let headerValue = h;
                if (section.label === 'Enviadas a DNI' && h === 'Observaciones') {
                    headerValue = 'Protocolizadas en el período';
                } else if (section.label === 'Canceladas' && h === 'Observaciones') {
                    headerValue = 'Motivo';
                }
                cell.value = headerValue;
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                cell.alignment = { horizontal: 'center' };
            });
            currentRow++;

            // Filas de datos
            if (section.data.length === 0) {
                sheet.mergeCells(currentRow, 1, currentRow, 9);
                const emptyCell = sheet.getCell(currentRow, 1);
                emptyCell.value = 'Sin registros para el período seleccionado';
                emptyCell.font = { italic: true, color: { argb: 'FF475569' } };
                emptyCell.alignment = { horizontal: 'center' };
                emptyCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
                currentRow++;
            } else {
                let totalDias = 0;
                section.data.forEach((m, idx) => {
                    const fechaEvento = m.fechaEvento ? new Date(m.fechaEvento) : null;
                    sheet.getCell(currentRow, 1).value = idx + 1;
                    sheet.getCell(currentRow, 2).value = m.id_marea;
                    sheet.getCell(currentRow, 3).value = m.buque;
                    sheet.getCell(currentRow, 4).value = m.pesqueria;
                    sheet.getCell(currentRow, 5).value = m.flota;
                    sheet.getCell(currentRow, 6).value = m.observador;
                    sheet.getCell(currentRow, 7).value = m.diasNavegados;
                    sheet.getCell(currentRow, 8).value = fechaEvento;
                    
                    const obsCell = sheet.getCell(currentRow, 9);
                    obsCell.value = section.getObs(m);

                    for (let i = 1; i <= 9; i++) {
                        sheet.getCell(currentRow, i).alignment = { vertical: 'top' };
                    }
                    sheet.getCell(currentRow, 1).alignment = { horizontal: 'center', vertical: 'top' };
                    sheet.getCell(currentRow, 7).alignment = { horizontal: 'center', vertical: 'top' };
                    sheet.getCell(currentRow, 8).numFmt = 'dd/mm/yyyy';
                    sheet.getCell(currentRow, 8).alignment = { horizontal: 'center', vertical: 'top' };
                    obsCell.alignment = { horizontal: 'left', vertical: 'top', wrapText: true };

                    // Resaltado condicional para Enviadas a DNI
                    if (section.label === 'Enviadas a DNI' && m.nroProtocolo) {
                        obsCell.fill = {
                            type: 'pattern',
                            pattern: 'solid',
                            fgColor: { argb: 'FFDBEAFE' } // Celeste claro (Blue-100 aprox)
                        };
                    }

                    totalDias += m.diasNavegados;
                    currentRow++;
                });

                // Fila TOTAL de la sección
                sheet.getCell(currentRow, 1).value = `Total: ${section.data.length} mareas`;
                sheet.getCell(currentRow, 1).font = { bold: true };
                const sectionStartRow = currentRow - section.data.length;
                sheet.getCell(currentRow, 7).value = { formula: `SUM(G${sectionStartRow}:G${currentRow - 1})` };
                sheet.getCell(currentRow, 7).font = { bold: true };
                sheet.getCell(currentRow, 7).alignment = { horizontal: 'center' };
                // Aplicar fondo gris y borde superior a las celdas de la tabla (1 a 9)
                for (let i = 1; i <= 9; i++) {
                    const cell = sheet.getCell(currentRow, i);
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
                    cell.border = { top: { style: 'thin' } };
                }
                currentRow++;
            }

            // Fila en blanco separadora (excepto la última sección)
            if (sectionIndex < sections.length - 1) {
                currentRow++;
            }
        });

        // Nota explicativa final
        currentRow += 2;
        sheet.mergeCells(currentRow, 1, currentRow, 9);
        const noteCell = sheet.getCell(currentRow, 1);
        noteCell.value = 'Nota: Las mareas "Derivadas a Programas Científicos Externos" fueron ejecutadas pero sus datos son procesados por un programa ajeno al Subprograma Observadores a Bordo.';
        noteCell.font = { italic: true, size: 10, color: { argb: 'FF475569' } };
        noteCell.alignment = { horizontal: 'left', wrapText: true };

        // Ajustar anchos
        sheet.getColumn(1).width = 5;
        sheet.getColumn(2).width = 15;
        sheet.getColumn(3).width = 30;
        sheet.getColumn(4).width = 25;
        sheet.getColumn(5).width = 20;
        sheet.getColumn(6).width = 30;
        sheet.getColumn(7).width = 10;
        sheet.getColumn(8).width = 14;
        sheet.getColumn(9).width = 40;
    }

    private async buildAuditAnnexSheet(
        workbook: ExcelJS.Workbook,
        year: number,
        mode: 'CALENDAR' | 'TOTAL',
        includeNonProtocolized: boolean,
        includeProtocolizedOutOfPeriod: boolean,
        includeCampaigns: boolean,
        startDate: string,
        endDate: string,
        protocolizationStartDate?: string,
        protocolizationEndDate?: string,
        snapshotDate?: Date,
        fisheryOrderMap?: Map<string, number>
    ) {
        const startMonth = parseInt(startDate.split('-')[1], 10);
        const endMonth = parseInt(endDate.split('-')[1], 10);
        let selectedQuarter = null;
        if (startMonth === 1 && endMonth === 3) selectedQuarter = 1;
        if (startMonth === 4 && endMonth === 6) selectedQuarter = 2;
        if (startMonth === 7 && endMonth === 9) selectedQuarter = 3;
        if (startMonth === 10 && endMonth === 12) selectedQuarter = 4;

        if (!selectedQuarter || selectedQuarter < 2) return;

        const sheet = workbook.addWorksheet('Anexo I');

        // Titulo
        const numCols = selectedQuarter + 1;
        sheet.mergeCells(1, 1, 1, numCols);
        const titleCell = sheet.getCell(1, 1);
        titleCell.value = 'ANEXO 1: COMPARATIVA ANUAL DE ESFUERZO POR PESQUERÍA';
        titleCell.font = { bold: true, size: 14 };
        titleCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        sheet.getRow(1).height = 40;

        // Subtitulo explicativo
        sheet.mergeCells(2, 1, 2, numCols);
        const subtitleCell = sheet.getCell(2, 1);
        subtitleCell.value = 'Cantidad de días navegados por cada pesquería que registró actividad durante el año en curso, desglosado por trimestre.';
        subtitleCell.font = { italic: true, size: 10, color: { argb: 'FF475569' } };
        subtitleCell.alignment = { horizontal: 'left', wrapText: true };
        sheet.getRow(2).height = 30;

        // Cabeceras
        const headerRow = sheet.getRow(4);
        const headers = ['Pesquería'];
        const numToOrdinal = ['Primer', 'Segundo', 'Tercer', 'Cuarto'];
        for (let q = 1; q <= selectedQuarter; q++) {
            headers.push(`${numToOrdinal[q - 1]} trimestre`);
        }

        headers.forEach((h, i) => {
            const cell = headerRow.getCell(i + 1);
            cell.value = h;
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.alignment = { horizontal: 'center' };
        });

        // Configurar anchos de columna
        sheet.getColumn(1).width = 40;
        for (let i = 2; i <= numCols; i++) {
            sheet.getColumn(i).width = 20;
        }

        // Obtener la data
        const yearStats = await this.getDashboardStats(
            year, mode, includeNonProtocolized, includeProtocolizedOutOfPeriod,
            'OBSERVER', includeCampaigns, undefined, undefined,
            protocolizationStartDate, protocolizationEndDate,
            snapshotDate
        );
        
        const activeFisheries = Array.from(new Set(yearStats.fisheries.map((f: any) => f.name)));
        activeFisheries.sort((a, b) => (fisheryOrderMap?.get(a.trim()) || 999) - (fisheryOrderMap?.get(b.trim()) || 999));

        const fisheriesData: Record<string, number[]> = {};
        for (const name of activeFisheries) {
            fisheriesData[name] = new Array(selectedQuarter).fill(0);
        }

        for (let q = 1; q <= selectedQuarter; q++) {
            const qStartMonth = (q - 1) * 3 + 1;
            const qEndMonth = qStartMonth + 2;
            const lastDay = new Date(year, qEndMonth, 0).getDate();
            
            const qStartDateStr = `${year}-${String(qStartMonth).padStart(2, '0')}-01`;
            const qEndDateStr = `${year}-${String(qEndMonth).padStart(2, '0')}-${lastDay}`;
            
            const qStats = await this.getDashboardStats(
                year, 'CALENDAR', includeNonProtocolized, includeProtocolizedOutOfPeriod,
                'OBSERVER', includeCampaigns, qStartDateStr, qEndDateStr,
                protocolizationStartDate, protocolizationEndDate,
                snapshotDate
            );
            
            for (const f of qStats.fisheries) {
                if (fisheriesData[f.name]) {
                    fisheriesData[f.name][q - 1] = f.days;
                }
            }
        }

        let currentRow = 5;
        activeFisheries.forEach(fishery => {
            const row = sheet.getRow(currentRow);
            row.getCell(1).value = fishery.toUpperCase();
            
            for (let q = 1; q <= selectedQuarter; q++) {
                const days = fisheriesData[fishery][q - 1];
                const cell = row.getCell(q + 1);
                cell.value = days > 0 ? days : '-';
                cell.alignment = { horizontal: 'center' };
            }
            currentRow++;
        });
        
        // Bordes de tabla
        for (let r = 4; r < currentRow; r++) {
            for (let c = 1; c <= numCols; c++) {
                const cell = sheet.getCell(r, c);
                cell.border = {
                    top: { style: 'thin' },
                    left: { style: 'thin' },
                    right: { style: 'thin' },
                    bottom: { style: 'thin' }
                };
            }
        }

        // Obtener estadísticas trimestrales
        const annexStats = await this.getAuditAnnexStats(
            year,
            selectedQuarter,
            includeCampaigns,
            snapshotDate
        );

        // ─── TABLA 2: RECUENTO DE MAREAS SEGÚN ESTADO ───
        currentRow += 3; // Dejar 3 filas en blanco
        
        sheet.mergeCells(currentRow, 1, currentRow, numCols);
        const title2Cell = sheet.getCell(currentRow, 1);
        title2Cell.value = 'Recuento de mareas según estado por trimestre';
        title2Cell.font = { bold: true, size: 12 };
        title2Cell.alignment = { horizontal: 'left' };
        currentRow++;

        const header2Row = sheet.getRow(currentRow);
        headers.forEach((h, i) => {
            const cell = header2Row.getCell(i + 1);
            cell.value = h.replace('Pesquería', 'Estado de marea');
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.alignment = { horizontal: 'center' };
        });
        const table2StartRow = currentRow;
        currentRow++;

        const stateRows = [
            ['FINALIZADAS', ...annexStats.mareaStates.finalizadas],
            ['CANCELADAS', ...annexStats.mareaStates.canceladas]
        ];

        stateRows.forEach(rData => {
            const row = sheet.getRow(currentRow);
            row.getCell(1).value = rData[0];
            for (let q = 1; q <= selectedQuarter; q++) {
                const val = rData[q];
                const cell = row.getCell(q + 1);
                cell.value = val;
                cell.alignment = { horizontal: 'center' };
            }
            currentRow++;
        });

        // Aplicar bordes a la Tabla 2
        for (let r = table2StartRow; r < currentRow; r++) {
            for (let c = 1; c <= numCols; c++) {
                const cell = sheet.getCell(r, c);
                cell.border = {
                    top: { style: 'thin' },
                    left: { style: 'thin' },
                    right: { style: 'thin' },
                    bottom: { style: 'thin' }
                };
            }
        }

        // ─── TABLA 3: RECUENTO DE MAREAS SEGÚN PROTOCOLIZACIÓN ───
        currentRow += 3; // Dejar 3 filas en blanco
        
        sheet.mergeCells(currentRow, 1, currentRow, numCols);
        const title3Cell = sheet.getCell(currentRow, 1);
        title3Cell.value = 'Recuento de mareas según estado de protocolización';
        title3Cell.font = { bold: true, size: 12 };
        title3Cell.alignment = { horizontal: 'left' };
        currentRow++;

        const header3Row = sheet.getRow(currentRow);
        headers.forEach((h, i) => {
            const cell = header3Row.getCell(i + 1);
            cell.value = h.replace('Pesquería', 'Estado de marea');
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.alignment = { horizontal: 'center' };
        });
        const table3StartRow = currentRow;
        currentRow++;

        const protocolizationRows = [
            ['EN ESPERA (PROGRAMAS EXTERNOS)', ...annexStats.protocolizationStates.enEspera],
            ['ENVIADAS A PROTOCOLIZAR', ...annexStats.protocolizationStates.enviadas],
            ['PROTOCOLIZADAS', ...annexStats.protocolizationStates.protocolizadas]
        ];

        protocolizationRows.forEach(rData => {
            const row = sheet.getRow(currentRow);
            row.getCell(1).value = rData[0];
            for (let q = 1; q <= selectedQuarter; q++) {
                const val = rData[q];
                const cell = row.getCell(q + 1);
                cell.value = val;
                cell.alignment = { horizontal: 'center' };
            }
            currentRow++;
        });

        // Aplicar bordes a la Tabla 3
        for (let r = table3StartRow; r < currentRow; r++) {
            for (let c = 1; c <= numCols; c++) {
                const cell = sheet.getCell(r, c);
                cell.border = {
                    top: { style: 'thin' },
                    left: { style: 'thin' },
                    right: { style: 'thin' },
                    bottom: { style: 'thin' }
                };
            }
        }

        // ─── ANEXO II: DETALLE DE PROTOCOLIZACIÓN TRIMESTRAL ───
        /*
        if (annexStats.finalizedDetails) {
            const sheet2 = workbook.addWorksheet('Anexo II');
            
            // Configurar columnas Anexo II
            sheet2.getColumn(1).width = 45; // Marea
            sheet2.getColumn(2).width = 15; // Derivada
            sheet2.getColumn(3).width = 15; // Enviada
            sheet2.getColumn(4).width = 15; // Protocolizada

            const titleCell2 = sheet2.getCell(1, 1);
            sheet2.mergeCells(1, 1, 1, 4);
            titleCell2.value = 'ANEXO 2: DETALLE DE PROTOCOLIZACIÓN TRIMESTRAL';
            titleCell2.font = { bold: true, size: 14 };
            titleCell2.alignment = { horizontal: 'center' };

            let currentSheet2Row = 3;

            for (let q = 1; q <= selectedQuarter; q++) {
                sheet2.mergeCells(currentSheet2Row, 1, currentSheet2Row, 4);
                const title4Cell = sheet2.getCell(currentSheet2Row, 1);
                title4Cell.value = `Detalle de mareas finalizadas según estado – ${numToOrdinal[q - 1]} trimestre`;
                title4Cell.font = { bold: true, size: 12 };
                title4Cell.alignment = { horizontal: 'left' };
                currentSheet2Row++;

                const header4Row = sheet2.getRow(currentSheet2Row);
                const detailHeaders = ['Marea', 'Derivada', 'Enviada', 'Protocolizada'];
                detailHeaders.forEach((h, i) => {
                    const cell = header4Row.getCell(i + 1);
                    cell.value = h;
                    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
                    cell.alignment = { horizontal: 'center' };
                });
                
                const table4StartRow = currentSheet2Row;
                currentSheet2Row++;

                const mareasTrimestre = annexStats.finalizedDetails[q - 1];
                if (!mareasTrimestre || mareasTrimestre.length === 0) {
                    sheet2.mergeCells(currentSheet2Row, 1, currentSheet2Row, 4);
                    const emptyCell = sheet2.getCell(currentSheet2Row, 1);
                    emptyCell.value = 'Sin mareas finalizadas en este trimestre';
                    emptyCell.alignment = { horizontal: 'center' };
                    emptyCell.font = { italic: true, color: { argb: 'FF666666' } };
                    currentSheet2Row++;
                } else {
                    mareasTrimestre.forEach(m => {
                        const row = sheet2.getRow(currentSheet2Row);
                        row.getCell(1).value = m.identificacion;
                        row.getCell(2).value = m.derivada ? '✓' : '';
                        row.getCell(3).value = m.enviada ? '✓' : '';
                        row.getCell(4).value = m.protocolizada ? '✓' : '';
                        
                        row.getCell(2).alignment = { horizontal: 'center' };
                        row.getCell(3).alignment = { horizontal: 'center' };
                        row.getCell(4).alignment = { horizontal: 'center' };

                        if (m.derivada) {
                            for (let c = 1; c <= 4; c++) {
                                row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F0F0' } };
                            }
                        }
                        currentSheet2Row++;
                    });
                }

                // Aplicar bordes
                for (let r = table4StartRow; r < currentSheet2Row; r++) {
                    for (let c = 1; c <= 4; c++) {
                        const cell = sheet2.getCell(r, c);
                        cell.border = {
                            top: { style: 'thin' },
                            left: { style: 'thin' },
                            right: { style: 'thin' },
                            bottom: { style: 'thin' }
                        };
                    }
                }
                
                currentSheet2Row += 3;
            }
        }
        */

        // ─── ANEXO II: DETALLE DE PROTOCOLIZACIÓN ANUAL ───
        if (annexStats.annualFinalizedDetails) {
            const sheet3 = workbook.addWorksheet('Anexo II');
            
            // Configurar columnas Anexo II
            sheet3.getColumn(1).width = 45; // Marea
            sheet3.getColumn(2).width = 15; // Derivada
            sheet3.getColumn(3).width = 15; // Enviada
            sheet3.getColumn(4).width = 15; // Protocolizada

            const titleCell3 = sheet3.getCell(1, 1);
            sheet3.mergeCells(1, 1, 1, 4);
            titleCell3.value = 'ANEXO 2: DETALLE DE PROTOCOLIZACIÓN ANUAL';
            titleCell3.font = { bold: true, size: 14 };
            titleCell3.alignment = { horizontal: 'center' };

            let currentSheet3Row = 3;

            sheet3.mergeCells(currentSheet3Row, 1, currentSheet3Row, 4);
            const titleAnnualCell = sheet3.getCell(currentSheet3Row, 1);
            titleAnnualCell.value = `Detalle de mareas finalizadas según estado – Resumen anual`;
            titleAnnualCell.font = { bold: true, size: 12 };
            titleAnnualCell.alignment = { horizontal: 'left' };
            currentSheet3Row++;

            const headerAnnualRow = sheet3.getRow(currentSheet3Row);
            const detailHeaders = ['Marea', 'Derivada', 'Enviada', 'Protocolizada'];
            detailHeaders.forEach((h, i) => {
                const cell = headerAnnualRow.getCell(i + 1);
                cell.value = h;
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
                cell.alignment = { horizontal: 'center' };
            });
            
            const tableAnnualStartRow = currentSheet3Row;
            currentSheet3Row++;

            const mareasAnuales = annexStats.annualFinalizedDetails;
            if (!mareasAnuales || mareasAnuales.length === 0) {
                sheet3.mergeCells(currentSheet3Row, 1, currentSheet3Row, 4);
                const emptyCell = sheet3.getCell(currentSheet3Row, 1);
                emptyCell.value = 'Sin mareas finalizadas en el año';
                emptyCell.alignment = { horizontal: 'center' };
                emptyCell.font = { italic: true, color: { argb: 'FF666666' } };
                currentSheet3Row++;
            } else {
                mareasAnuales.forEach(m => {
                    const row = sheet3.getRow(currentSheet3Row);
                    row.getCell(1).value = m.identificacion;
                    row.getCell(2).value = m.derivada ? '✓' : '';
                    row.getCell(3).value = m.enviada ? '✓' : '';
                    row.getCell(4).value = m.protocolizada ? '✓' : '';
                    
                    row.getCell(2).alignment = { horizontal: 'center' };
                    row.getCell(3).alignment = { horizontal: 'center' };
                    row.getCell(4).alignment = { horizontal: 'center' };

                    if (m.derivada) {
                        for (let c = 1; c <= 4; c++) {
                            row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F0F0' } };
                        }
                    }
                    currentSheet3Row++;
                });
            }

            // Aplicar bordes
            for (let r = tableAnnualStartRow; r < currentSheet3Row; r++) {
                for (let c = 1; c <= 4; c++) {
                    const cell = sheet3.getCell(r, c);
                    cell.border = {
                        top: { style: 'thin' },
                        left: { style: 'thin' },
                        right: { style: 'thin' },
                        bottom: { style: 'thin' }
                    };
                }
            }
        }
    }

    private buildAuditProtocolizacionSheet(
        workbook: ExcelJS.Workbook,
        timeline: import('./interfaces/dashboard.interface').ProtocolizationTimelineResult
    ) {
        const sheet = workbook.addWorksheet('Protocolización');

        // Título
        sheet.mergeCells('A1', 'N1');
        const titleCell = sheet.getCell('A1');
        titleCell.value = 'Seguimiento de Protocolización';
        titleCell.font = { bold: true, size: 16 };
        titleCell.alignment = { horizontal: 'center' };

        // ── Bloque KPI izquierdo (cols A–B) ──
        sheet.mergeCells(3, 1, 3, 2);
        const kTitle = sheet.getCell(3, 1);
        kTitle.value = 'Resumen';
        kTitle.font = { bold: true, size: 12 };
        kTitle.alignment = { horizontal: 'left' };

        const kpiHeaders = ['Indicador', 'Valor'];
        kpiHeaders.forEach((h, i) => {
            const cell = sheet.getCell(4, i + 1);
            cell.value = h;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };
        });

        const kpis = [
            { label: 'Enviadas a DNI', value: timeline.totalEnviadas },
            { label: 'Protocolizadas', value: timeline.totalProtocolizadas },
            { label: 'Sin protocolizar', value: timeline.sinProtocolizar },
            { label: 'Latencia promedio (días)', value: timeline.promedioDiasLatencia ?? 'N/D' },
            { label: 'Latencia máxima (días)', value: timeline.maxDiasLatencia ?? 'N/D' },
        ];

        kpis.forEach((kpi, idx) => {
            const row = 5 + idx;
            sheet.getCell(row, 1).value = kpi.label;
            sheet.getCell(row, 1).font = { bold: true };
            sheet.getCell(row, 2).value = kpi.value;
            sheet.getCell(row, 2).alignment = { horizontal: 'center' };
        });

        // ── Tabla temporal (cols D–H, colOffset = 4) ──
        const colOffset = 4;
        sheet.mergeCells(3, colOffset, 3, colOffset + 4);
        const tTitle = sheet.getCell(3, colOffset);
        tTitle.value = 'Distribución Temporal';
        tTitle.font = { bold: true, size: 12 };
        tTitle.alignment = { horizontal: 'left' };

        const temporalLabel = timeline.tipo === 'WEEKLY' ? 'Semana' : 'Mes';
        const tableHeaders = [temporalLabel, 'Enviadas a DNI', 'Protocolizadas', 'Acumulado', '% del Total'];
        tableHeaders.forEach((h, i) => {
            const cell = sheet.getCell(4, colOffset + i);
            cell.value = h;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };
        });

        const activeRows = timeline.distribucionMensual.filter(r => r.cantidad > 0 || r.enviadas > 0);
        let tableRow = 5;
        let totalEnviadas = 0;
        let totalProtocolizadas = 0;
        let lastAcumulado = 0;

        if (activeRows.length === 0) {
            sheet.mergeCells(tableRow, colOffset, tableRow, colOffset + 4);
            const emptyCell = sheet.getCell(tableRow, colOffset);
            emptyCell.value = 'Sin datos de protocolización para el período seleccionado';
            emptyCell.font = { italic: true, color: { argb: 'FF475569' } };
            emptyCell.alignment = { horizontal: 'center' };
            emptyCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
            tableRow++;
        } else {
            activeRows.forEach(item => {
                sheet.getCell(tableRow, colOffset).value = item.label;
                sheet.getCell(tableRow, colOffset + 1).value = item.enviadas;
                sheet.getCell(tableRow, colOffset + 2).value = item.cantidad;
                sheet.getCell(tableRow, colOffset + 3).value = item.acumulado;
                sheet.getCell(tableRow, colOffset + 4).value = item.pctDelTotal + '%';

                sheet.getCell(tableRow, colOffset).alignment = { horizontal: 'center' };
                sheet.getCell(tableRow, colOffset + 1).alignment = { horizontal: 'center' };
                sheet.getCell(tableRow, colOffset + 2).alignment = { horizontal: 'center' };
                sheet.getCell(tableRow, colOffset + 3).alignment = { horizontal: 'center' };
                sheet.getCell(tableRow, colOffset + 4).alignment = { horizontal: 'center' };

                totalEnviadas += item.enviadas;
                totalProtocolizadas += item.cantidad;
                lastAcumulado = item.acumulado;
                tableRow++;
            });

            // Fila TOTAL de la tabla mensual
            sheet.getCell(tableRow, colOffset).value = 'TOTAL';
            sheet.getCell(tableRow, colOffset).font = { bold: true };
            sheet.getCell(tableRow, colOffset + 1).value = { formula: `SUM(E5:E${tableRow - 1})` };
            sheet.getCell(tableRow, colOffset + 1).font = { bold: true };
            sheet.getCell(tableRow, colOffset + 1).alignment = { horizontal: 'center' };
            sheet.getCell(tableRow, colOffset + 2).value = { formula: `SUM(F5:F${tableRow - 1})` };
            sheet.getCell(tableRow, colOffset + 2).font = { bold: true };
            sheet.getCell(tableRow, colOffset + 2).alignment = { horizontal: 'center' };
            sheet.getCell(tableRow, colOffset + 3).value = lastAcumulado;
            sheet.getCell(tableRow, colOffset + 3).font = { bold: true };
            sheet.getCell(tableRow, colOffset + 3).alignment = { horizontal: 'center' };
            sheet.getCell(tableRow, colOffset + 4).value = timeline.totalProtocolizadas > 0 ? '100%' : 'N/D';
            sheet.getCell(tableRow, colOffset + 4).font = { bold: true };
            sheet.getCell(tableRow, colOffset + 4).alignment = { horizontal: 'center' };
            // Aplicar fondo gris y borde superior a las celdas de la tabla (offset a offset+4)
            for (let i = 0; i < 5; i++) {
                const cell = sheet.getCell(tableRow, colOffset + i);
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
                cell.border = { top: { style: 'thin' } };
            }
        }

        // ── Tabla detallada de protocolizaciones (Col J, colOffset = 10) ──
        const colOffsetDetail = 10;
        sheet.mergeCells(3, colOffsetDetail, 3, colOffsetDetail + 4);
        const dTitle = sheet.getCell(3, colOffsetDetail);
        dTitle.value = 'Protocolizaciones durante el período';
        dTitle.font = { bold: true, size: 12 };
        dTitle.alignment = { horizontal: 'left' };

        const detailHeaders = ['Protocolización', 'Fecha Protoc.', 'Marea', 'Buque', 'Apellido y Nombre'];
        detailHeaders.forEach((h, i) => {
            const cell = sheet.getCell(4, colOffsetDetail + i);
            cell.value = h;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00548B' } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };
        });

        let detailRow = 5;
        if (timeline.protocolizadasDetalle.length === 0) {
            sheet.mergeCells(detailRow, colOffsetDetail, detailRow, colOffsetDetail + 4);
            const emptyCell = sheet.getCell(detailRow, colOffsetDetail);
            emptyCell.value = 'Sin mareas protocolizadas en el período';
            emptyCell.font = { italic: true, color: { argb: 'FF475569' } };
            emptyCell.alignment = { horizontal: 'center' };
            emptyCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
            detailRow++;
        } else {
            timeline.protocolizadasDetalle.forEach(m => {
                sheet.getCell(detailRow, colOffsetDetail).value = (m.nroProtocolizacion && m.anioProtocolizacion)
                    ? `${m.nroProtocolizacion}/${m.anioProtocolizacion}`
                    : '-';
                sheet.getCell(detailRow, colOffsetDetail + 1).value = m.fechaProtocolizacion ? new Date(m.fechaProtocolizacion) : null;
                sheet.getCell(detailRow, colOffsetDetail + 2).value = m.id_marea;
                sheet.getCell(detailRow, colOffsetDetail + 3).value = m.buque;
                sheet.getCell(detailRow, colOffsetDetail + 4).value = m.observador;

                sheet.getCell(detailRow, colOffsetDetail).alignment = { horizontal: 'center' };
                sheet.getCell(detailRow, colOffsetDetail + 1).numFmt = 'dd/mm/yyyy';
                sheet.getCell(detailRow, colOffsetDetail + 1).alignment = { horizontal: 'center' };
                sheet.getCell(detailRow, colOffsetDetail + 2).alignment = { horizontal: 'center' };
                detailRow++;
            });

            // Fila TOTAL del detalle
            sheet.getCell(detailRow, colOffsetDetail).value = 'TOTAL';
            sheet.getCell(detailRow, colOffsetDetail).font = { bold: true };
            const startRange = 5;
            const endRange = detailRow - 1;
            const colLetter = sheet.getColumn(colOffsetDetail).letter;
            sheet.getCell(detailRow, colOffsetDetail + 2).value = { formula: `COUNTA(${colLetter}${startRange}:${colLetter}${endRange})` };
            sheet.getCell(detailRow, colOffsetDetail + 2).font = { bold: true };
            sheet.getCell(detailRow, colOffsetDetail + 2).alignment = { horizontal: 'center' };

            // Aplicar fondo gris y borde superior a la fila de total (Cols offset a offset+4)
            for (let i = 0; i < 5; i++) {
                const cell = sheet.getCell(detailRow, colOffsetDetail + i);
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
                cell.border = { top: { style: 'thin' } };
            }
        }

        // Ajustar anchos
        sheet.getColumn(1).width = 32; // Indicador
        sheet.getColumn(2).width = 14; // Valor
        sheet.getColumn(3).width = 5;  // spacer
        sheet.getColumn(4).width = 14; // Mes/Semana
        sheet.getColumn(5).width = 18; // Enviadas a DNI
        sheet.getColumn(6).width = 18; // Protocolizadas
        sheet.getColumn(7).width = 14; // Acumulado
        sheet.getColumn(8).width = 14; // % del Total
        sheet.getColumn(9).width = 5;  // Separador
        sheet.getColumn(10).width = 18; // Protocolización
        sheet.getColumn(11).width = 16; // Fecha Protoc.
        sheet.getColumn(12).width = 18; // Marea
        sheet.getColumn(13).width = 30; // Buque
        sheet.getColumn(14).width = 35; // Observador
    }

    // ─── A3: Secondary observer counts per observer ───────────────────────────

    async getSecondaryObserverStats(
        year: number,
        startDate?: string,
        endDate?: string,
        snapshotDate?: Date
    ): Promise<import('./interfaces/dashboard.interface').ObserverSecondaryStats[]> {
        const periodStart = startDate ? new Date(startDate) : new Date(Date.UTC(year, 0, 1));
        const periodEnd = endDate ? new Date(endDate) : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
        periodStart.setUTCHours(0, 0, 0, 0);
        periodEnd.setUTCHours(23, 59, 59, 999);

        // Cuenta etapas donde el observador participó como secundario (no como principal de la marea)
        const allEtapas = await this.prisma.mareaEtapaObservador.findMany({
            where: {
                etapa: {
                    fechaZarpada: { gte: periodStart, lte: periodEnd },
                    marea: { activo: true }
                },
                rol: { not: 'PRINCIPAL' }
            },
            include: {
                etapa: {
                    include: {
                        marea: {
                            include: {
                                estadoActual: true,
                                movimientos: {
                                    orderBy: { fechaHora: 'desc' as const },
                                    include: { estadoHasta: true }
                                }
                            }
                        }
                    }
                }
            }
        });

        // Filtrar por estado histórico
        const excludedStates = ['A_REASIGNAR', 'CANCELADA', 'DESESTIMADA'];
        const validEtapas = allEtapas.filter((ae: any) => {
            const marea = ae.etapa.marea;
            const state = this.reconstructStateAtDate(marea, snapshotDate);
            return !excludedStates.includes(state || '');
        });

        const countsMap = new Map<string, number>();
        validEtapas.forEach(ve => {
            countsMap.set(ve.observadorId, (countsMap.get(ve.observadorId) || 0) + 1);
        });

        const result: import('./interfaces/dashboard.interface').ObserverSecondaryStats[] = [];
        for (const [obsId, count] of countsMap.entries()) {
            result.push({ observadorId: obsId, etapasComoSecundario: count });
        }
        return result;
    }

    async getAuditAnnexStats(
        year: number,
        selectedQuarter: number,
        includeCampaigns: boolean = true,
        snapshotDate?: Date
    ) {
        const snapEnd = snapshotDate || new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
        const yearStart = new Date(Date.UTC(year, 0, 1));
        const tipoMareaFilter = includeCampaigns ? {} : { tipoMarea: { not: TipoMarea.CI } };

        const quartersData = Array.from({ length: selectedQuarter }, (_, i) => {
            const q = i + 1;
            const qStartMonth = (q - 1) * 3 + 1;
            const qEndMonth = qStartMonth + 2;
            const lastDay = new Date(year, qEndMonth, 0).getDate();
            
            const qStart = new Date(Date.UTC(year, qStartMonth - 1, 1, 0, 0, 0, 0));
            const qEnd = new Date(Date.UTC(year, qEndMonth - 1, lastDay, 23, 59, 59, 999));
            
            return { q, qStart, qEnd };
        });

        const mareas = await this.prisma.marea.findMany({
            where: {
                activo: true,
                OR: [
                    { anioMarea: year },
                    { anioMarea: year - 1 },
                    {
                        etapas: {
                            some: {
                                fechaZarpada: { lte: snapEnd },
                                OR: [{ fechaArribo: { gte: yearStart } }, { fechaArribo: null }],
                            },
                        },
                    },
                ],
                ...tipoMareaFilter,
            },
            include: {
                estadoActual: true,
                buque: { select: { nombreBuque: true } },
                observadorPrincipal: { select: { nombre: true, apellido: true } },
                etapas: { orderBy: { nroEtapa: 'asc' as const } },
                movimientos: {
                    where: { fechaHora: { lte: snapEnd } },
                    orderBy: { fechaHora: 'desc' as const },
                    include: { estadoHasta: true }
                },
            },
        });

        const finalizadas = new Array(selectedQuarter).fill(0);
        const canceladas = new Array(selectedQuarter).fill(0);
        const enEspera = new Array(selectedQuarter).fill(0);
        const enviadas = new Array(selectedQuarter).fill(0);
        const protocolizadas = new Array(selectedQuarter).fill(0);

        const finalizedDetails = Array.from({ length: selectedQuarter }, () => [] as Array<{
            id: string;
            identificacion: string;
            derivada: boolean;
            enviada: boolean;
            protocolizada: boolean;
            orderPriority: number;
            nroMarea: number;
            anioMarea: number;
        }>);

        const annualFinalizedDetails = [] as Array<{
            id: string;
            identificacion: string;
            derivada: boolean;
            enviada: boolean;
            protocolizada: boolean;
            orderPriority: number;
            nroMarea: number;
            anioMarea: number;
        }>;

        for (const m of mareas) {
            // 1. FINALIZADAS
            const lastStage = m.etapas?.[m.etapas.length - 1];
            if (lastStage && lastStage.fechaArribo) {
                const arriboDate = new Date(lastStage.fechaArribo);

                // --- LÓGICA ANUAL ---
                if (arriboDate >= yearStart && arriboDate <= snapEnd) {
                    const stateAtSnapEnd = this.reconstructStateAtDate(m, snapEnd);
                    const preFinalizationStates = [
                        MareaEstado.DESIGNADA,
                        MareaEstado.A_REASIGNAR,
                        MareaEstado.EN_EJECUCION,
                        MareaEstado.CANCELADA,
                        MareaEstado.DESESTIMADA
                    ];
                    
                    if (!preFinalizationStates.includes(stateAtSnapEnd as MareaEstado)) {
                        const obs = m.observadorPrincipal;
                        const obsStr = obs ? `${obs.apellido} ${obs.nombre.charAt(0)}.` : 'Sin Observador';
                        const anioStr = m.anioMarea.toString().slice(-2);
                        const identificacion = `${m.tipoMarea}-${m.nroMarea}-${anioStr} - ${m.buque?.nombreBuque || 'Sin buque'} - ${obsStr}`;
                        
                        const isProtocolizada = m.fechaProtocolizacion ? new Date(m.fechaProtocolizacion) <= snapEnd : false;
                        const isEnviada = m.fechaEnvioProtocolizacion ? new Date(m.fechaEnvioProtocolizacion) <= snapEnd : false;
                        const isDerivada = stateAtSnapEnd === MareaEstado.DELEGADA_EXTERNA;
                        
                        let orderPriority = 3;
                        if (isProtocolizada) orderPriority = 1;
                        else if (isEnviada) orderPriority = 2;
                        else if (isDerivada) orderPriority = 4;

                        annualFinalizedDetails.push({
                            id: m.id,
                            identificacion,
                            derivada: isDerivada,
                            enviada: isEnviada,
                            protocolizada: isProtocolizada,
                            orderPriority,
                            nroMarea: m.nroMarea,
                            anioMarea: m.anioMarea
                        });
                    }
                }

                for (let i = 0; i < selectedQuarter; i++) {
                    const { qStart, qEnd } = quartersData[i];
                    if (arriboDate >= qStart && arriboDate <= qEnd) {
                        const stateAtQEnd = this.reconstructStateAtDate(m, qEnd);
                        const preFinalizationStates = [
                            MareaEstado.DESIGNADA,
                            MareaEstado.A_REASIGNAR,
                            MareaEstado.EN_EJECUCION,
                            MareaEstado.CANCELADA,
                            MareaEstado.DESESTIMADA
                        ];
                        
                        if (!preFinalizationStates.includes(stateAtQEnd as MareaEstado)) {
                            finalizadas[i]++;
                            
                            const obs = m.observadorPrincipal;
                            const obsStr = obs ? `${obs.apellido} ${obs.nombre.charAt(0)}.` : 'Sin Observador';
                            const anioStr = m.anioMarea.toString().slice(-2);
                            const identificacion = `${m.tipoMarea}-${m.nroMarea}-${anioStr} - ${m.buque?.nombreBuque || 'Sin buque'} - ${obsStr}`;
                            
                            const isProtocolizada = m.fechaProtocolizacion ? new Date(m.fechaProtocolizacion) <= qEnd : false;
                            const isEnviada = m.fechaEnvioProtocolizacion ? new Date(m.fechaEnvioProtocolizacion) <= qEnd : false;
                            const isDerivada = stateAtQEnd === MareaEstado.DELEGADA_EXTERNA;
                            
                            let orderPriority = 3; // No enviada
                            if (isProtocolizada) orderPriority = 1;
                            else if (isEnviada) orderPriority = 2;
                            else if (isDerivada) orderPriority = 4;

                            if (isDerivada) {
                                enEspera[i]++;
                            } else {
                                if (isEnviada) {
                                    enviadas[i]++;
                                }
                                if (isProtocolizada) {
                                    protocolizadas[i]++;
                                }
                            }

                            finalizedDetails[i].push({
                                id: m.id,
                                identificacion,
                                derivada: isDerivada,
                                enviada: isEnviada,
                                protocolizada: isProtocolizada,
                                orderPriority,
                                nroMarea: m.nroMarea,
                                anioMarea: m.anioMarea
                            });
                        }
                        break;
                    }
                }
            }

            // 2. CANCELADAS / DESESTIMADAS
            const cancellationMov = m.movimientos?.find(mov => 
                mov.estadoHasta?.codigo === MareaEstado.CANCELADA || 
                mov.estadoHasta?.codigo === MareaEstado.DESESTIMADA
            );
            if (cancellationMov) {
                const cancelDate = new Date(cancellationMov.fechaHora);
                for (let i = 0; i < selectedQuarter; i++) {
                    const { qStart, qEnd } = quartersData[i];
                    if (cancelDate >= qStart && cancelDate <= qEnd) {
                        canceladas[i]++;
                        break;
                    }
                }
            }

        }

        // Ordenar finalizedDetails en cada trimestre
        for (let i = 0; i < selectedQuarter; i++) {
            finalizedDetails[i].sort((a, b) => {
                if (a.orderPriority !== b.orderPriority) {
                    return a.orderPriority - b.orderPriority;
                }
                if (a.anioMarea !== b.anioMarea) {
                    return a.anioMarea - b.anioMarea;
                }
                return a.nroMarea - b.nroMarea;
            });
        }

        // Ordenar annualFinalizedDetails
        annualFinalizedDetails.sort((a, b) => {
            if (a.orderPriority !== b.orderPriority) {
                return a.orderPriority - b.orderPriority;
            }
            if (a.anioMarea !== b.anioMarea) {
                return a.anioMarea - b.anioMarea;
            }
            return a.nroMarea - b.nroMarea;
        });

        return {
            mareaStates: {
                finalizadas,
                canceladas,
            },
            protocolizationStates: {
                enEspera,
                enviadas,
                protocolizadas,
            },
            finalizedDetails,
            annualFinalizedDetails,
        };
    }

    // ─── B1: Audit special cases (canceladas, desestimadas, pendientes, delegadas) ──


    async getAuditSpecialCases(
        year: number,
        startDate?: string,
        endDate?: string,
        includeCampaigns: boolean = true,
        snapshotDate?: Date
    ) {
        const periodStart = startDate ? new Date(startDate) : new Date(Date.UTC(year, 0, 1));
        const periodEnd = endDate ? new Date(endDate) : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
        periodStart.setUTCHours(0, 0, 0, 0);
        periodEnd.setUTCHours(23, 59, 59, 999);
        const snapEnd = snapshotDate || periodEnd;

        const tipoMareaFilter = includeCampaigns ? {} : { tipoMarea: { not: TipoMarea.CI } };

        // 1. Obtener todas las mareas que tuvieron actividad navegacional o fueron creadas en el año
        // Incluimos movimientos filtrados por fecha para reconstruir el estado histórico
        const mareas = await this.prisma.marea.findMany({
            where: {
                activo: true,
                OR: [
                    {
                        etapas: {
                            some: {
                                fechaZarpada: { lte: snapEnd },
                                OR: [{ fechaArribo: { gte: periodStart } }, { fechaArribo: null }],
                            },
                        },
                    },
                    { anioMarea: year }, // Para capturar canceladas/desestimadas que quizás ni zarparon en el año
                    {
                        movimientos: {
                            some: {
                                fechaHora: { gte: periodStart, lte: snapEnd },
                                estadoHasta: { codigo: { in: [MareaEstado.CANCELADA, MareaEstado.DESESTIMADA] } }
                            }
                        }
                    }
                ],
                ...tipoMareaFilter,
            },
            include: {
                buque: { include: { tipoFlota: true, pesqueriaHabitual: true } },
                observadorPrincipal: true,
                pesqueria: true,
                etapas: { orderBy: { nroEtapa: 'asc' as const } },
                movimientos: {
                    where: { fechaHora: { lte: snapEnd } },
                    orderBy: { fechaHora: 'desc' as const },
                    include: { estadoHasta: true }
                },
            },
        });

        const results = {
            canceladas: [] as any[],
            desestimadas: [] as any[],
            esperandoEntrega: [] as any[],
            pendientesDeInforme: [] as any[],
            delegadasExternas: [] as any[],
            informesPendientesEnvio: [] as any[],
            esperandoProtocolizacion: [] as any[],
            enviadasADNI: [] as any[],
        };

        for (const m of mareas) {
            // Reconstrucción del estado histórico al cierre del período
            const stateCode = this.reconstructStateAtDate(m, snapshotDate);
            const lastMov = m.movimientos?.[0];

            // No incluimos mareas que al cierre estaban en estados iniciales irrelevantes para auditoría
            if (stateCode === 'PLANIFICADA' || stateCode === 'A_REASIGNAR') {
                continue;
            }

            // Truncamiento de navegación al cierre del período
            const intervals = m.etapas.map(e => {
                const zarpada = e.fechaZarpada;
                if (!zarpada || zarpada > snapEnd) return null;

                // El fin de navegación para el reporte es el arribo real o el fin de periodo si aún navegaba
                let arribo = e.fechaArribo;
                if (!arribo || arribo > snapEnd) {
                    if (stateCode === MareaEstado.EN_EJECUCION) {
                        arribo = snapEnd;
                    } else if (arribo > snapEnd) {
                        // Si ya arribó en el futuro, pero al corte estaba en ejecución
                        arribo = snapEnd;
                    } else {
                        // Casos raros sin arribo (ej: cancelada)
                        return null;
                    }
                }
                return { start: zarpada, end: arribo };
            }).filter(i => i !== null) as Array<{ start: Date, end: Date }>;

            const diasNavegados = DateUtils.calculateUniqueDays(intervals, { start: periodStart, end: snapEnd }, snapEnd);

            const mareaData = {
                id: m.id,
                id_marea: MareaUtils.formatCodigo(m),
                buque: m.buque?.nombreBuque || 'Desconocido',
                flota: m.buque?.tipoFlota?.nombre || '-',
                pesqueria: m.pesqueria?.nombre || m.buque?.pesqueriaHabitual?.nombre || '-',
                observador: m.observadorPrincipal
                    ? `${m.observadorPrincipal.apellido}, ${m.observadorPrincipal.nombre}`
                    : 'Sin asignar',
                diasNavegados,
                fechaEvento: lastMov?.fechaHora || null,
                motivo: lastMov?.comentarios || null,
                tipoObservador: m.observadorPrincipal?.tipoObservador || null,
                nroProtocolo: (m.nroProtocolizacion && m.anioProtocolizacion)
                    ? `${m.nroProtocolizacion}/${m.anioProtocolizacion}`
                    : null,
            };

            // Categorización según estado histórico o flag booleano
            const cancellationMov = m.movimientos?.find(mov => mov.estadoHasta?.codigo === MareaEstado.CANCELADA);
            let desestimacionMov = m.movimientos?.find(mov => mov.estadoHasta?.codigo === MareaEstado.DESESTIMADA);

            if (m.desestimada && !desestimacionMov) {
                // Si la marea está marcada como desestimada pero no existe el movimiento específico,
                // tomamos el movimiento de 'Aprobar Informe' (PARA_PROTOCOLIZAR) como referencia.
                desestimacionMov = m.movimientos?.find(mov => mov.estadoHasta?.codigo === MareaEstado.PARA_PROTOCOLIZAR);
            }

            const isCancelledInPeriod = cancellationMov &&
                cancellationMov.fechaHora >= periodStart &&
                cancellationMov.fechaHora <= snapEnd;

            // Categorización según estado administrativo y operativo en el período
            const lastStage = m.etapas?.[m.etapas.length - 1];
            const lastArribo = lastStage?.fechaArribo ? new Date(lastStage.fechaArribo) : null;
            const finishedInPeriod = lastArribo && lastArribo >= periodStart && lastArribo <= snapEnd;

            const isDesestimadaInPeriod = desestimacionMov &&
                desestimacionMov.fechaHora >= periodStart &&
                desestimacionMov.fechaHora <= snapEnd &&
                finishedInPeriod;

            // Categorización según estado histórico (Canceladas es terminal absoluto)
            if (isCancelledInPeriod) {
                mareaData.fechaEvento = cancellationMov.fechaHora;
                mareaData.motivo = cancellationMov.comentarios || null;
                results.canceladas.push(mareaData);
                continue;
            }

            // Registrar en sección de desestimadas si corresponde
            if (isDesestimadaInPeriod) {
                const desestMareaData = {
                    ...mareaData,
                    fechaEvento: desestimacionMov.fechaHora,
                    motivo: desestimacionMov.comentarios || mareaData.motivo || lastMov?.comentarios || null,
                };
                results.desestimadas.push(desestMareaData);
            }

            if (finishedInPeriod) {
                const fEnvio = m.fechaEnvioProtocolizacion ? new Date(m.fechaEnvioProtocolizacion) : null;

                if (fEnvio && fEnvio >= periodStart && fEnvio <= snapEnd) {
                    results.enviadasADNI.push(mareaData);
                    if (stateCode !== MareaEstado.PROTOCOLIZADA) {
                        results.esperandoProtocolizacion.push(mareaData);
                    }
                } else if (stateCode === MareaEstado.EN_EJECUCION) {
                    // Ignorar: Formalmente no ha finalizado pese a haber arribado
                } else if (stateCode === MareaEstado.PARA_PROTOCOLIZAR) {
                    results.informesPendientesEnvio.push(mareaData);
                } else if (stateCode === MareaEstado.ESPERANDO_ENTREGA) {
                    results.esperandoEntrega.push(mareaData);
                } else if (stateCode === MareaEstado.DELEGADA_EXTERNA) {
                    results.delegadasExternas.push(mareaData);
                } else {
                    results.pendientesDeInforme.push(mareaData);
                }
            }
        }

        return results;
    }

    // ─── B2: Protocolization timeline ────────────────────────────────────────────

    async getProtocolizationTimeline(
        year: number,
        startDate?: string,
        endDate?: string,
        snapshotDate?: Date,
        includeCampaigns: boolean = true
    ): Promise<import('./interfaces/dashboard.interface').ProtocolizationTimelineResult> {
        const periodStart = startDate ? new Date(startDate) : new Date(Date.UTC(year, 0, 1));
        const periodEnd = endDate ? new Date(endDate) : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
        periodStart.setUTCHours(0, 0, 0, 0);
        periodEnd.setUTCHours(23, 59, 59, 999);
        const snapEnd = snapshotDate || periodEnd;

        const MONTH_LABELS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        const tipoMareaFilter = includeCampaigns ? {} : { tipoMarea: { not: TipoMarea.CI } };

        // 1. Determinar granulometría (Semanas si el rango <= 92 días (~3 meses), sino Meses)
        const diffDays = Math.ceil((periodEnd.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24));
        const useWeekly = diffDays <= 92;

        // 2. Obtener datos base de la DB
        const [protocolizadas, enviadas] = await Promise.all([
            this.prisma.marea.findMany({
                where: {
                    activo: true,
                    fechaProtocolizacion: { gte: periodStart, lte: snapEnd },
                    ...tipoMareaFilter
                },
                select: {
                    id: true,
                    nroMarea: true,
                    anioMarea: true,
                    tipoMarea: true,
                    fechaProtocolizacion: true,
                    fechaEnvioProtocolizacion: true,
                    nroProtocolizacion: true,
                    anioProtocolizacion: true,
                    buque: { select: { nombreBuque: true, pesqueriaHabitual: { select: { nombre: true } } } },
                    observadorPrincipal: { select: { nombre: true, apellido: true } },
                    pesqueria: { select: { nombre: true } },
                    etapas: { orderBy: { nroEtapa: 'asc' }, select: { fechaZarpada: true, fechaArribo: true } },
                    movimientos: {
                        where: { estadoHasta: { codigo: MareaEstado.ENTREGADA_RECIBIDA } },
                        orderBy: { fechaHora: 'asc' as const },
                        take: 1,
                        select: { fechaHora: true },
                    },
                },
            }),
            this.prisma.marea.findMany({
                where: {
                    activo: true,
                    fechaEnvioProtocolizacion: { gte: periodStart, lte: snapEnd },
                    ...tipoMareaFilter
                },
                select: { fechaEnvioProtocolizacion: true },
            })
        ]);

        // Sin protocolizar count (Basado en snapshot)
        // Usamos getAuditSpecialCases para obtener los que están en estados previos al cierre
        const specialCases = await this.getAuditSpecialCases(year, startDate, endDate, includeCampaigns, snapshotDate);
        const sinProtocolizarCount =
            (specialCases?.esperandoEntrega?.length || 0) +
            (specialCases?.pendientesDeInforme?.length || 0) +
            (specialCases?.informesPendientesEnvio?.length || 0) +
            (specialCases?.esperandoProtocolizacion?.length || 0) +
            (specialCases?.delegadasExternas?.length || 0);

        // 3. Calcular métricas de latencia
        const MS_PER_DAY = 1000 * 60 * 60 * 24;
        const latencias = protocolizadas
            .filter(m => m.fechaProtocolizacion && m.movimientos?.[0]?.fechaHora)
            .map(m => Math.round((m.fechaProtocolizacion!.getTime() - m.movimientos![0].fechaHora.getTime()) / MS_PER_DAY))
            .filter(d => d >= 0);

        const promedioDiasLatencia = latencias.length > 0 ? Math.round(latencias.reduce((a, b) => a + b, 0) / latencias.length) : null;
        const maxDiasLatencia = latencias.length > 0 ? Math.max(...latencias) : null;

        const latenciasTramite = protocolizadas
            .filter(m => m.fechaProtocolizacion && m.fechaEnvioProtocolizacion)
            .map(m => Math.round((m.fechaProtocolizacion!.getTime() - m.fechaEnvioProtocolizacion!.getTime()) / MS_PER_DAY))
            .filter(d => d >= 0);

        const promedioDiasLatenciaTramite = latenciasTramite.length > 0 ? Math.round(latenciasTramite.reduce((a, b) => a + b, 0) / latenciasTramite.length) : null;
        const maxDiasLatenciaTramite = latenciasTramite.length > 0 ? Math.max(...latenciasTramite) : null;

        // 4. Construir Cubetas (Buckets) para el Timeline
        const buckets: Array<{ start: Date, end: Date, label: string, amount: number, sent: number }> = [];

        if (useWeekly) {
            // Generar semanas calendario (de Domingo a Sábado)
            let current = DateTime.fromJSDate(periodStart).startOf('day');
            const end = DateTime.fromJSDate(periodEnd).endOf('day');

            // Encontrar el primer domingo (si hoy no es domingo, retroceder hasta el domingo previo)
            // Luxon: weekday 7 es Domingo. weekday 1 es Lunes.
            let cursor = current.weekday === 7 ? current : current.minus({ days: current.weekday });

            while (cursor <= end) {
                const weekStart = cursor;
                const weekEnd = cursor.plus({ days: 6 }).endOf('day');

                // Solo añadir si la semana se solapa con el período solicitado
                const effectiveStart = weekStart < current ? current : weekStart;
                const effectiveEnd = weekEnd > end ? end : weekEnd;

                if (effectiveStart <= end && effectiveEnd >= current) {
                    buckets.push({
                        start: effectiveStart.toJSDate(),
                        end: effectiveEnd.toJSDate(),
                        label: `${effectiveStart.toFormat('dd/MM')} - ${effectiveEnd.toFormat('dd/MM')}`,
                        amount: 0,
                        sent: 0
                    });
                }
                cursor = cursor.plus({ weeks: 1 });
            }
        } else {
            // Generar meses completos
            const startMonth = periodStart.getUTCMonth();
            const endMonth = periodEnd.getUTCMonth();
            for (let m = startMonth; m <= endMonth; m++) {
                const bStart = new Date(Date.UTC(year, m, 1));
                const bEnd = new Date(Date.UTC(year, m + 1, 0, 23, 59, 59, 999));
                buckets.push({
                    start: bStart,
                    end: bEnd,
                    label: MONTH_LABELS[m],
                    amount: 0,
                    sent: 0
                });
            }
        }

        // 5. Distribuir datos en las cubetas
        protocolizadas.forEach(m => {
            if (!m.fechaProtocolizacion) return;
            const bucket = buckets.find(b => m.fechaProtocolizacion! >= b.start && m.fechaProtocolizacion! <= b.end);
            if (bucket) bucket.amount++;
        });

        enviadas.forEach(m => {
            if (!m.fechaEnvioProtocolizacion) return;
            const bucket = buckets.find(b => m.fechaEnvioProtocolizacion! >= b.start && m.fechaEnvioProtocolizacion! <= b.end);
            if (bucket) bucket.sent++;
        });

        // 6. Formatear resultado final
        let acumulado = 0;
        const totalProtocolizadas = protocolizadas.length;
        const distribucionMensual = buckets.map((b, idx) => {
            acumulado += b.amount;
            return {
                periodo: idx + 1,
                label: b.label,
                cantidad: b.amount,
                enviadas: b.sent,
                acumulado,
                pctDelTotal: totalProtocolizadas > 0 ? Math.round((b.amount / totalProtocolizadas) * 100) : 0,
            };
        });

        return {
            totalProtocolizadas,
            totalEnviadas: enviadas.length,
            totalEnPeriodo: await this.prisma.marea.count({
                where: {
                    activo: true,
                    estadoActual: { codigo: { notIn: ['A_REASIGNAR', 'CANCELADA', 'DESESTIMADA'] } },
                    etapas: {
                        some: {
                            fechaZarpada: { lte: periodEnd },
                            OR: [{ fechaArribo: { gte: periodStart } }, { fechaArribo: null }],
                        },
                    },
                },
            }),
            sinProtocolizar: sinProtocolizarCount,
            tipo: useWeekly ? 'WEEKLY' : 'MONTHLY',
            promedioDiasLatencia,
            maxDiasLatencia,
            promedioDiasLatenciaTramite,
            maxDiasLatenciaTramite,
            distribucionMensual,
            protocolizadasDetalle: protocolizadas.map(m => {
                const intervals = m.etapas.map(e => ({
                    start: e.fechaZarpada,
                    end: e.fechaArribo || snapEnd,
                })).filter(i => i.start) as Array<{ start: Date, end: Date }>;
                const diasNavegados = DateUtils.calculateUniqueDays(intervals, { start: periodStart, end: snapEnd }, snapEnd);

                const lastStage = m.etapas?.[m.etapas.length - 1];
                const fechaFinalizacion = lastStage?.fechaArribo || null;

                return {
                    id: m.id,
                    id_marea: MareaUtils.formatCodigo(m as any),
                    buque: m.buque?.nombreBuque || 'Desconocido',
                    pesqueria: m.pesqueria?.nombre || (m.buque as any)?.pesqueriaHabitual?.nombre || '-',
                    diasNavegados,
                    fechaFinalizacion,
                    observador: m.observadorPrincipal ? `${m.observadorPrincipal.apellido}, ${m.observadorPrincipal.nombre}` : 'Sin asignar',
                    nroProtocolizacion: m.nroProtocolizacion,
                    anioProtocolizacion: m.anioProtocolizacion,
                    fechaProtocolizacion: m.fechaProtocolizacion,
                };
            }).sort((a, b) => {
                if (a.anioProtocolizacion !== b.anioProtocolizacion) {
                    return (a.anioProtocolizacion || 0) - (b.anioProtocolizacion || 0);
                }
                return (a.nroProtocolizacion || 0) - (b.nroProtocolizacion || 0);
            }),
        };
    }

    private async getEstimationDeviationExportWorkbook(mareas: any[], filterValue?: string) {
        let tolerance = 0;
        if (filterValue) {
            tolerance = parseInt(filterValue, 10);
            if (isNaN(tolerance)) tolerance = 0;
        }

        // Process raw mareas into deviation summaries per vessel
        const byEstimationDeviation: Record<string, { vesselId: string, buque: string, mareas: number, totalDiasReales: number, totalDiasEstimados: number }> = {};
        
        mareas.forEach(marea => {
            if (marea.diasEstimados && marea.diasEstimados > 0 && marea.fechaInicioObservador && marea.fechaFinObservador) {
                const bId = marea.buque.id;
                if (!byEstimationDeviation[bId]) {
                    byEstimationDeviation[bId] = {
                        vesselId: bId,
                        buque: marea.buque.nombreBuque,
                        mareas: 0,
                        totalDiasReales: 0,
                        totalDiasEstimados: 0
                    };
                }
                const current = byEstimationDeviation[bId];
                current.mareas++;
                current.totalDiasEstimados += marea.diasEstimados;
                
                const fInicio = new Date(marea.fechaInicioObservador);
                const fFin = new Date(marea.fechaFinObservador);
                const diffTime = Math.abs(fFin.getTime() - fInicio.getTime());
                const diasMarea = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
                
                current.totalDiasReales += diasMarea;
            }
        });

        const deviations = Object.values(byEstimationDeviation).map(d => {
            const avgEstimados = Math.round(d.totalDiasEstimados / d.mareas);
            const avgReales = Math.round(d.totalDiasReales / d.mareas);
            const diff = avgReales - avgEstimados;
            const deviationPercent = Math.round((diff / avgEstimados) * 100);

            return {
                buque: d.buque,
                mareas: d.mareas,
                avgEstimados,
                avgReales,
                desviacionDias: diff,
                desviacionPorcentual: deviationPercent
            };
        }).filter(d => Math.abs(d.desviacionPorcentual) >= tolerance);

        deviations.sort((a, b) => b.desviacionPorcentual - a.desviacionPorcentual);

        return this.buildEstimationDeviationWorkbook(deviations);
    }

    private buildEstimationDeviationWorkbook(deviations: { buque: string; mareas?: number; avgEstimados: number; avgReales: number; desviacionDias: number; desviacionPorcentual: number }[]): ExcelJS.Workbook {
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Desviación de Estimaciones');

        const columns: Partial<ExcelJS.Column>[] = [
            { header: 'Buque', key: 'buque', width: 30 },
            { header: 'Cantidad Mareas', key: 'mareas', width: 20 },
            { header: 'Promedio Estimado (días)', key: 'avgEstimados', width: 25 },
            { header: 'Promedio Real (días)', key: 'avgReales', width: 25 },
            { header: 'Desviación (días)', key: 'desviacionDias', width: 20 },
            { header: 'Desviación Porcentual (%)', key: 'desviacionPorcentual', width: 25 },
        ];

        sheet.columns = columns;

        // Header style
        const headerRow = sheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };

        // Autofiltro
        sheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: columns.length }
        };
        sheet.views = [
            { state: 'frozen', xSplit: 0, ySplit: 1, topLeftCell: 'A2', activeCell: 'A2' }
        ];

        deviations.forEach(row => {
            const addedRow = sheet.addRow(row);
            const cell = addedRow.getCell('desviacionPorcentual');
            if (row.desviacionPorcentual > 0) {
                cell.font = { color: { argb: 'FFEF4444' }, bold: true }; // red: exceso
            } else if (row.desviacionPorcentual < 0) {
                cell.font = { color: { argb: 'FFEAB308' }, bold: true }; // yellow: ahorro
            }
        });

        return workbook;
    }
}
