import { Test, TestingModule } from '@nestjs/testing';
import { FeriadosService } from './feriados.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('FeriadosService', () => {
  let service: FeriadosService;

  const mockPrismaService = {
    feriado: {
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      upsert: jest.fn(),
    },
  };

  const originalTz = process.env.APP_TIMEZONE;

  beforeEach(async () => {
    process.env.APP_TIMEZONE = 'America/Argentina/Buenos_Aires';
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FeriadosService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<FeriadosService>(FeriadosService);
  });

  afterEach(() => {
    jest.clearAllMocks();
    process.env.APP_TIMEZONE = originalTz;
  });

  it('debe normalizar la fecha a 00:00:00-03:00 al crear desde YYYY-MM-DD', async () => {
    mockPrismaService.feriado.create.mockResolvedValue({});

    await service.create({
      fecha: '2026-05-25',
      nombre: 'Día de la Revolución de Mayo',
      tipo: 'inamovible',
    });

    expect(mockPrismaService.feriado.create).toHaveBeenCalledWith({
      data: {
        fecha: new Date('2026-05-25T03:00:00.000Z'),
        nombre: 'Día de la Revolución de Mayo',
        tipo: 'inamovible',
        origen: 'MANUAL',
      },
    });
  });

  it('debe normalizar la fecha a 00:00:00-03:00 al actualizar y eliminar desde ISO UTC', async () => {
    mockPrismaService.feriado.update.mockResolvedValue({});
    mockPrismaService.feriado.delete.mockResolvedValue({});

    await service.update('2026-05-25T03:00:00.000Z', {
      nombre: '25 de Mayo',
      tipo: 'inamovible',
      origen: 'MANUAL',
    });

    expect(mockPrismaService.feriado.update).toHaveBeenCalledWith({
      where: { fecha: new Date('2026-05-25T03:00:00.000Z') },
      data: {
        nombre: '25 de Mayo',
        tipo: 'inamovible',
        origen: 'MANUAL',
      },
    });

    await service.delete('2026-05-25T03:00:00.000Z');

    expect(mockPrismaService.feriado.delete).toHaveBeenCalledWith({
      where: { fecha: new Date('2026-05-25T03:00:00.000Z') },
    });
  });

  it('debe consultar findByYear cubriendo todo el año en APP_TIMEZONE (incluyendo 31/12)', async () => {
    mockPrismaService.feriado.findMany.mockResolvedValue([]);

    await service.findByYear(2026);

    expect(mockPrismaService.feriado.findMany).toHaveBeenCalledWith({
      where: {
        fecha: {
          gte: new Date('2026-01-01T03:00:00.000Z'),
          lte: new Date('2027-01-01T02:59:59.999Z'),
        },
      },
      orderBy: { fecha: 'asc' },
    });
  });
});
