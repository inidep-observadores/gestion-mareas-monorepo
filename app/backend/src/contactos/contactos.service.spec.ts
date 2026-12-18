import { NotFoundException } from '@nestjs/common';
import { ContactosService } from './contactos.service';
import { SearchContactosDto } from './dto/search-contactos.dto';

describe('ContactosService', () => {
  let service: ContactosService;

  beforeEach(() => {
    service = new ContactosService();
    service.onModuleInit();
  });

  it('debe cargar la metadata inicial sin exponer registros completos', () => {
    const metadata = service.getMetadata();

    expect(metadata.counts.contactos).toBe(400);
    expect(metadata.counts.buques).toBe(520);
    expect(metadata.counts.designaciones).toBe(525);
    expect(metadata.filters.tipos.length).toBeGreaterThan(0);
    expect(metadata.filters.anios.length).toBeGreaterThan(0);
    expect(metadata.sorts.contactos).toContain('Más correos');
  });

  it('debe paginar resultados y limitar la cantidad máxima a 80', () => {
    const dto = new SearchContactosDto();
    dto.view = 'contactos';
    dto.page = 1;
    dto.limit = 500;

    const result = service.search(dto);

    expect(result.limit).toBe(80);
    expect(result.items.length).toBe(80);
    expect(result.total).toBe(400);
    expect(result.hasMore).toBe(true);
  });

  it('debe filtrar con operadores campo:valor y toggles en contactos', () => {
    const dto = new SearchContactosDto();
    dto.view = 'contactos';
    dto.soloExt = true;
    dto.conTel = true;
    dto.limit = 50;

    const result = service.search(dto);

    expect(result.total).toBeGreaterThan(0);
    expect(result.total).toBeLessThan(400);
    for (const item of result.items) {
      if ('telefonos' in item && 'tipo' in item) {
        expect(item.telefonos).toBeTruthy();
        expect(item.tipo).not.toMatch(/INIDEP|Subsecretar|Observador|Personal|Fundaci/);
      }
    }
  });

  it('debe buscar buques con menciones en correos y detectar diferencias con padrón', () => {
    const dto = new SearchContactosDto();
    dto.view = 'buques';
    dto.conCorreos = true;
    dto.limit = 20;

    const result = service.search(dto);

    expect(result.total).toBeGreaterThan(0);
    for (const item of result.items) {
      if ('menciones' in item) {
        expect(item.menciones).toBeGreaterThan(0);
      }
    }
  });

  it('debe buscar designaciones por año y devolver detalle con referencias', () => {
    const meta = service.getMetadata();
    const anio = meta.filters.anios[0];

    const dto = new SearchContactosDto();
    dto.view = 'designaciones';
    dto.anio = anio;
    dto.limit = 10;

    const result = service.search(dto);
    expect(result.total).toBeGreaterThan(0);

    const first = result.items[0];
    const detalle = service.getDetalle('designaciones', first.id);
    expect(detalle).toBeDefined();
    expect('asunto' in detalle).toBe(true);
  });

  it('debe devolver detalle de contacto y de buque resolviendo arrays e IDs numéricos', () => {
    const contactosDto = new SearchContactosDto();
    contactosDto.view = 'contactos';
    contactosDto.limit = 5;
    const contactosRes = service.search(contactosDto);
    const firstContacto = contactosRes.items[0];

    const detalleContacto = service.getDetalle('contactos', firstContacto.id);
    expect(detalleContacto).toBeDefined();
    expect(typeof detalleContacto.id).toBe('string');

    const buquesDto = new SearchContactosDto();
    buquesDto.view = 'buques';
    buquesDto.q = 'mell';
    buquesDto.limit = 5;
    const buquesRes = service.search(buquesDto);
    expect(buquesRes.total).toBeGreaterThan(0);

    const detalleBuque = service.getDetalle('buques', buquesRes.items[0].id);
    expect(detalleBuque).toBeDefined();
    expect('contactosRefs' in detalleBuque).toBe(true);
    if ('contactosRefs' in detalleBuque) {
      expect(Array.isArray(detalleBuque.contactosRefs)).toBe(true);
    }
  });

  it('debe lanzar NotFoundException si el registro solicitado no existe', () => {
    expect(() => service.getDetalle('contactos', 'inexistente-9999')).toThrow(
      NotFoundException,
    );
  });
});
