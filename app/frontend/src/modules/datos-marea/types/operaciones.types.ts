/** Un registro que se guarda con lo que contiene, o que se elimina. Los datos llevan los nombres de OBS 2027. */
export interface CambioRegistro {
    accion: 'guardar' | 'eliminar';
    tabla: string;
    id?: string;
    contenedorId?: string;
    datos?: Record<string, unknown>;
}

export type AccionMasiva =
    | 'reemplazar-especie'
    | 'recalcular-pesos'
    | 'convertir-descartes'
    | 'desplazar-fechas'
    | 'unificar-artes'
    | 'cambiar-factor';

export interface ResultadoOperacion {
    ok: boolean;
    /** Sin identificador, no había nada que cambiar. */
    operacionId?: string | null;
}

export interface ResultadoSimulacion<T = unknown> {
    resultado: T;
    afectados: { parte: string; altas: number; modificaciones: number; bajas: number }[];
    conflictos: string[];
}

export interface CambioHistorial {
    id: string;
    accion: 'alta' | 'modificacion' | 'baja';
    tabla: string;
    parte: string;
    registroId: string;
    campo: string | null;
    valorAnterior: unknown;
    valorNuevo: unknown;
}

export interface OperacionHistorial {
    id: string;
    fechaHora: string;
    tipo: 'edicion' | 'masiva' | 'previa';
    descripcion: string;
    motivo: string | null;
    usuario: { fullName: string } | null;
    deshechaEn: string | null;
    deshechaPor: { fullName: string } | null;
    cantidadCambios: number;
    cambios: CambioHistorial[];
}

export interface HistorialOperaciones {
    total: number;
    porPagina: number;
    operaciones: OperacionHistorial[];
}
