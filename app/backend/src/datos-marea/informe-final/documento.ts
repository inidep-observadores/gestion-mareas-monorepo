/** Arma el Word del informe final de arrastre, palangre y calamar sobre la portada institucional, como ControlMareas. */
import { AlignmentType, ImageRun, PageBreak, Paragraph, patchDocument, PatchType, TextRun, type FileChild } from 'docx';
import { describirPoteras, madurez, parrafoEsfuerzo, resumenBlocks } from './calamar';
import { resumirMarea, distribucionesTallas, tablaAreas, tablaEspecies, tablaProduccion } from './calculos';
import { ALTO_GRAFICO, ANCHO_GRAFICO, graficoTallas } from './grafico-tallas';
import { mapaLances, type Imagen } from './mapa-lances';
import { fecha, numero, redactarResumen, type Tramo } from './narrativa';
import {
    tablaAreasCalamarDocx,
    tablaAreasDocx,
    tablaBlocksDocx,
    tablaAreasPalangreDocx,
    tablaEspeciesCalamarDocx,
    tablaEspeciesDocx,
    tablaMadurezDocx,
    tablaProduccionCalamarDocx,
    tablaEspeciesPalangreDocx,
    tablaEstadisticasDocx,
    tablaProduccionDocx,
} from './tablas';
import { parrafo, type OpcionesParrafo } from './word';
import type { DatosInforme, EtapaInforme } from './tipos';

export interface OpcionesInforme {
    /** «Apellido Nombre» de quien prepara el informe */
    preparadoPor: string | null;
    fechaGeneracion: Date;
    registroAvesMamiferos?: string | null;
    aleteo?: string | null;
    habitabilidad?: string | null;
    /** Se llama si algo no se pudo dibujar: el informe sale igual, con un marcador en su lugar */
    avisar?: (mensaje: string) => void;
}

const marcador = (texto: string | null | undefined, falta: string) => texto?.trim() || `{${falta}}`;

const palabrasClave = ({ cabecera }: DatosInforme) =>
    [cabecera.tipoBuque, cabecera.pesqueria].filter(Boolean).join(', ') || '—';

/** Texto libre: un párrafo por renglón escrito. */
function textoLibre(textos: (string | null)[], falta: string, opciones: OpcionesParrafo): Paragraph[] {
    const renglones = textos.flatMap((t) => (t ?? '').split(/\r?\n/)).filter((r) => r.trim());
    return (renglones.length ? renglones : [`{${falta}}`]).map((r) => parrafo([{ texto: r }], opciones));
}

function cabeceraTecnica(datos: DatosInforme, opciones: OpcionesInforme): Paragraph[] {
    const c = datos.cabecera;
    const centrado = AlignmentType.CENTER;
    const dato = (texto: string, despues = 12) => parrafo([{ texto, negrita: true }], { tamano: 14, despues });

    const periodos = [...datos.etapas]
        .sort((a, b) => a.fechaZarpada.localeCompare(b.fechaZarpada))
        .map((e) => `${fecha(e.fechaZarpada)} al ${e.fechaArribo ? fecha(e.fechaArribo) : '{Fecha de arribo}'}`);
    const fechas = periodos.length
        ? periodos.reduce((t, p, i) => (i === 0 ? p : `${t}${i === periodos.length - 1 ? ' y desde el ' : ', '}${p}`), '')
        : '{Fechas}';

    // Los códigos identifican: van sin separador de miles
    const codigo = (n: number | null, falta: string) => (n === null ? `{${falta}}` : String(n));
    return [
        parrafo([{ texto: 'INFORME FINAL DE MAREA', negrita: true }], { tamano: 18, alineacion: centrado }),
        parrafo([{ texto: marcador(opciones.preparadoPor, 'Autor del informe') }], { tamano: 16, alineacion: centrado }),
        parrafo([{ texto: 'Programa Adquisición de Información Biológico-Pesquera y Ambiental' }], { alineacion: centrado }),
        parrafo([], { despues: 20 }),
        dato(`Marea: ${datos.numero}/${datos.anio}`),
        dato(`Fechas de realización: ${fechas}`),
        dato(`Asistente Investigación Pesquera: ${codigo(c.observadorCodigo, 'Código del observador')}`),
        dato(
            `Nombre del Buque: ${codigo(c.buqueCodigo, 'Código del buque')}. ` +
                `Eslora: ${c.esloraM === null ? '—' : numero(c.esloraM, 2)} m. ` +
                `Potencia: ${c.potenciaHp === null ? '—' : numero(c.potenciaHp)} HP.`,
        ),
        dato(`Tipo de buque: ${c.tipoBuque ?? '—'}`, 15),
    ];
}

function textosGenerales(datos: DatosInforme, opciones: OpcionesInforme): Paragraph[] {
    const parrafos = redactarResumen(resumirMarea(datos.etapas));
    // En calamar el esfuerzo va después de la captura total
    if (datos.calamar) parrafos.splice(2, 0, parrafoEsfuerzo(datos.etapas));
    const resumen = parrafos.map((tramos: Tramo[]) =>
        parrafo(tramos, { tamano: 10, alineacion: AlignmentType.JUSTIFIED, despues: 4 }),
    );
    const linea = (texto: string, despues = 0) => parrafo([{ texto }], { tamano: 10, despues });
    const titulo = (texto: string, tamano: number, despues: number) => parrafo([{ texto, negrita: true }], { tamano, despues });
    const subtitulo = (texto: string) => parrafo([{ texto, cursiva: true }]);
    const t = datos.textos;

    return [
        titulo('Resumen', 14, 6),
        ...resumen,
        linea(`Registro de captura incidental de aves y mamíferos marinos: ${marcador(opciones.registroAvesMamiferos, 'Especificar')}`),
        linea(`Aleteo de tiburones: ${marcador(opciones.aleteo, 'Especificar')}`),
        linea(`Habitabilidad del buque: ${marcador(opciones.habitabilidad, 'Especificar')}`, 10),
        titulo('Palabras Clave', 12, 4),
        parrafo([{ texto: palabrasClave(datos) }], { despues: 15 }),
        titulo('Descripción artes de pesca', 14, 6),
        subtitulo('Denominación y tipo:'),
        parrafo([{ texto: datos.cabecera.arte ?? '—' }], { despues: 10 }),
        subtitulo('Características generales'),
        ...textoLibre(
            [datos.calamar ? describirPoteras(datos.poteras) : null, t.descripcionArtes].filter(Boolean),
            'Describir en base al Modeinfo',
            { despues: 12 },
        ),
        titulo('Metodología de captura, estimación y producción', 14, 6),
        ...textoLibre(
            [t.operatoria, t.tratamientoCaptura, t.planta, t.origenDatos, t.metodologiaEstimacion, t.metodologiaMuestreo, t.comentariosFinales],
            'Describir en base al Modeinfo',
            { despues: 12 },
        ),
        titulo('Resultados obtenidos', 14, 10),
    ];
}

function encabezadoEtapa(etapa: EtapaInforme, etapas: EtapaInforme[]): Paragraph[] {
    const centrado = AlignmentType.CENTER;
    const titulo = (texto: string) => parrafo([{ texto, negrita: true }], { tamano: 16, alineacion: centrado });
    if (etapas.some((e) => e.tipo === 'EP')) {
        const hasta = etapa.fechaArribo ? fecha(etapa.fechaArribo) : '{Fecha de arribo}';
        return [
            titulo(`ETAPA ${etapa.numero} (${etapa.tipo === 'EP' ? 'PROSPECCIÓN' : 'COMERCIAL'})`),
            parrafo([{ texto: `Del ${fecha(etapa.fechaZarpada)} al ${hasta}` }], { alineacion: centrado }),
            parrafo([], { despues: 10 }),
        ];
    }
    return etapas.length > 1 ? [titulo(`VIAJE ${etapa.numero}`), parrafo([], { despues: 10 })] : [];
}

/** Imagen centrada, con el ancho de ControlMareas. */
function imagen({ png, ancho, alto }: Imagen, anchoEnHoja: number): Paragraph {
    return new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
            new ImageRun({ type: 'png', data: png, transformation: { width: anchoEnHoja, height: Math.round((anchoEnHoja * alto) / ancho) } }),
        ],
    });
}

/** El dibujo, o un marcador y un aviso si falla. */
function dibujo(crear: () => Paragraph, que: string, opciones: OpcionesInforme): Paragraph {
    try {
        return crear();
    } catch (error) {
        opciones.avisar?.(`No se pudo generar ${que}: ${(error as Error).message}`);
        return parrafo([{ texto: `{Falta ${que}}` }], { alineacion: AlignmentType.CENTER });
    }
}

function frecuencias(etapa: EtapaInforme, opciones: OpcionesInforme): FileChild[] {
    const distribuciones = distribucionesTallas(etapa.lances);
    return distribuciones.flatMap((d, i) => {
        const { nombreVulgar, nombreCientifico } = d.especie;
        const nombre: Tramo[] = nombreVulgar
            ? [{ texto: nombreVulgar, negrita: true }, { texto: ` (${nombreCientifico})`, cursiva: true }]
            : [{ texto: nombreCientifico, negrita: true }];
        return [
            parrafo([{ texto: 'Especie: ', negrita: true }, ...nombre, { texto: ` - ${d.descarte ? 'Descarte' : 'Captura'}` }], { despues: 5 }),
            tablaEstadisticasDocx(d),
            parrafo([], { despues: 10 }),
            dibujo(
                () => imagen({ png: graficoTallas(d), ancho: ANCHO_GRAFICO, alto: ALTO_GRAFICO }, 500),
                `el gráfico de ${nombreCientifico}`,
                opciones,
            ),
            ...(i < distribuciones.length - 1 ? [new Paragraph({ children: [new PageBreak()] })] : []),
        ];
    });
}

/** Calamar: madurez de las muestras biológicas y muestreo de blocks, sin sexo. */
function calamarEtapa(etapa: EtapaInforme): FileChild[] {
    const titulo = (texto: string) => parrafo([{ texto, negrita: true }], { tamano: 14, antes: 10, despues: 6 });
    const especie = (nombre: string) => parrafo([{ texto: nombre, cursiva: true }], { antes: 6 });
    const tablas = madurez(etapa.lances);
    const blocks = resumenBlocks(etapa.blocks ?? []);
    return [
        ...(tablas.length ? [titulo('Madurez sexual')] : []),
        ...tablas.flatMap((m) => [especie(m.especie.nombreCientifico), tablaMadurezDocx(m)]),
        ...(blocks.length ? [titulo('Muestreo de blocks (largo de manto)'), tablaBlocksDocx(blocks)] : []),
    ];
}

function resultadosEtapa(
    etapa: EtapaInforme,
    etapas: EtapaInforme[],
    datos: DatosInforme,
    opciones: OpcionesInforme,
): FileChild[] {
    const [especies, areas] = datos.calamar
        ? [tablaEspeciesCalamarDocx, tablaAreasCalamarDocx]
        : datos.palangre
          ? [tablaEspeciesPalangreDocx, tablaAreasPalangreDocx]
          : [tablaEspeciesDocx, tablaAreasDocx];
    const seccion = (texto: string, antes: number) => parrafo([{ texto, cursiva: true }], { antes });
    const puntos = etapa.lances.flatMap((l) => (l.posicion ? [l.posicion] : []));
    return [
        ...encabezadoEtapa(etapa, etapas),
        seccion('Captura por especie', 6),
        especies(tablaEspecies(etapa.lances)),
        seccion('Captura por área', 10),
        areas(tablaAreas(etapa.lances)),
        seccion('Producción', 10),
        etapa.produccion.length
            ? (datos.calamar ? tablaProduccionCalamarDocx : tablaProduccionDocx)(tablaProduccion(etapa.produccion))
            : parrafo([{ texto: 'No se registraron datos de producción para esta etapa.' }]),
        ...(puntos.length
            ? [
                  parrafo([{ texto: 'Localización del área de pesca', negrita: true }], { antes: 10, alineacion: AlignmentType.CENTER }),
                  dibujo(() => imagen(mapaLances(puntos), 450), 'el mapa de lances', opciones),
              ]
            : []),
        parrafo([{ texto: 'Distribución de frecuencias de longitudes', negrita: true }], { tamano: 14, antes: 10, despues: 6 }),
        ...frecuencias(etapa, opciones),
        ...(datos.calamar ? calamarEtapa(etapa) : []),
    ];
}

export async function generarDocumentoInforme(
    datos: DatosInforme,
    opciones: OpcionesInforme,
    portada: Buffer,
): Promise<Buffer> {
    const etapas = [...datos.etapas].sort((a, b) => a.fechaZarpada.localeCompare(b.fechaZarpada) || a.numero - b.numero);
    const cuerpo: FileChild[] = [
        ...cabeceraTecnica(datos, opciones),
        ...textosGenerales(datos, opciones),
        ...etapas.flatMap((e) => resultadosEtapa(e, etapas, datos, opciones)),
    ];
    const texto = (valor: string) => ({ type: PatchType.PARAGRAPH, children: [new TextRun(valor)] });

    return patchDocument({
        outputType: 'nodebuffer',
        data: portada,
        // Los marcadores de la portada y del pie conservan el formato de la plantilla
        keepOriginalStyles: true,
        placeholderDelimiters: { start: '{', end: '}' },
        recursive: true,
        patches: {
            AñoMarea: texto(String(datos.anio)),
            NroMarea: texto(String(datos.numero).padStart(2, '0')),
            AñoActual: texto(String(opciones.fechaGeneracion.getFullYear())),
            ApellidoNombreRevisor: texto(marcador(opciones.preparadoPor, 'Autor del informe')),
            PalabrasClave: texto(palabrasClave(datos)),
            Cuerpo: { type: PatchType.DOCUMENT, children: cuerpo },
        },
    }).then((b) => Buffer.from(b));
}

/** Nombre institucional del archivo. */
export function nombreArchivoInforme(
    datos: DatosInforme,
    autor: { apellido: string; nombre: string } | null,
    fechaGeneracion: Date,
): string {
    const quien = autor ? `${autor.apellido.trim().replace(/\s+/g, '_')}${autor.nombre.trim().charAt(0).toUpperCase()}` : 'S_A';
    const nro = String(datos.numero).padStart(2, '0');
    return `Inf_MAR_DIOYT_${fechaGeneracion.getFullYear()}_${quien}_${datos.anio}_${nro}_${datos.cabecera.buqueCodigo ?? 0}.docx`;
}

