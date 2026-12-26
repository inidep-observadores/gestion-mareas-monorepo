import { Test, TestingModule } from '@nestjs/testing';
import { PresentismoService } from './presentismo.service';
import { PrismaService } from '../prisma/prisma.service';

describe('PresentismoService', () => {
  let service: PresentismoService;
  let prisma: PrismaService;

  const mockPrismaService = {
    observador: {
      findMany: jest.fn(),
    },
    feriado: {
      findMany: jest.fn(),
    },
    observadorNovedad: {
      findMany: jest.fn(),
    },
    marea: {
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PresentismoService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<PresentismoService>(PresentismoService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('obtenerPlanillaMensual', () => {
    it('debe retornar la planilla con todos los dias libres si no hay datos', async () => {
      mockPrismaService.observador.findMany.mockResolvedValue([{ id: 'obs1', nombre: 'Juan' }]);
      mockPrismaService.feriado.findMany.mockResolvedValue([]);
      mockPrismaService.observadorNovedad.findMany.mockResolvedValue([]);
      mockPrismaService.marea.findMany.mockResolvedValue([]);

      const result = await service.obtenerPlanillaMensual(2025, 1);
      
      expect(result.year).toBe(2025);
      expect(result.month).toBe(1);
      expect(result.matriz).toHaveLength(1);
      expect(result.matriz[0].observador.id).toBe('obs1');
      // Todos los días del mes pasado deben ser LIBRES (enero 2025 tiene 31 dias)
      // Como estamos en un año futuro al que probamos (ej. 2026 actual es mayor a 2025), se calculan todos
      expect(Object.keys(result.matriz[0].dias).length).toBe(31);
    });

    it('debe identificar feriados y fines de semana', async () => {
      mockPrismaService.observador.findMany.mockResolvedValue([{ id: 'obs1', nombre: 'Juan' }]);
      // 1 de enero 2025 00:00:00-03:00 (Miercoles) -> 03:00:00Z
      mockPrismaService.feriado.findMany.mockResolvedValue([{ fecha: new Date('2025-01-01T03:00:00Z'), nombre: 'Año Nuevo' }]);
      mockPrismaService.observadorNovedad.findMany.mockResolvedValue([]);
      mockPrismaService.marea.findMany.mockResolvedValue([]);

      const result = await service.obtenerPlanillaMensual(2025, 1);
      
      expect(result.matriz[0].dias[1].estado).toBe('FERIADO');
      // 4 y 5 de Enero de 2025 fueron fin de semana
      expect(result.matriz[0].dias[4].estado).toBe('FIN_SEMANA');
      expect(result.matriz[0].dias[5].estado).toBe('FIN_SEMANA');
    });

    it('debe identificar novedades', async () => {
      mockPrismaService.observador.findMany.mockResolvedValue([{ id: 'obs1', nombre: 'Juan' }]);
      mockPrismaService.feriado.findMany.mockResolvedValue([]);
      mockPrismaService.observadorNovedad.findMany.mockResolvedValue([{
        observadorId: 'obs1',
        fechaInicio: new Date('2025-01-10T00:00:00Z'),
        fechaFin: new Date('2025-01-12T23:59:59Z'),
        tipoNovedad: { afectaPresentismo: true, codigo: 'LICENCIA', descripcion: 'Licencia' }
      }]);
      mockPrismaService.marea.findMany.mockResolvedValue([]);

      const result = await service.obtenerPlanillaMensual(2025, 1);
      
      expect(result.matriz[0].dias[10].estado).toBe('NOVEDAD');
      expect(result.matriz[0].dias[11].estado).toBe('NOVEDAD');
      expect(result.matriz[0].dias[12].estado).toBe('NOVEDAD');
      expect(result.matriz[0].totales.novedades).toBeGreaterThan(0);
    });
  });

  describe('exportToExcel', () => {
    it('debe generar un workbook de Excel', async () => {
      mockPrismaService.observador.findMany.mockResolvedValue([{ id: 'obs1', nombre: 'Juan' }]);
      mockPrismaService.feriado.findMany.mockResolvedValue([]);
      mockPrismaService.observadorNovedad.findMany.mockResolvedValue([]);
      mockPrismaService.marea.findMany.mockResolvedValue([]);

      const workbook = await service.exportToExcel(2025, 1);
      
      expect(workbook).toBeDefined();
      expect(workbook.worksheets.length).toBeGreaterThan(0);
    });
  });

  describe('obtenerPlanillaFrancos', () => {
    const obsPrincipal = {
      id: 'obs1',
      nombre: 'Juan',
      apellido: 'Pérez',
      codigoInterno: 101,
      tipoObservador: 'OBSERVADOR',
      tipoContrato: 'LEY_MARCO',
    };

    it('debe incluir observadores que navegaron aunque tengan 0 francos en el mes', async () => {
      mockPrismaService.observador.findMany.mockResolvedValue([obsPrincipal]);
      mockPrismaService.feriado.findMany.mockResolvedValue([]);
      mockPrismaService.observadorNovedad.findMany.mockResolvedValue([]);
      // Lunes 06/01/2025 al Jueves 09/01/2025 (todos días hábiles)
      mockPrismaService.marea.findMany.mockResolvedValue([
        {
          id: 'm1',
          tipoMarea: 'MC',
          nroMarea: 10,
          anioMarea: 2025,
          observadorPrincipalId: 'obs1',
          fechaInicioObservador: new Date('2025-01-06T03:00:00Z'),
          fechaFinObservador: new Date('2025-01-09T03:00:00Z'),
          inicioValidado: true,
          finValidado: true,
          estadoActual: { codigo: 'PROTOCOLIZADA' },
          buque: { id: 'b1', nombreBuque: 'B/P Prueba' },
          etapas: [
            {
              nroEtapa: 1,
              fechaZarpada: new Date('2025-01-06T03:00:00Z'),
              fechaArribo: new Date('2025-01-09T03:00:00Z'),
              puertoZarpada: { esLocal: true, nombre: 'Mar del Plata' },
              puertoArribo: { esLocal: true, nombre: 'Mar del Plata' },
              observadores: [],
            },
          ],
        },
      ]);

      const result = await service.obtenerPlanillaFrancos(2025, 1);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].codigoMarea).toBe('MC-10-25');
      expect(result.items[0].francosMes).toBe(0);
      expect(result.items[0].francosTotalesMarea).toBe(0);
      expect(result.items[0].enCurso).toBe(false);
    });

    it('debe acumular francos del mes y francos totales de una marea que cruza de mes', async () => {
      mockPrismaService.observador.findMany.mockResolvedValue([obsPrincipal]);
      // Feriado 25/12/2024 y 01/01/2025
      mockPrismaService.feriado.findMany.mockResolvedValue([
        { fecha: new Date('2024-12-25T03:00:00Z'), nombre: 'Navidad' },
        { fecha: new Date('2025-01-01T03:00:00Z'), nombre: 'Año Nuevo' },
      ]);
      mockPrismaService.observadorNovedad.findMany.mockResolvedValue([]);
      // Marea del 24/12/2024 al 05/01/2025:
      // Dic 2024: 25 (feriado), 28 (sáb), 29 (dom) -> 3 francos
      // Ene 2025: 01 (feriado), 04 (sáb), 05 (dom) -> 3 francos
      // Total marea -> 6 francos
      mockPrismaService.marea.findMany.mockResolvedValue([
        {
          id: 'm2',
          tipoMarea: 'MC',
          nroMarea: 99,
          anioMarea: 2024,
          observadorPrincipalId: 'obs1',
          fechaInicioObservador: new Date('2024-12-24T03:00:00Z'),
          fechaFinObservador: new Date('2025-01-05T03:00:00Z'),
          inicioValidado: true,
          finValidado: true,
          estadoActual: { codigo: 'FINALIZADA' },
          buque: { id: 'b1', nombreBuque: 'B/P Sur' },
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
        },
      ]);

      const result = await service.obtenerPlanillaFrancos(2025, 1);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].francosMes).toBe(3);
      expect(result.items[0].francosTotalesMarea).toBe(6);
      expect(result.items[0].esSecundario).toBe(false);
      expect(result.items[0].detalleFrancos).toHaveLength(6);
      expect(result.items[0].detalleFrancos.find(d => d.fecha === '2024-12-25')).toMatchObject({
        feriadoNombre: 'Navidad',
        esFinSemana: false,
        enMesSeleccionado: false,
      });
      expect(result.items[0].detalleFrancos.find(d => d.fecha === '2025-01-01')).toMatchObject({
        feriadoNombre: 'Año Nuevo',
        esFinSemana: false,
        enMesSeleccionado: true,
      });
    });

    it('debe incluir observadores secundarios evaluando únicamente sus etapas', async () => {
      const obsSec = { ...obsPrincipal, id: 'obs2', nombre: 'María', apellido: 'Gómez', codigoInterno: 102 };
      mockPrismaService.observador.findMany.mockResolvedValue([obsSec]);
      mockPrismaService.feriado.findMany.mockResolvedValue([]);
      mockPrismaService.observadorNovedad.findMany.mockResolvedValue([]);
      mockPrismaService.marea.findMany.mockResolvedValue([
        {
          id: 'm3',
          tipoMarea: 'CI',
          nroMarea: 5,
          anioMarea: 2025,
          observadorPrincipalId: 'obs1',
          fechaInicioObservador: new Date('2025-01-04T03:00:00Z'),
          fechaFinObservador: new Date('2025-01-12T03:00:00Z'),
          inicioValidado: true,
          finValidado: true,
          estadoActual: { codigo: 'FINALIZADA' },
          buque: { id: 'b2', nombreBuque: 'B/I Eduardo Holmberg' },
          etapas: [
            {
              nroEtapa: 1,
              fechaZarpada: new Date('2025-01-04T03:00:00Z'),
              fechaArribo: new Date('2025-01-05T03:00:00Z'),
              observadores: [],
            },
            {
              nroEtapa: 2,
              fechaZarpada: new Date('2025-01-10T03:00:00Z'),
              fechaArribo: new Date('2025-01-12T03:00:00Z'), // Sáb 11 y Dom 12 -> 2 francos
              observadores: [{ observadorId: 'obs2' }],
            },
          ],
        },
      ]);

      const result = await service.obtenerPlanillaFrancos(2025, 1);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].esSecundario).toBe(true);
      expect(result.items[0].francosMes).toBe(2);
      expect(result.items[0].francosTotalesMarea).toBe(2);
    });
  });

  describe('exportFrancosToExcel', () => {
    it('debe generar un workbook de Excel para la planilla de francos', async () => {
      mockPrismaService.observador.findMany.mockResolvedValue([]);
      mockPrismaService.marea.findMany.mockResolvedValue([]);

      const workbook = await service.exportFrancosToExcel(2025, 1);

      expect(workbook).toBeDefined();
      expect(workbook.worksheets).toHaveLength(1);
      expect(workbook.worksheets[0].name).toBe('Francos 01-2025');
    });
  });
});
