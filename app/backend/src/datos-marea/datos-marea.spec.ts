import { BadRequestException } from '@nestjs/common';
import { IngestaMareaService } from './ingesta-marea.service';

describe('IngestaMareaService - Validación de contrato OBS 2027 (Niveles 1-3)', () => {
    let service: IngestaMareaService;

    beforeEach(() => {
        const prismaMock = {} as any;
        const validacionMock = {} as any;
        service = new IngestaMareaService(prismaMock, validacionMock);
    });

    it('rechaza un archivo que no es JSON válido (Nivel 1)', () => {
        expect(() => service.validarEstructuraYReferencias(Buffer.from('{no-json', 'utf-8'))).toThrow(BadRequestException);
    });

    it('rechaza un archivo con formato desconocido (Nivel 1)', () => {
        const buf = Buffer.from(JSON.stringify({ formato: 'otro', version: 1 }), 'utf-8');
        expect(() => service.validarEstructuraYReferencias(buf)).toThrow(BadRequestException);
    });

    it('rechaza una versión de formato desconocida (Nivel 1)', () => {
        const buf = Buffer.from(JSON.stringify({ formato: 'obs2027.marea', version: 99 }), 'utf-8');
        expect(() => service.validarEstructuraYReferencias(buf)).toThrow(BadRequestException);
    });

    it('rechaza un archivo que no cumple el JSON Schema v1 (Nivel 2)', () => {
        const buf = Buffer.from(
            JSON.stringify({
                formato: 'obs2027.marea',
                version: 1,
                generado: '2026-12-12T12:00:00-03:00',
                aplicacion: { nombre: 'OBS 2027', version: '0.35.0' },
                catalogos: {},
                marea: {},
            }),
            'utf-8',
        );
        expect(() => service.validarEstructuraYReferencias(buf)).toThrow(BadRequestException);
    });

    it.todo('valida y carga mareas reales de arrastre, palangre y calamar (formato 2 en adelante)');
});
