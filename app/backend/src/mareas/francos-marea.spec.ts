import 'reflect-metadata';
import { Test, TestingModule } from '@nestjs/testing';
import { MareasService } from './mareas.service';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessRulesService } from '../common/business-rules/business-rules.service';
import { MailService } from '../mail/mail.service';
import { AlertsService } from '../alerts/alerts.service';
import { ConfigService } from '@nestjs/config';
import { DriveStorageService } from '../files/drive-storage.service';
import { JobQueueService } from '../jobs/job-queue.service';
import { NotFoundException } from '@nestjs/common';

describe('MareasService - Francos de Marea', () => {
    let service: MareasService;
    let mockPrismaService: any;

    beforeEach(async () => {
        mockPrismaService = {
            marea: {
                findUnique: jest.fn(),
            },
            feriado: {
                findMany: jest.fn(),
            },
            observadorNovedad: {
                findMany: jest.fn(),
            },
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                MareasService,
                { provide: PrismaService, useValue: mockPrismaService },
                { provide: BusinessRulesService, useValue: {} },
                { provide: MailService, useValue: {} },
                { provide: AlertsService, useValue: {} },
                { provide: ConfigService, useValue: { get: jest.fn() } },
                { provide: DriveStorageService, useValue: {} },
                { provide: JobQueueService, useValue: {} },
            ],
        }).compile();

        service = module.get<MareasService>(MareasService);
    });

    it('debe lanzar NotFoundException si la marea no existe', async () => {
        mockPrismaService.marea.findUnique.mockResolvedValue(null);
        await expect(service.getFrancosMarea('invalid-id')).rejects.toThrow(NotFoundException);
    });

    it('debe calcular francos totales de la marea completa para el observador principal', async () => {
        // Marea del 24/12/2024 al 05/01/2025 (cruza de año)
        // Dic: 25 (Navidad), 28 (sáb), 29 (dom) -> 3
        // Ene: 01 (Año Nuevo), 04 (sáb), 05 (dom) -> 3
        // Total: 6 francos
        mockPrismaService.marea.findUnique.mockResolvedValue({
            id: 'm1',
            tipoMarea: 'MC',
            nroMarea: 1,
            anioMarea: 2024,
            observadorPrincipalId: 'obs1',
            observadorPrincipal: { id: 'obs1', nombre: 'Juan', apellido: 'Pérez' },
            fechaInicioObservador: new Date('2024-12-24T03:00:00Z'),
            fechaFinObservador: new Date('2025-01-05T03:00:00Z'),
            inicioValidado: true,
            finValidado: true,
            estadoActual: { codigo: 'FINALIZADA' },
            etapas: [
                {
                    nroEtapa: 1,
                    fechaZarpada: new Date('2024-12-24T03:00:00Z'),
                    fechaArribo: new Date('2025-01-05T03:00:00Z'),
                    puertoZarpada: { esLocal: true, nombre: 'Mar del Plata' },
                    puertoArribo: { esLocal: true, nombre: 'Mar del Plata' },
                    observadores: [],
                },
            ],
        });

        mockPrismaService.feriado.findMany.mockResolvedValue([
            { fecha: new Date('2024-12-25T03:00:00Z'), nombre: 'Navidad' },
            { fecha: new Date('2025-01-01T03:00:00Z'), nombre: 'Año Nuevo' },
        ]);
        mockPrismaService.observadorNovedad.findMany.mockResolvedValue([]);

        const result = await service.getFrancosMarea('m1');

        expect(result.mareaId).toBe('m1');
        expect(result.totalFrancos).toBe(6);
        expect(result.observadores).toHaveLength(1);
        expect(result.observadores[0].esSecundario).toBe(false);
        expect(result.observadores[0].totalFrancos).toBe(6);
        expect(result.observadores[0].detalleFrancos).toHaveLength(6);
        expect(result.observadores[0].detalleFrancos[0]).toEqual({
            fecha: '2024-12-25',
            esFinSemana: false,
            feriadoNombre: 'Navidad',
        });
    });

    it('debe discriminar observador principal y secundario cuando hay más de uno', async () => {
        mockPrismaService.marea.findUnique.mockResolvedValue({
            id: 'm2',
            tipoMarea: 'MC',
            nroMarea: 2,
            anioMarea: 2025,
            observadorPrincipalId: 'obs1',
            observadorPrincipal: { id: 'obs1', nombre: 'Juan', apellido: 'Pérez' },
            fechaInicioObservador: new Date('2025-01-04T03:00:00Z'),
            fechaFinObservador: new Date('2025-01-12T03:00:00Z'),
            inicioValidado: true,
            finValidado: true,
            estadoActual: { codigo: 'FINALIZADA' },
            etapas: [
                {
                    nroEtapa: 1,
                    fechaZarpada: new Date('2025-01-04T03:00:00Z'), // Sáb 4, Dom 5 -> 2 francos
                    fechaArribo: new Date('2025-01-05T03:00:00Z'),
                    puertoZarpada: { esLocal: true, nombre: 'Mar del Plata' },
                    puertoArribo: { esLocal: true, nombre: 'Mar del Plata' },
                    observadores: [],
                },
                {
                    nroEtapa: 2,
                    fechaZarpada: new Date('2025-01-10T03:00:00Z'), // Sáb 11, Dom 12 -> 2 francos
                    fechaArribo: new Date('2025-01-12T03:00:00Z'),
                    puertoZarpada: { esLocal: true, nombre: 'Mar del Plata' },
                    puertoArribo: { esLocal: true, nombre: 'Mar del Plata' },
                    observadores: [
                        {
                            observadorId: 'obs2',
                            observador: { id: 'obs2', nombre: 'María', apellido: 'Gómez' },
                        },
                    ],
                },
            ],
        });

        mockPrismaService.feriado.findMany.mockResolvedValue([]);
        mockPrismaService.observadorNovedad.findMany.mockResolvedValue([]);

        const result = await service.getFrancosMarea('m2');

        expect(result.observadores).toHaveLength(2);
        // Principal participa en toda la marea: 4 y 5 + 11 y 12 = 4 francos
        expect(result.observadores[0]).toMatchObject({
            observadorId: 'obs1',
            esSecundario: false,
            totalFrancos: 4,
        });
        // Secundario participa solo en etapa 2: 11 y 12 = 2 francos
        expect(result.observadores[1]).toMatchObject({
            observadorId: 'obs2',
            esSecundario: true,
            totalFrancos: 2,
        });
    });

    it('debe excluir observadores con contrato MONOTRIBUTISTA', async () => {
        mockPrismaService.marea.findUnique.mockResolvedValue({
            id: 'm3',
            tipoMarea: 'MC',
            nroMarea: 3,
            anioMarea: 2025,
            observadorPrincipalId: 'obs-mono',
            observadorPrincipal: { id: 'obs-mono', nombre: 'Carlos', apellido: 'Ruiz', tipoContrato: 'MONOTRIBUTISTA' },
            fechaInicioObservador: new Date('2025-01-04T03:00:00Z'),
            fechaFinObservador: new Date('2025-01-05T03:00:00Z'),
            inicioValidado: true,
            finValidado: true,
            estadoActual: { codigo: 'FINALIZADA' },
            etapas: [
                {
                    nroEtapa: 1,
                    fechaZarpada: new Date('2025-01-04T03:00:00Z'),
                    fechaArribo: new Date('2025-01-05T03:00:00Z'),
                    puertoZarpada: { esLocal: true, nombre: 'Mar del Plata' },
                    puertoArribo: { esLocal: true, nombre: 'Mar del Plata' },
                    observadores: [],
                },
            ],
        });

        const result = await service.getFrancosMarea('m3');

        expect(result.totalFrancos).toBe(0);
        expect(result.observadores).toHaveLength(0);
    });
});
