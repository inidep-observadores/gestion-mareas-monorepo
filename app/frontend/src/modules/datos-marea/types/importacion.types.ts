// Espejo de ingesta-marea.service.ts y conciliacion-marea.service.ts (backend)
export type EntidadCatalogo = 'especie' | 'puerto' | 'arte' | 'producto';

export interface ResumenIngesta {
    etapas: number;
    lances: number;
    capturas: number;
    muestras: number;
    ejemplares: number;
    producciones: number;
    jornadasSinPesca: number;
    productosPropios: number;
    errores: number;
    advertencias: number;
}

export interface ResultadoIngestaMarea {
    requiereConfirmacionCabecera?: boolean;
    diferenciasCabecera?: string[];
    requiereConfirmacionReemplazo?: boolean;
    loteAnteriorId?: string;
    loteId?: string;
    resumen?: ResumenIngesta;
    pendientesConciliacion?: number;
}

export interface PendienteConciliacion {
    entidad: EntidadCatalogo;
    obsUuid: string;
    descripcion: string;
    clave: string | null;
    usos: number;
    sugeridoId: string | null;
}

export interface ConciliacionLote {
    pendientes: PendienteConciliacion[];
    opciones: Partial<Record<EntidadCatalogo, Array<{ id: string; etiqueta: string }>>>;
}

export interface EquivalenciaItem {
    entidad: EntidadCatalogo;
    obsUuid: string;
    sigmaId: string;
}

/** Espejo de exportacion-marea.service.ts (backend). */
export interface ArchivoExportado {
    nombre: string;
    texto: string;
}
