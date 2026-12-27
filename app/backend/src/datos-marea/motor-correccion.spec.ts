import * as fs from 'fs';
import * as path from 'path';
import {
    cambiarFactor, convertirDescartes, desplazarFechas, guardarProduccionDelDia, recalcularPesos, reemplazarEspecie, unificarArtes,
} from './acciones-masivas';
import { ENTIDADES, MODELO_ARTES } from './campos-editables';
import { CambioDeFila, Estado, Fila, MotorCorreccion, estadoDe, filaAJson } from './motor-correccion';
import { volcarMarea } from './volcado-marea';

/* eslint-disable @typescript-eslint/no-explicit-any */
const RAIZ = path.join(__dirname, '..', '..', '..', '..');
const EJEMPLO = fs.readFileSync(path.join(RAIZ, 'packages', 'obs-domain', 'contrato', 'ejemplo-marea.json'), 'utf-8');
const LOTE = 'lote';
const NOTA = 'navegando';
const SIN_USAR = '99999999-9999-4999-8999-999999999999';
const dia = (texto: string) => new Date(`${texto}T00:00:00.000Z`);

/** El estado de la marea de ejemplo, con los catálogos ya conciliados. */
function ejemplo(cambiar: (marea: any) => void = () => undefined): Estado {
    const { marea, catalogos } = JSON.parse(EJEMPLO);
    cambiar(marea);
    const mapa = (filas: any[]) => new Map<string, string>(filas.map((f) => [f.id, f.id]));
    const { filas } = volcarMarea(marea, LOTE, {
        especie: mapa(catalogos.especies), puerto: mapa(catalogos.puertos), arte: mapa(catalogos.artes), producto: mapa(catalogos.productos),
    });
    return estadoDe(filas as Map<string, Fila[]>);
}

const foto = (motor: MotorCorreccion) =>
    [...ENTIDADES.keys(), MODELO_ARTES].map((modelo) => [modelo, motor.filas(modelo).map((f) => JSON.stringify(filaAJson(modelo, f))).sort()]);
const estadoActual = (motor: MotorCorreccion): Estado =>
    new Map([...ENTIDADES.keys(), MODELO_ARTES].map((m) => [m, new Map(motor.filas(m).map((f) => [f.id ?? f.arteId ?? f.lanceId ?? f.loteId, f]))]));

/** Hace la operación, comprueba que deja la marea sana y que, deshecha, vuelve a ser la misma. */
function hacerYDeshacer(antes: Estado, hacer: (motor: MotorCorreccion) => unknown): { motor: MotorCorreccion; cambios: CambioDeFila[] } {
    const original = foto(new MotorCorreccion(LOTE, antes));
    const motor = new MotorCorreccion(LOTE, antes);
    hacer(motor);
    expect(motor.conflictos()).toEqual([]);
    // El historial se guarda como JSON
    const cambios = JSON.parse(JSON.stringify(motor.cambios())) as CambioDeFila[];
    expect(cambios.length).toBeGreaterThan(0);
    expect(foto(new MotorCorreccion(LOTE, antes))).toEqual(original);
    const vuelta = new MotorCorreccion(LOTE, estadoActual(motor));
    vuelta.deshacer(cambios);
    expect(foto(vuelta)).toEqual(original);
    return { motor, cambios };
}

const una = (e: Estado, modelo: string): Fila => [...e.get(modelo)!.values()][0];

describe('Motor de corrección', () => {
    const base = ejemplo();
    const lance = una(base, 'ImpLance');
    const muestra = una(base, 'ImpMuestra');
    const captura = una(base, 'ImpCaptura');
    const etapa = una(base, 'ImpEtapaObservada');
    const producto = una(base, 'ImpMareaProducto');
    const red = una(base, 'ImpRed');

    describe('cada operación se hace, se deshace y deja la marea idéntica', () => {
        const casos: [string, (m: MotorCorreccion) => unknown][] = [
            ['modificar la marea', (m) => m.guardar('imp_mareas_datos', LOTE, null, { observador: 'Otra persona' })],
            ['un lance con sus datos de arrastre y capturas', (m) =>
                m.guardar('imp_lances', lance.id, null, { capturaTotalG: 1, arrastre: { redId: null }, capturas: [{ id: captura.id, datoCapturaX100: 5 }] })],
            ['un lance nuevo', (m) => m.guardar('imp_lances', null, null, { nroLance: 2, arteId: lance.arteId, fecha: '2026-03-02', capturas: [{ especieId: SIN_USAR, tipoDatoCaptura: 0, datoCapturaX100: 100 }] })],
            ['una muestra con tallas y estadíos', (m) =>
                m.guardar('imp_muestras', muestra.id, null, { conEstadio: true, frecuencias: [{ tallaX10: 300, machos: 2 }], frecuenciasEstadio: [{ tallaX10: 300, sexo: 1, estadio: 2, cantidad: 2 }] })],
            ['ejemplares con contenido gástrico', (m) =>
                m.guardar('imp_muestras', muestra.id, null, { ejemplares: [{ sexo: 1, largoTotalMm: 300, contenidoGastrico: [{ grupoCodigo: 'CRU', piezas: 2 }] }] })],
            ['borrar un lance', (m) => m.eliminar('imp_lances', lance.id)],
            ['borrar una muestra', (m) => m.eliminar('imp_muestras', muestra.id)],
            ['agregar y quitar un equipo', (m) => m.eliminar('imp_equipos_buque', una(base, 'ImpEquipoBuque').id)],
            ['una nota de la bitácora', (m) => m.guardar('imp_notas_bitacora', null, null, { fecha: '2026-03-02', texto: 'Mar calmo' })],
            ['un día sin pesca', (m) => m.guardar('imp_jornadas_sin_pesca', null, null, { fecha: '2026-03-02', nota: NOTA })],
            ['reemplazar una especie', (m) => reemplazarEspecie(m, captura.especieId, SIN_USAR)],
            ['mover fechas', (m) => desplazarFechas(m, 1, 1, 1)],
            ['corregir un factor', (m) => cambiarFactor(m, producto.id, { factorConversionX100: 200 }, null)],
            ['un factor nuevo desde una fecha', (m) => cambiarFactor(m, producto.id, { factorConversionX100: 200 }, dia('2026-03-01'))],
            ['la producción de un día', (m) => guardarProduccionDelDia(m, '2026-03-02', null, [{ mareaProductoId: producto.id, categoria: 'M', pesoG: 1000 }])],
            ['recalcular pesos', (m) => recalcularPesos(m, undefined, () => [{ sexo: 0, paramA: '0.01', paramB: '3', tipoMedida: 'LT' }])],
        ];
        it.each(casos)('%s', (_, hacer) => void hacerYDeshacer(base, hacer));
    });

    it('sin cambios no hay nada que guardar', () => {
        const motor = new MotorCorreccion(LOTE, base);
        const { id: _, ...datos } = filaAJson('ImpCaptura', captura);
        motor.guardar('imp_capturas', captura.id, null, { datoCapturaX100: datos.datoCapturaX100, numeroOrden: datos.numeroOrden });
        expect(motor.cambios()).toEqual([]);
    });

    it('solo acepta los datos del contrato, con su tipo y sus límites', () => {
        const guardar = (datos: Fila) => () => new MotorCorreccion(LOTE, base).guardar('imp_lances', lance.id, null, datos);
        expect(guardar({ inventado: 1 })).toThrow(/«inventado» no se puede corregir/);
        expect(guardar({ loteId: 'otro' })).toThrow(/no se puede corregir/);
        expect(guardar({ horaIni: 1500 })).toThrow(/entre 0 y 1439/);
        expect(guardar({ nroLance: 'uno' })).toThrow(/número entero/);
        expect(guardar({ fecha: '2026-02-30' })).toThrow(/calendario/);
        expect(guardar({ comentarios: 'x'.repeat(501) })).toThrow(/500/);
        expect(guardar({ potera: {} })).toThrow(/no corresponde al arte/);
    });

    it('un lance nuevo toma la etapa de su fecha y trae los datos de su arte', () => {
        const { motor } = hacerYDeshacer(base, (m) => m.guardar('imp_lances', null, null, { nroLance: 2, arteId: lance.arteId, fecha: '2026-03-02' }));
        const nuevo = motor.filas('ImpLance').find((l) => l.nroLance === 2)!;
        expect(nuevo.etapaId).toBe(etapa.id);
        expect(motor.fila('ImpLanceArrastre', nuevo.id)).toBeDefined();
        expect(motor.fila('ImpLancePotera', nuevo.id)).toBeUndefined();
        expect(() => motor.guardar('imp_lances', null, null, { nroLance: 3, arteId: lance.arteId, fecha: '2030-01-01' })).toThrow(/ninguna etapa/);
    });

    it('la misma talla conserva su registro', () => {
        const antes = [...base.get('ImpMuestraDetalleTalla')!.values()];
        const { cambios } = hacerYDeshacer(base, (m) =>
            m.guardar('imp_muestras', muestra.id, null, { frecuencias: antes.map((t, i) => ({ tallaX10: t.tallaX10, machos: t.machos + (i ? 0 : 1) })) }));
        expect(cambios).toHaveLength(1);
        expect(cambios[0]).toMatchObject({ accion: 'modificacion', campo: 'machos', registroId: antes[0].id });
    });

    it('no deja borrar lo que está en uso y dice dónde', () => {
        const motor = new MotorCorreccion(LOTE, base);
        expect(() => motor.eliminar('imp_redes', red.id)).toThrow(/se usa en lance 1/);
        expect(() => motor.eliminar('imp_etapas_observadas', etapa.id)).toThrow(/lance 1/);
        expect(() => motor.eliminar('imp_mareas_productos', producto.id)).toThrow(/producción del 01\/03\/2026/);
        expect(() => motor.guardar('imp_mareas_datos', LOTE, null, { artes: [SIN_USAR] })).toThrow(/arte de pesca/);
    });

    it('dice qué se pierde con un lance; su producción queda como la del día', () => {
        const motor = new MotorCorreccion(LOTE, base);
        expect(motor.eliminar('imp_lances', lance.id)).toMatchObject({ capturas: 4, muestras: 1, ejemplares: 1, produccionSinLance: 1 });
        expect(motor.filas('ImpProduccion')[0].lanceId).toBeNull();
    });

    it('en poteras, los blocks se borran con el lance', () => {
        const motor = new MotorCorreccion(LOTE, ejemplo((m) => (m.tipoArte = 'poteras')));
        expect(motor.eliminar('imp_lances', lance.id)).toMatchObject({ produccion: 1 });
        expect(motor.filas('ImpProduccion')).toEqual([]);
    });

    it('señala lo que quedaría repetido o apuntando a algo que no existe', () => {
        const repetida = new MotorCorreccion(LOTE, base);
        const [a, b] = repetida.filas('ImpCaptura');
        reemplazarEspecie(repetida, a.especieId, b.especieId);
        expect(repetida.conflictos().join()).toMatch(/quedaría repetido/);
        const suelta = new MotorCorreccion(LOTE, base);
        suelta.guardar('imp_lances', lance.id, null, { arrastre: { redId: SIN_USAR } });
        expect(suelta.conflictos().join()).toMatch(/no existe \(red\)/);
    });

    it('no deshace si después se tocó lo mismo', () => {
        const primera = new MotorCorreccion(LOTE, base);
        primera.guardar('imp_lances', lance.id, null, { capturaTotalG: 1 });
        const segunda = new MotorCorreccion(LOTE, estadoActual(primera));
        segunda.guardar('imp_lances', lance.id, null, { capturaTotalG: 2 });
        expect(() => new MotorCorreccion(LOTE, estadoActual(segunda)).deshacer(primera.cambios())).toThrow(/posteriores.*lance 1/);

        const alta = new MotorCorreccion(LOTE, base);
        const id = alta.guardar('imp_redes', null, null, { nombre: 'Otra', arteId: red.arteId });
        const uso = new MotorCorreccion(LOTE, estadoActual(alta));
        uso.guardar('imp_lances', lance.id, null, { arrastre: { redId: id } });
        expect(() => new MotorCorreccion(LOTE, estadoActual(uso)).deshacer(alta.cambios())).toThrow(/posteriores/);
    });

    describe('Acciones masivas', () => {
        it('unifica redes de la misma arte', () => {
            const dos = new MotorCorreccion(LOTE, base);
            const otra = dos.guardar('imp_redes', null, null, { nombre: 'Otra', arteId: red.arteId });
            const { motor } = hacerYDeshacer(estadoActual(dos), (m) => unificarArtes(m, 'red', otra, [red.id]));
            expect(motor.filas('ImpRed').map((r) => r.id)).toEqual([otra]);
            expect(motor.filas('ImpLanceArrastre')[0].redId).toBe(otra);
        });

        it('un factor desde una fecha conserva el anterior en desuso', () => {
            const { motor } = hacerYDeshacer(base, (m) => cambiarFactor(m, producto.id, { factorConversionX100: 200 }, dia('2026-03-02')));
            expect(motor.filas('ImpMareaProducto').map((p) => [p.factorConversionX100, p.enDesuso])).toEqual([[producto.factorConversionX100, true], [200, false]]);
            expect(motor.filas('ImpProduccion')[0].mareaProductoId).toBe(producto.id);
        });

        it('mueve el lance con su producción y sus muestras', () => {
            const { motor } = hacerYDeshacer(base, (m) => desplazarFechas(m, 1, 1, 1));
            expect(motor.fila('ImpLance', lance.id)!.fecha).toEqual(dia('2026-03-02'));
            expect(motor.filas('ImpProduccion')[0].fecha).toEqual(dia('2026-03-02'));
        });

        it('corrige la unidad del descarte o lo pasa al equivalente', () => {
            const kg = ejemplo((m) => {
                const l = m.etapas[0].lances[0];
                l.capturaTotalG = 1_000_000;
                l.capturas = [{ ...l.capturas[0], tipoDatoCaptura: 0, datoCapturaX100: 50_000, tipoDatoDescarte: 0, datoDescarteX100: 2_000 }];
            });
            const dato = (conservar: boolean) => {
                const c = hacerYDeshacer(kg, (m) => convertirDescartes(m, [lance.id], 1, conservar)).motor.filas('ImpCaptura')[0];
                return [c.tipoDatoDescarte, c.datoDescarteX100];
            };
            expect(dato(true)).toEqual([1, 2_000]); // 20 kg era 20 %
            expect(dato(false)).toEqual([1, 400]); // 20 kg de 500 kg es 4 %
        });
    });
});
