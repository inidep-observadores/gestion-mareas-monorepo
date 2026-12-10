import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { DateTime } from 'luxon';
import { PrismaService } from '../../prisma/prisma.service';
import { DateUtils } from '../../common/utils/date.utils';
import { CreateFeriadoDto } from './dto/create-feriado.dto';

@Injectable()
export class FeriadosService {
  private readonly logger = new Logger(FeriadosService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Normaliza una fecha de feriado al inicio del día (00:00:00) en la zona horaria de la aplicación.
   */
  private parseFechaFeriado(fecha: string): Date {
    const tz = DateUtils.getTimezone();
    const dt = DateTime.fromISO(fecha, { zone: tz }).startOf('day');
    return dt.isValid ? dt.toJSDate() : DateUtils.parseToAppZone(fecha);
  }

  async findAll() {
    return this.prisma.feriado.findMany({
      orderBy: { fecha: 'asc' },
    });
  }

  async findByYear(year: number) {
    const tz = DateUtils.getTimezone();
    const startOfYear = DateTime.fromObject({ year, month: 1, day: 1 }, { zone: tz }).startOf('day').toJSDate();
    const endOfYear = DateTime.fromObject({ year, month: 12, day: 31 }, { zone: tz }).endOf('day').toJSDate();

    return this.prisma.feriado.findMany({
      where: {
        fecha: {
          gte: startOfYear,
          lte: endOfYear,
        },
      },
      orderBy: { fecha: 'asc' },
    });
  }

  async create(createFeriadoDto: CreateFeriadoDto) {
    return this.prisma.feriado.create({
      data: {
        fecha: this.parseFechaFeriado(createFeriadoDto.fecha),
        nombre: createFeriadoDto.nombre,
        tipo: createFeriadoDto.tipo,
        origen: createFeriadoDto.origen || 'MANUAL',
      },
    });
  }

  async update(fecha: string, updateFeriadoDto: Partial<CreateFeriadoDto>) {
    return this.prisma.feriado.update({
      where: { fecha: this.parseFechaFeriado(fecha) },
      data: {
        nombre: updateFeriadoDto.nombre,
        tipo: updateFeriadoDto.tipo,
        origen: updateFeriadoDto.origen,
      },
    });
  }

  async delete(fecha: string) {
    return this.prisma.feriado.delete({
      where: { fecha: this.parseFechaFeriado(fecha) },
    });
  }

  async sincronizarConApi(year: number) {
    try {
      this.logger.log(`Sincronizando feriados del año ${year} desde API externa...`);
      const response = await fetch(`https://api.argentinadatos.com/v1/feriados/${year}`);

      if (!response.ok) {
        throw new HttpException(`Error al consultar API: ${response.statusText}`, HttpStatus.BAD_GATEWAY);
      }

      const feriadosApi = await response.json();
      let sincronizados = 0;

      for (const f of feriadosApi) {
        const fechaNormalizada = this.parseFechaFeriado(f.fecha);
        await this.prisma.feriado.upsert({
          where: { fecha: fechaNormalizada },
          update: {
            nombre: f.nombre,
            tipo: f.tipo,
            origen: 'API',
          },
          create: {
            fecha: fechaNormalizada,
            nombre: f.nombre,
            tipo: f.tipo,
            origen: 'API',
          },
        });
        sincronizados++;
      }

      this.logger.log(`Sincronización completada. ${sincronizados} feriados procesados para ${year}.`);
      return { message: 'Sincronización exitosa', count: sincronizados, year };
    } catch (error) {
      this.logger.error(`Error sincronizando feriados: ${error.message}`, error.stack);
      throw error;
    }
  }
}
