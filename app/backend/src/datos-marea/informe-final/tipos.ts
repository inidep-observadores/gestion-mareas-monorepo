/** Datos del informe final de marea, sin formato ni dependencias de la base: lo que reciben los cálculos y el texto. */

export interface EspecieInforme {
    id: string;
    codigoInidep: string | null;
    nombreCientifico: string;
    nombreVulgar: string;
}

export interface CapturaInforme {
    especie: EspecieInforme;
    capturaKg: number;
    descarteKg: number;
    piezas: number;
}

export interface FrecuenciaInforme {
    /** En la unidad del informe: mm para el langostino y el calamar, cm para el resto */
    talla: number;
    machos: number;
    hembras: number;
    indeterminados: number;
}

export interface MuestraInforme {
    especie: EspecieInforme;
    descarte: boolean;
    /** 0 = largo total; con otro largo no se informan juveniles */
    modoMedicion: number;
    frecuencias: FrecuenciaInforme[];
    /** Calamar: sexo (1 macho, 2 hembra) y estadío de cada ejemplar */
    estadios?: { sexo: number; estadio: number }[];
}

export interface LanceInforme {
    numero: number;
    /** AAAA-MM-DD */
    fecha: string;
    /** Cuadrado estadístico de 1°; en palangre, el del fin del virado. null sin posición */
    cuadrado: string | null;
    /** Para el mapa, en grados decimales (negativos al sur y al oeste); en palangre, el fin del virado */
    posicion: { latitud: number; longitud: number } | null;
    /** Arrastre: arrastre efectivo. Palangre: reposo (fin del filado a inicio del virado) */
    horas: number;
    anzuelos: number | null;
    /** Calamar: líneas de poteras que trabajaron */
    lineas?: number | null;
    capturas: CapturaInforme[];
    muestras: MuestraInforme[];
}

export interface ProduccionInforme {
    especie: EspecieInforme;
    producto: string;
    categoria: string | null;
    kg: number;
    factor: number | null;
    /** Calamar: blocks producidos */
    blocks?: number | null;
}

/** Un block muestreado: largo de manto en cm */
export interface BlockInforme {
    producto: string;
    categoria: string | null;
    tallas: { talla: number; cantidad: number }[];
}

export interface ArtePoterasInforme {
    maquinasSimples: number | null;
    maquinasDobles: number | null;
    poterasPorLinea: number | null;
    distanciaM: number | null;
    lamparas: { ubicacion: string; cantidad: number | null; color: string | null; potenciaKw: number | null }[];
}

export type TipoEtapaInforme = 'EC' | 'EI' | 'EP' | null;

export interface EtapaInforme {
    numero: number;
    tipo: TipoEtapaInforme;
    puertoZarpada: string | null;
    puertoArribo: string | null;
    fechaZarpada: string;
    fechaArribo: string | null;
    especieObjetivo: EspecieInforme | null;
    lances: LanceInforme[];
    produccion: ProduccionInforme[];
    /** Calamar */
    blocks?: BlockInforme[];
    diasSinPesca?: { fecha: string; nota: string }[];
}

/** Datos generales de la marea. Lo que no está cargado va en null y queda como marcador visible. */
export interface CabeceraInforme {
    observadorCodigo: number | null;
    buqueCodigo: number | null;
    esloraM: number | null;
    potenciaHp: number | null;
    tipoBuque: string | null;
    pesqueria: string | null;
    arte: string | null;
}

/** Textos que escribió quien observó, en OBS 2027. */
export interface TextosInforme {
    descripcionArtes: string | null;
    operatoria: string | null;
    tratamientoCaptura: string | null;
    origenDatos: string | null;
    metodologiaEstimacion: string | null;
    metodologiaMuestreo: string | null;
    planta: string | null;
    comentariosFinales: string | null;
}

export interface DatosInforme {
    cabecera: CabeceraInforme;
    textos: TextosInforme;
    anio: number;
    numero: number;
    palangre: boolean;
    calamar?: boolean;
    poteras?: ArtePoterasInforme | null;
    etapas: EtapaInforme[];
    /** Lo que falta o no se pudo calcular: se muestra antes de generar */
    avisos: string[];
}
