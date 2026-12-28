import * as fs from 'fs';
import * as path from 'path';
import AdmZip = require('adm-zip');
import { generarDocumentoInforme, nombreArchivoInforme, type OpcionesInforme } from './documento';
import type { DatosInforme, EtapaInforme } from './tipos';

// Armar el Word tarda, y con la suite completa en paralelo supera los 5 s por defecto
jest.setTimeout(30_000);

const portada = fs.readFileSync(path.join(__dirname, '../assets/portada-informe.docx'));
const merluza = { id: 'mer', codigoInidep: '7210040101', nombreCientifico: 'Merluccius hubbsi', nombreVulgar: 'Merluza común' };

const etapa = (numero: number, tipo: EtapaInforme['tipo'] = 'EC'): EtapaInforme => ({
    numero,
    tipo,
    puertoZarpada: 'Mar del Plata',
    puertoArribo: 'Mar del Plata',
    fechaZarpada: `2026-03-0${numero}`,
    fechaArribo: `2026-03-0${numero + 1}`,
    especieObjetivo: merluza,
    produccion: [],
    lances: [
        {
            numero,
            fecha: `2026-03-0${numero}`,
            cuadrado: '4159',
            posicion: { latitud: -41.5, longitud: -59.5 },
            horas: 2,
            anzuelos: null,
            capturas: [{ especie: merluza, capturaKg: 1000, descarteKg: 100, piezas: 0 }],
            muestras: [{ especie: merluza, descarte: false, modoMedicion: 0, frecuencias: [{ talla: 30, machos: 12, hembras: 12, indeterminados: 0 }] }],
        },
    ],
});

const datos = (etapas: EtapaInforme[]): DatosInforme => ({
    anio: 2026,
    numero: 6,
    palangre: false,
    etapas,
    avisos: [],
    cabecera: { observadorCodigo: 42, buqueCodigo: 1157, esloraM: 52.5, potenciaHp: null, tipoBuque: 'Fresquero', pesqueria: 'Merluza', arte: 'Red de fondo' },
    textos: {
        descripcionArtes: 'Red descripta por quien observó.',
        operatoria: null,
        tratamientoCaptura: null,
        origenDatos: null,
        metodologiaEstimacion: null,
        metodologiaMuestreo: null,
        planta: null,
        comentariosFinales: null,
    },
});

const opciones: OpcionesInforme = { preparadoPor: 'Pérez Ana', fechaGeneracion: new Date('2026-12-27T12:00:00') };

/** Texto de una parte del Word, sin etiquetas. */
const leer = (docx: Buffer, parte: string) =>
    new AdmZip(docx).readAsText(parte).replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');

const cuerpo = async (etapas: EtapaInforme[]) =>
    leer(await generarDocumentoInforme(datos(etapas), opciones, portada), 'word/document.xml');

describe('Documento del informe final de arrastre', () => {
    it('completa la portada y el pie, y arma la cabecera y las secciones', async () => {
        const docx = await generarDocumentoInforme(datos([etapa(1)]), opciones, portada);
        const texto = leer(docx, 'word/document.xml');
        expect(texto).not.toMatch(/\{(Cuerpo|AñoMarea|NroMarea|AñoActual|ApellidoNombreRevisor|PalabrasClave)\}/);
        for (const esperado of [
            'MAREA 2026/06',
            'INFORME FINAL DE MAREA',
            'Fechas de realización: 01/03/2026 al 02/03/2026',
            'Nombre del Buque: 1.157. Eslora: 52,50 m. Potencia: — HP.',
            'Aleteo de tiburones: {Especificar}',
            'Red descripta por quien observó.',
            'Captura por especie',
            'No se registraron datos de producción para esta etapa.',
            'Especie: Merluza común (Merluccius hubbsi) - Captura',
        ]) {
            expect(texto).toContain(esperado);
        }
        expect(texto).not.toContain('VIAJE 1');
        expect(leer(docx, 'word/footer1.xml')).toContain('Marea 2026/06');
    });

    it('titula los viajes, o las etapas si hay prospección', async () => {
        const viajes = await cuerpo([etapa(1), etapa(3)]);
        expect(viajes).toContain('VIAJE 1');
        expect(viajes).toContain('VIAJE 3');
        expect(viajes).toContain('Fechas de realización: 01/03/2026 al 02/03/2026 y desde el 03/03/2026 al 04/03/2026');
        const etapas = await cuerpo([etapa(1, 'EP'), etapa(3)]);
        expect(etapas).toContain('ETAPA 1 (PROSPECCIÓN)');
        expect(etapas).toContain('ETAPA 3 (COMERCIAL)');
    });

    it('en calamar suma el arte de poteras, el esfuerzo, la madurez y los blocks', async () => {
        const e = etapa(1);
        e.lances = e.lances.map((l) => ({
            ...l,
            lineas: 80,
            muestras: l.muestras.map((m) => ({ ...m, estadios: [{ sexo: 2, estadio: 3 }] })),
        }));
        e.blocks = [{ producto: 'ENTERO', categoria: 'S', tallas: [{ talla: 20, cantidad: 10 }] }];
        e.diasSinPesca = [{ fecha: '2026-03-09', nota: 'navegando' }];
        const poteras = { maquinasSimples: 2, maquinasDobles: 40, poterasPorLinea: 25, distanciaM: 1, lamparas: [] };
        const doc = await generarDocumentoInforme({ ...datos([e]), calamar: true, poteras }, opciones, portada);
        const salida = leer(doc, 'word/document.xml');
        for (const parte of ['40 máquinas dobles', '1 día sin pesca', 'Kg/línea/h', 'Madurez sexual', 'Muestreo de blocks']) {
            expect(salida).toContain(parte);
        }
    });

    it('en palangre usa las columnas de piezas y anzuelos', async () => {
        const conAnzuelos = etapa(1);
        conAnzuelos.lances = conAnzuelos.lances.map((l) => ({ ...l, anzuelos: 5000 }));
        const doc = await generarDocumentoInforme({ ...datos([conAnzuelos]), palangre: true }, opciones, portada);
        const xml = new AdmZip(doc).readAsText('word/document.xml');
        expect(xml).toContain('Capt./mil anz.');
        expect(xml).toContain('Pzas./mil anz.');
        expect(xml).not.toContain('Desc.%');
    });

    it('nombra el archivo según la norma', () => {
        expect(nombreArchivoInforme(datos([]), { apellido: 'De La Cruz', nombre: 'ana' }, opciones.fechaGeneracion)).toBe(
            'Inf_MAR_DIOYT_2026_De_La_CruzA_2026_06_1157.docx',
        );
    });
});
