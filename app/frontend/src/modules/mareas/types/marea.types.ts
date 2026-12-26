import { TipoMarea } from './enums';

export interface MareaDashboard {
    kpis: { label: string; value: number; codigo: string }[];
    items: MareaListItem[];
}

export interface MareaListItem {
    id: string;
    id_marea: string;
    anio_marea: number;
    nro_marea: number;
    buque_nombre: string;
    flota: string;
    puertoBaseId?: string;
    estado: string;
    estado_codigo: string;
    fecha_zarpada?: string;
    tipo_marea: TipoMarea;
    puerto: string;
    puerto_zarpada?: string;
    puerto_arribo?: string;
    fecha_arribo?: string;
    progreso: number;
    observador?: string;
    observador_id?: string | null;
    observador_foto_url?: string | null;
    fecha_fin_observador?: string;
    en_tierra?: boolean;
    en_prospeccion?: boolean;
    total_etapas: number;
    pesquerias_nombres: string[];
    alertas: any[];
    dias_estimados?: number;
    dias_marea?: number;
    dias_navegados?: number;
    intencion_cierre?: boolean;
    desestimada?: boolean;
    actionsAvailable: Record<string, { enabled: boolean; label: string; blockedReason?: string; claseBoton?: string }>;
}

export interface MareaContext {
    marea: {
        id: string;
        id_marea: string;
        buque_nombre: string;
        puertoBaseId?: string;
        puertoBaseNombre?: string;
        puertoBaseCodigo?: string;
        estado: string;
        estado_codigo: string;
        fecha_zarpada_estimada?: string;
        fechaZarpadaEstimada?: string;
        fecha_inicio_observador?: string;
        fechaInicioObservador?: string | null;
        inicioValidado?: boolean;
        fecha_fin_observador?: string;
        fechaFinObservador?: string | null;
        finValidado?: boolean;
        diasZonaAustral?: number;
        dias_marea: number;
        dias_navegados: number;
        progreso: number;
        observador: string;
        id_pesqueria?: string;
        tipo_marea: TipoMarea;
        desestimada?: boolean;
        informeAprobado?: {
            id: string;
            nombre: string;
            fechaSubida: string;
            formato?: string;
            rutaArchivo?: string;
        } | null;
        etapas?: any[];
    };
    actions: Record<string, { enabled: boolean; label: string; blockedReason?: string; toStateCodigo?: string; claseBoton?: string }>;
    lastEvents: { id: string; titulo: string; fecha: string; usuario: string; comentarios?: string }[];
}

export interface DashboardKpis {
    flotaActiva: number;
    observadoresDisponibles: number;
    mareasDesignadas: number;
    listasParaProtocolizar: number;
    enRevision: number;
    novedadesPendientes?: number;
}

export interface MovementEvent {
    id: string;
    buque: string;
    marea: string;
    observador: string;
    etapa: number;
    tipo: 'ZARPADA' | 'ARRIBO';
    fecha: string;
    fechaDb?: string;
    puerto: string;
    fuentes?: any;
    vesselId?: string;
    mareaId: string;
}

export interface CalendarEvent {
    id: string
    title: string
    start: string
    end?: string
    type: string
}

export enum TipoCalculoZonaAustral {
    AUTOMATICO = 'AUTOMATICO',
    MANUAL = 'MANUAL'
}

// Defining a specific Marea interface for use in forms/dialogs if the nested structure in MareaContext isn't sufficient
export interface Marea {
    id: string;
    id_marea: string;
    buque_id?: string;
    buqueId?: string;
    buque_nombre?: string;
    buque?: { nombre: string; nombreBuque: string };
    puertoBaseId?: string;
    fecha_zarpada_estimada?: string;
    fechaZarpadaEstimada?: string;
    fecha_inicio_observador?: string;
    fechaInicioObservador?: string | null;
    inicioValidado?: boolean;
    fecha_fin_observador?: string;
    fechaFinObservador?: string | null;
    finValidado?: boolean;
    diasZonaAustral?: number | null;
    id_pesqueria?: string;
    pesqueriaId?: string;
    tipo_marea?: TipoMarea;
    tipoMarea?: TipoMarea;
    inicia_en_prospeccion?: boolean;
    iniciaEnProspeccion?: boolean;
    desestimada?: boolean;
    anio_marea?: number;
    anioMarea?: number;
    nro_marea?: number;
    nroMarea?: number;
    observador_principal_id?: string;
    observadorPrincipalId?: string;
    arte_principal_id?: string;
    artePrincipalId?: string;
    dias_estimados?: number;
    diasEstimados?: number;
    estado_actual?: { codigo: string; nombre: string };
    estadoActual?: { codigo: string; nombre: string };

    tipoCalculoZonaAustral?: TipoCalculoZonaAustral;
    archivos?: any[];
    metadata?: import('./marea-metadata.types').MareaMetadata | Record<string, any> | null;
}


export interface MareaOpcionesCierre {
    finalizarMareaAlArribo: boolean;
    marcadoPorUsuarioId?: string;
    fechaMarca?: string;
}

export interface MareaEtapaMetadata {
    opcionesCierre?: MareaOpcionesCierre;
    [key: string]: any;
}

export interface ZonaAustralEtapa {
    etapaId: string;
    nroEtapa: number;
    diasDetectados: string[];
    totalDias: number;
    metadata?: MareaEtapaMetadata;
}

export interface MareaFrancoDia {
    fecha: string;
    esFinSemana: boolean;
    feriadoNombre: string | null;
}

export interface MareaFrancoObservador {
    observadorId: string;
    nombre: string;
    apellido: string;
    esSecundario: boolean;
    totalFrancos: number;
    detalleFrancos: MareaFrancoDia[];
}

export interface MareaFrancosResponse {
    mareaId: string;
    totalFrancos: number;
    observadores: MareaFrancoObservador[];
}

export interface ZonaAustralResponse {
    mareaId: string;
    totalDiasMarea: number;
    diasDetectadosMarea: string[];
    etapas: ZonaAustralEtapa[];
}
