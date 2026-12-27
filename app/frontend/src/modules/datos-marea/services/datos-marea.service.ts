import httpClient from '@/config/http/http.client';
import type { ArchivoExportado, ConciliacionLote, EquivalenciaItem, ResultadoIngestaMarea } from '../types/importacion.types';

const datosMareaService = {
    listarLotes: async (estado?: string) => {
        const params = estado ? { estado } : undefined;
        const { data } = await httpClient.get('/datos-marea/lotes', { params });
        return data;
    },

    obtenerLoteActivo: async (mareaId: string) => {
        const { data } = await httpClient.get(`/datos-marea/marea/${mareaId}/lote-activo`);
        return data;
    },

    obtenerDetalleLote: async (loteId: string) => {
        const { data } = await httpClient.get(`/datos-marea/lotes/${loteId}/detalle`);
        return data;
    },

    validarLote: async (loteId: string) => {
        const { data } = await httpClient.get(`/datos-marea/lotes/${loteId}/validacion`);
        return data;
    },

    importarArchivo: async (
        mareaId: string,
        file: File,
        opciones: {
            confirmarReemplazo?: boolean;
            confirmarDiferenciaCabecera?: boolean;
            motivoDiferenciaCabecera?: string;
        } = {},
    ): Promise<ResultadoIngestaMarea> => {
        const formData = new FormData();
        formData.append('archivo', file);
        if (opciones.confirmarReemplazo !== undefined) {
            formData.append('confirmarReemplazo', String(opciones.confirmarReemplazo));
        }
        if (opciones.confirmarDiferenciaCabecera !== undefined) {
            formData.append('confirmarDiferenciaCabecera', String(opciones.confirmarDiferenciaCabecera));
        }
        if (opciones.motivoDiferenciaCabecera) {
            formData.append('motivoDiferenciaCabecera', opciones.motivoDiferenciaCabecera);
        }

        const { data } = await httpClient.post(`/datos-marea/${mareaId}/importar`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return data;
    },

    obtenerConciliacion: async (loteId: string): Promise<ConciliacionLote> => {
        const { data } = await httpClient.get(`/datos-marea/lotes/${loteId}/conciliacion`);
        return data;
    },

    conciliarCatalogos: async (loteId: string, equivalencias: EquivalenciaItem[]): Promise<ConciliacionLote> => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/conciliar-catalogos`, {
            equivalencias,
        });
        return data;
    },

    tomarLote: async (loteId: string) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/tomar`);
        return data;
    },

    liberarLote: async (loteId: string) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/liberar`);
        return data;
    },

    reasignarLote: async (loteId: string, usuarioId: string) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/reasignar`, { usuarioId });
        return data;
    },

    actualizarRegistro: async (
        loteId: string,
        tabla: string,
        registroId: string,
        cambios: Record<string, any>,
        motivo?: string,
    ) => {
        const { data } = await httpClient.patch(`/datos-marea/lotes/${loteId}/registro`, {
            tabla,
            registroId,
            cambios,
            motivo,
        });
        return data;
    },

    crearRegistro: async (
        loteId: string,
        tabla: string,
        datos: Record<string, any>,
        motivo?: string,
    ) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/registro`, {
            tabla,
            datos,
            motivo,
        });
        return data;
    },

    guardarProduccionDia: async (
        loteId: string,
        payload: {
            fecha: string;
            lanceId?: string | null;
            items: Array<{
                mareaProductoId: string;
                categoria: string | null;
                cajas?: number | null;
                bolsas?: number | null;
                piezas?: number | null;
                pesoG?: number | null;
            }>;
        },
    ) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/produccion-dia`, payload);
        return data;
    },

    eliminarRegistro: async (
        loteId: string,
        tabla: string,
        registroId: string,
    ) => {
        const { data } = await httpClient.delete(`/datos-marea/lotes/${loteId}/registro/${tabla}/${registroId}`);
        return data;
    },

    deshacerCambio: async (loteId: string, cambioId: string) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/cambios/${cambioId}/deshacer`);
        return data;
    },

    aceptarAdvertencia: async (
        loteId: string,
        payload: {
            codigoRegla: string;
            tabla: string;
            registroId?: string;
            campo?: string;
            mensaje: string;
            comentario: string;
        },
    ) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/advertencias/aceptar`, payload);
        return data;
    },

    revocarAdvertencia: async (loteId: string, advertenciaId: string) => {
        const { data } = await httpClient.delete(`/datos-marea/lotes/${loteId}/advertencias/${advertenciaId}`);
        return data;
    },

    previsualizarReemplazoEspecie: async (loteId: string, especieOrigenId: string, especieDestinoId: string) => {
        const { data } = await httpClient.get(`/datos-marea/lotes/${loteId}/acciones/reemplazar-especie/preview`, {
            params: { especieOrigenId, especieDestinoId },
        });
        return data;
    },

    reemplazarEspecie: async (loteId: string, especieOrigenId: string, especieDestinoId: string, motivo?: string) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/acciones/reemplazar-especie`, {
            especieOrigenId,
            especieDestinoId,
            motivo,
        });
        return data;
    },

    recalcularPesos: async (loteId: string, aplicarCambios: boolean, muestraId?: string) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/acciones/recalcular-pesos`, {
            aplicarCambios,
            muestraId,
        });
        return data;
    },

    convertirDescartes: async (loteId: string, lanceIds: string[], tipoDestino: 0 | 1, motivo?: string) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/acciones/convertir-descartes`, {
            lanceIds,
            tipoDestino,
            motivo,
        });
        return data;
    },

    desplazarFechas: async (
        loteId: string,
        nroLanceDesde: number,
        nroLanceHasta: number,
        diasDelta: number,
        motivo?: string,
    ) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/acciones/desplazar-fechas`, {
            nroLanceDesde,
            nroLanceHasta,
            diasDelta,
            motivo,
        });
        return data;
    },

    obtenerControlProduccion: async (loteId: string) => {
        const { data } = await httpClient.get(`/datos-marea/lotes/${loteId}/control-produccion`);
        return data;
    },

    consolidarLote: async (loteId: string, confirmarAdvertenciasPendientes = false) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/consolidar`, {
            confirmarAdvertenciasPendientes,
        });
        return data;
    },

    reabrirLote: async (loteId: string, motivo: string) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/reabrir`, { motivo });
        return data;
    },

    /** Descarga la marea en el formato de OBS 2027, firmada y con lo corregido. */
    exportarMarea: async (loteId: string) => {
        const { data } = await httpClient.get<ArchivoExportado>(`/datos-marea/lotes/${loteId}/exportar`);
        const url = window.URL.createObjectURL(new Blob([data.texto], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', data.nombre);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    },

    descargarInformeWord: async (mareaId: string, nombreArchivo = 'Informe_Marea.docx') => {
        const { data } = await httpClient.get(`/datos-marea/marea/${mareaId}/informe-word`, {
            responseType: 'blob',
        });
        const url = window.URL.createObjectURL(
            new Blob([data], {
                type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            }),
        );
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', nombreArchivo);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    },

    descargarReciboOtolitos: async (mareaId: string, nombreArchivo = 'Recibo_Otolitos.pdf') => {
        const { data } = await httpClient.get(`/datos-marea/marea/${mareaId}/recibo-otolitos`, {
            responseType: 'blob',
        });
        const url = window.URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', nombreArchivo);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    },
};

export default datosMareaService;
