import { distribucionesTallas, resumirMarea, tablaAreas, tablaEspecies, tablaProduccion } from './calculos';
import { armarDatosInforme, type MareaParaInforme } from './datos-informe';
import { redactarResumen, type Parrafo } from './narrativa';
import type { EspecieInforme, EtapaInforme, LanceInforme, MuestraInforme, ProduccionInforme } from './tipos';

const especie = (id: string, codigoInidep: string, nombreVulgar: string): EspecieInforme => ({
    id,
    codigoInidep,
    nombreVulgar,
    nombreCientifico: `Cientifico ${id}`,
});
const merluza = especie('mer', '7210040101', 'Merluza común');
const langostino = especie('lan', '5139030101', 'Langostino');
const calamar = especie('cal', '5702150101', 'Calamar');

const captura = (e: EspecieInforme, capturaKg: number, descarteKg = 0, piezas = 0) => ({ especie: e, capturaKg, descarteKg, piezas });
const lance = (datos: Partial<LanceInforme> = {}): LanceInforme => ({
    numero: 1,
    fecha: '2026-03-01',
    cuadrado: '4159',
    posicion: null,
    horas: 2,
    anzuelos: null,
    capturas: [],
    muestras: [],
    ...datos,
});
const etapa = (datos: Partial<EtapaInforme> = {}): EtapaInforme => ({
    numero: 1,
    tipo: 'EC',
    puertoZarpada: 'Mar del Plata',
    puertoArribo: 'Mar del Plata',
    fechaZarpada: '2026-03-01',
    fechaArribo: '2026-03-05',
    especieObjetivo: merluza,
    lances: [],
    produccion: [],
    ...datos,
});
const produccion = (e: EspecieInforme, kg: number, factor = 2, producto = 'HGT'): ProduccionInforme => ({
    especie: e,
    producto,
    categoria: null,
    kg,
    factor,
});
const muestra = (e: EspecieInforme, machos: number, hembras: number, descarte = false, talla = 30): MuestraInforme => ({
    especie: e,
    descarte,
    modoMedicion: 0,
    frecuencias: [{ talla, machos, hembras, indeterminados: 0 }],
});

const texto = (parrafos: Parrafo[]) => parrafos.map((p) => p.map((t) => t.texto).join(''));
const redactar = (...etapas: EtapaInforme[]) => texto(redactarResumen(resumirMarea(etapas)));

describe('Tablas del informe final', () => {
    const lances = [
        lance({ capturas: [captura(merluza, 1000, 100, 50), captura(calamar, 10)], anzuelos: 5000 }),
        lance({ numero: 2, fecha: '2026-03-01', cuadrado: '4260', horas: 3, anzuelos: 3000, capturas: [captura(merluza, 500)] }),
    ];

    it('suma por especie con sus lances, días y horas, de mayor a menor', () => {
        const { filas, total } = tablaEspecies(lances);
        expect(filas.map((f) => f.especie.id)).toEqual(['mer', 'cal']);
        expect(filas[0]).toMatchObject({ capturaKg: 1500, descarteKg: 100, lances: 2, dias: 1, horas: 5, piezas: 50 });
        expect(filas[0].porcentajeDescarte).toBeCloseTo(6.667, 3);
        expect(filas[0].capturaPorMilAnzuelos).toBeCloseTo(187.5);
        expect(total).toMatchObject({ capturaKg: 1510, lances: 2, dias: 1, horas: 5, anzuelos: 8000 });
    });

    it('agrupa por cuadrado y junta los lances sin posición', () => {
        const { filas } = tablaAreas([...lances, lance({ numero: 3, cuadrado: null })]);
        expect(filas.map((f) => [f.area, f.lances])).toEqual([['4159', 1], ['4260', 1], ['S/D', 1]]);
    });

    it('muestra todos los factores de un mismo producto', () => {
        const filas = tablaProduccion([produccion(merluza, 100, 2), produccion(merluza, 50, 2.1)]);
        expect(filas).toEqual([expect.objectContaining({ kg: 150, factores: [2, 2.1] })]);
    });
});

describe('Distribución de tallas', () => {
    const lances = (...muestras: MuestraInforme[]) => [lance({ capturas: [captura(merluza, 100)], muestras })];

    it('usa la suma real de cuadrados y los juveniles bajo la talla límite', () => {
        const [d] = distribucionesTallas(lances(muestra(merluza, 10, 0, false, 30), muestra(merluza, 0, 10, false, 40)));
        const total = d.filas.find((f) => f.sexo === 'Total')!;
        expect(total).toMatchObject({ n: 20, media: 35, sumaX: 700, sumaX2: 25000, porcentajeJuveniles: 50 });
        expect(d.filas.map((f) => f.sexo)).toEqual(['Machos', 'Hembras', 'Indeterminado', 'Total']);
        expect(d.curva).toEqual([
            { talla: 30, machos: 50, hembras: 0, indeterminados: 0 },
            { talla: 40, machos: 0, hembras: 50, indeterminados: 0 },
        ]);
    });

    it('omite las muestras de menos de 10 ejemplares y separa captura de descarte', () => {
        const d = distribucionesTallas(lances(muestra(merluza, 5, 4), muestra(merluza, 10, 0, true)));
        expect(d.map((x) => x.descarte)).toEqual([true]);
    });

    it('informa solo el total si un sexo tiene menos de 10, salvo en el langostino', () => {
        expect(distribucionesTallas(lances(muestra(merluza, 20, 3)))[0].filas.map((f) => f.sexo)).toEqual(['Indeterminado', 'Total']);
        const [d] = distribucionesTallas(lances(muestra(langostino, 20, 3)));
        expect(d.soloTotal).toBe(false);
        expect(d.unidad).toBe('mm');
        expect(d.tallaJuvenil).toBeNull();
    });

    it('sin sexos informa los ejemplares como indeterminados', () => {
        const sinSexo: MuestraInforme = { ...muestra(merluza, 0, 0), frecuencias: [{ talla: 30, machos: 0, hembras: 0, indeterminados: 12 }] };
        const [d] = distribucionesTallas(lances(sinSexo));
        expect(d.filas.map((f) => [f.sexo, f.n])).toEqual([['Indeterminado', 12], ['Total', 12]]);
    });
});

describe('Resumen', () => {
    const lances = [
        lance({ capturas: [captura(merluza, 9000, 900)] }),
        lance({ numero: 2, fecha: '2026-03-02', capturas: [captura(merluza, 1000, 100), captura(calamar, 200, 200)] }),
    ];
    const una = etapa({ lances, produccion: [produccion(merluza, 4000)] });

    it('redacta una etapa', () => {
        expect(redactar(una)).toEqual([
            'El buque realizó un viaje, desde el 01/03/2026 al 05/03/2026.',
            'Captura total de marea: 10.200 kg, 11,76% descarte, 2 lances, 2 días pesca.',
            'Especie objetivo: Merluza común (Cientifico mer), 10.000 kg de captura, 10,00% de descarte.',
            '',
            'El buque operó en el cuadrado estadístico 4159. La captura del viaje fue de 10.200 kg con un 11,76% de descarte en 2 lances durante 2 días. La captura de Merluza común fue de 10.000 kg con un 10,00% de descarte. ',
        ]);
    });

    it('numera los viajes y distingue el cuadrado con más lances del de mayor captura', () => {
        const segunda = etapa({
            numero: 2,
            fechaZarpada: '2026-03-10',
            fechaArribo: '2026-03-12',
            lances: [
                lance({ cuadrado: '4260', capturas: [captura(merluza, 100)] }),
                lance({ numero: 2, cuadrado: '4260', capturas: [captura(merluza, 100)] }),
                lance({ numero: 3, cuadrado: '4361', capturas: [captura(merluza, 900)] }),
            ],
        });
        const parrafos = redactar(una, segunda);
        expect(parrafos[0]).toBe('El buque realizó 2 viajes, desde el 01/03/2026 al 05/03/2026 y desde el 10/03/2026 al 12/03/2026.');
        expect(parrafos.at(-1)).toContain('2do viaje: el buque operó en los siguientes cuadrados estadísticos: 4260 y 4361');
        expect(parrafos.at(-1)).toContain('operaciones de pesca el 4260 (2 lances) y el de mayor captura el 4361 (900 kg). ');
        expect(parrafos.at(-1)).toContain('sin descarte en 3 lances durante 1 día.');
    });

    it('nombra las secundarias con 20 % de la producción, y la merluza si el objetivo es langostino', () => {
        const e = etapa({
            especieObjetivo: langostino,
            lances: [lance({ capturas: [captura(langostino, 800), captura(merluza, 50, 50), captura(calamar, 100)] })],
            produccion: [produccion(langostino, 700), produccion(calamar, 100)],
        });
        const ultimo = redactar(e).at(-1)!;
        expect(ultimo).toContain('Se observó una captura de Merluza común (Cientifico mer) de 50 kg descartándose en su totalidad. ');
        expect(ultimo).not.toContain('captura de Calamar');
    });

    it('agrupa en un viaje las etapas sin puertos intermedios cuando hay prospección', () => {
        const prospeccion = etapa({ tipo: 'EP', puertoArribo: null, fechaArribo: '2026-03-02', lances: [lance()] });
        const comercial = etapa({ numero: 2, puertoZarpada: null, fechaZarpada: '2026-03-03', lances: [lance({ numero: 2, fecha: '2026-03-03' })] });
        const parrafos = redactar(prospeccion, comercial);
        expect(parrafos[0]).toBe('El buque realizó un viaje, desde el 01/03/2026 al 05/03/2026.');
        expect(parrafos.some((p) => p.startsWith('El viaje: La captura total del viaje'))).toBe(true);
        expect(parrafos.some((p) => p.startsWith('    • Etapa 1 (Prospección - 01/03 al 02/03): '))).toBe(true);
        expect(parrafos.some((p) => p.startsWith('    • Etapa 2 (Comercial - 03/03 al 05/03): '))).toBe(true);
    });

    it('cuenta las muestras de captura y de descarte', () => {
        const e = etapa({ lances: [lance({ muestras: [muestra(merluza, 1, 1), muestra(merluza, 1, 1), muestra(merluza, 1, 1, true)] })] });
        expect(redactar(e).at(-1)).toBe('Cantidad de muestras realizadas: 3 muestras totales. Merluza común (Cientifico mer): 2 de captura y 1 de descarte.');
    });
});

describe('Datos del informe desde la marea consolidada', () => {
    const dbEspecie = { ...merluza };
    const marea = (lanceDb: object) =>
        ({
            anioMarea: 2026,
            nroMarea: 36,
            iniciaEnProspeccion: false,
            buque: { codigoInterno: 1157, esloraM: null, potenciaHp: 1200, tipoBuque: '16' },
            observadorPrincipal: { codigoInterno: 42 },
            pesqueria: null,
            artePrincipal: null,
            datos: {
                tipoArte: 'palangre',
                tipoBuque: 'congelador',
                etapaObservada_marea: [
                    {
                        numero: 1,
                        mareaEtapa: { tipoEtapa: 'EC' },
                        puertoZarpada: null,
                        puertoArribo: null,
                        fechaZarpada: new Date('2026-03-01'),
                        fechaArribo: new Date('2026-03-09'),
                        especieObjetivo: dbEspecie,
                        produccion_etapa: [],
                        jornadaSinPesca_etapa: [],
                        lance_etapa: [lanceDb],
                    },
                ],
            },
        }) as unknown as MareaParaInforme;

    const palangre = {
        nroLance: 1,
        fecha: new Date('2026-03-01'),
        horaIni: 240,
        fechaFin: new Date('2026-03-02'),
        horaFin: 720,
        gradosLatIni: 54,
        minutosLatIniX100: 100,
        gradosLonIni: 60,
        minutosLonIniX100: 100,
        gradosLatFin: 55,
        minutosLatFinX100: 100,
        gradosLonFin: 61,
        minutosLonFinX100: 100,
        capturaTotalG: 2_000_000,
        lancePalangre_lance: {
            fechaFinFilado: new Date('2026-03-01'),
            horaFinFilado: 300,
            fechaVirado: new Date('2026-03-02'),
            horaIniVirado: 480,
            anzuelosTotal: 5000,
        },
        captura_lance: [
            { especieId: 'mer', especie: dbEspecie, tipoDatoCaptura: 1, datoCapturaX100: 5000, tipoDatoDescarte: 1, datoDescarteX100: 1000, piezas: 200 },
        ],
        muestra_lance: [
            {
                especie: dbEspecie,
                tipo: 1,
                origen: 0,
                unidadTalla: 'cm',
                modoMedicion: 0,
                muestraDetalleTalla_muestra: [{ tallaX10: 350, machos: 2, hembras: 3, indeterminados: 0 }],
                submuestra_muestra: [],
            },
            { especie: dbEspecie, tipo: 1, origen: 2 },
        ],
    };

    it('en palangre usa el fin del virado, el reposo y la captura calculada', () => {
        const datos = armarDatosInforme(marea(palangre));
        expect(datos.cabecera.tipoBuque).toBe('Congelador');
        const [l] = datos.etapas[0].lances;
        expect(datos.palangre).toBe(true);
        expect(l).toMatchObject({ cuadrado: '5561', horas: 27, anzuelos: 5000 });
        expect(l.capturas[0]).toMatchObject({ capturaKg: 1000, descarteKg: 100, piezas: 200 });
        expect(l.muestras).toEqual([expect.objectContaining({ descarte: false, frecuencias: [{ talla: 35, machos: 2, hembras: 3, indeterminados: 0 }] })]);
    });

    it('avisa lo que falta', () => {
        const datos = armarDatosInforme(marea({ ...palangre, capturaTotalG: null }));
        expect(datos.avisos).toEqual([
            'Lance 1: falta la captura total; no se pudo calcular la captura de alguna especie.',
            'No hay producción cargada: el resumen no puede determinar las especies objetivo.',
            'El buque no tiene eslora cargada.',
        ]);
    });
});
