import * as fs from 'fs';
import { BadRequestException } from '@nestjs/common';
import { IngestaMareaService } from './ingesta-marea.service';
import { calcularCapturas } from '../obs-domain';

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

    it('valida el archivo real de langostino fresquero y sus referencias internas (Niveles 1-3)', () => {
        const ruta = 'd:\\Tmp\\Borrar\\Datos de prueba\\Graciela I 102-26 Langostino Fresquero\\OBS_2026-102_03137_20261212-1533.marea.json';
        if (!fs.existsSync(ruta)) return;

        const buf = fs.readFileSync(ruta);
        const parsed = service.validarEstructuraYReferencias(buf);
        expect(parsed.marea.anioInidep).toBe(2026);
        expect(parsed.marea.numeroInidep).toBe(102);
        expect(parsed.marea.tipoArte).toBe('arrastre');
        expect(parsed.marea.tipoBuque).toBe('fresquero');
    });

    it('reproduce exactamente los cálculos de captura de ejemplo-marea.json (Criterio de aceptación 1)', () => {
        const ruta = 'D:\\Desarrollo\\_PROYECTOS\\OBS2026\\docs\\integracion-sigma\\ejemplo-marea.json';
        if (!fs.existsSync(ruta)) return;

        const buf = fs.readFileSync(ruta);
        const parsed = service.validarEstructuraYReferencias(buf);
        for (const etapa of parsed.marea.etapas) {
            for (const lance of etapa.lances) {
                const res = calcularCapturas(
                    lance.capturas.map((c: any) => ({
                        tipoDatoCaptura: c.tipoDatoCaptura,
                        datoCapturaX100: c.datoCapturaX100,
                        tipoDatoDescarte: c.tipoDatoDescarte,
                        datoDescarteX100: c.datoDescarteX100,
                        piezas: c.piezas,
                    })),
                    lance.capturaTotalG,
                );
                lance.capturas.forEach((c: any, idx: number) => {
                    expect(res.items[idx].capturaG).toBe(c.calculado.capturaG);
                    expect(res.items[idx].descarteG).toBe(c.calculado.descarteG);
                });
            }
        }
    });
});
