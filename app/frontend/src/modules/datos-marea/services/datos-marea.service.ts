import httpClient from '@/config/http/http.client';
import type { AccionMasiva, CambioRegistro, HistorialOperaciones, ResultadoOperacion, ResultadoSimulacion } from '../types/operaciones.types';
import type { ArchivoExportado, ConciliacionLote, EquivalenciaItem, ResultadoIngestaMarea } from '../types/importacion.types';

/** El componente que llama muestra el error: sin esto saldría dos veces. */
export interface PedidoInforme {
    preparadoPorId: string;
    registroAvesMamiferos: string;
    aleteo: string;
    habitabilidad: string;
}

export interface PreparacionInforme {
    autores: { id: string; fullName: string }[];
    avisos: string[];
    respuestas: Omit<PedidoInforme, 'preparadoPorId'>;
}

const SIN_AVISO = { skipToast: true } as object;

async function operar(loteId: string, ruta: string, cuerpo: unknown, simular = false) {
    const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/${ruta}`, cuerpo, { params: simular ? { simular: true } : undefined, ...SIN_AVISO });
    return data;
}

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

    /** Guarda o elimina registros como una sola operación, que se deshace entera. */
    corregir: (loteId: string, cambios: CambioRegistro[], motivo?: string): Promise<ResultadoOperacion> =>
        operar(loteId, 'operaciones', { cambios, motivo }),

    /** Un formulario completo: sin `id` se agrega. Las listas que contiene reemplazan a las anteriores. */
    guardar: (loteId: string, tabla: string, registro: { id?: string | null; contenedorId?: string | null; datos: Record<string, unknown> }) =>
        datosMareaService.corregir(loteId, [
            { accion: 'guardar', tabla, id: registro.id ?? undefined, contenedorId: registro.contenedorId ?? undefined, datos: registro.datos },
        ]),

    eliminar: (loteId: string, tabla: string, id: string, motivo?: string) =>
        datosMareaService.corregir(loteId, [{ accion: 'eliminar', tabla, id }], motivo),

    /** Qué se perdería. Se rechaza si el registro está en uso. */
    simularEliminar: (loteId: string, tabla: string, id: string): Promise<ResultadoSimulacion<{ perdidas: Record<string, number> }>> =>
        operar(loteId, 'operaciones', { cambios: [{ accion: 'eliminar', tabla, id }] }, true),

    /** Apagado, la validación no informa BR-SUB-012 en la marea. */
    controlarLargoPeso: (loteId: string, activo: boolean) => operar(loteId, 'control-largo-peso', { activo }),

    /** Vuelve a calcular la curva largo-peso del calamar con los ejemplares de la marea. */
    ajustarCurvasLargoPeso: (loteId: string) => operar(loteId, 'curva-largo-peso', {}),

    guardarProduccionDia: (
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
    ): Promise<ResultadoOperacion> => operar(loteId, 'produccion-dia', payload),

    obtenerHistorial: async (loteId: string, pagina = 1): Promise<HistorialOperaciones> => {
        const { data } = await httpClient.get(`/datos-marea/lotes/${loteId}/operaciones`, { params: { pagina }, ...SIN_AVISO });
        return data;
    },

    deshacerOperacion: (loteId: string, operacionId: string): Promise<ResultadoOperacion> =>
        operar(loteId, `operaciones/${operacionId}/deshacer`, {}),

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

    /** Acción sobre toda la marea. Con `simular`, dice qué cambiaría sin guardarlo. */
    accionMasiva: (loteId: string, accion: AccionMasiva, datos: Record<string, unknown>, simular: boolean): Promise<ResultadoSimulacion | ResultadoOperacion> =>
        operar(loteId, `acciones/${accion}`, datos, simular),

    obtenerControlProduccion: async (loteId: string) => {
        const { data } = await httpClient.get(`/datos-marea/lotes/${loteId}/control-produccion`);
        return data;
    },

    consolidarLote: async (loteId: string) => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/consolidar`);
        return data;
    },

    aceptarRegla: async (loteId: string, codigoRegla: string, comentario: string): Promise<{ aceptadas: number }> => {
        const { data } = await httpClient.post(`/datos-marea/lotes/${loteId}/advertencias/aceptar-regla`, { codigoRegla, comentario });
        return data;
    },

    obtenerHistorialDelObservador: async (loteId: string) => {
        const { data } = await httpClient.get(`/datos-marea/lotes/${loteId}/historial-observador`);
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

    /** Autores posibles, avisos y respuestas guardadas, antes de generar el informe final. */
    prepararInformeFinal: async (mareaId: string) => {
        const { data } = await httpClient.get<PreparacionInforme>(`/datos-marea/marea/${mareaId}/informe-final`);
        return data;
    },

    /** Genera y descarga el informe; devuelve lo que no se pudo dibujar. */
    generarInformeFinal: async (mareaId: string, pedido: PedidoInforme) => {
        let respuesta;
        try {
            respuesta = await httpClient.post(`/datos-marea/marea/${mareaId}/informe-final`, pedido, {
                responseType: 'blob',
            });
        } catch (error: any) {
            // Con respuesta binaria, el mensaje del servidor también llega como archivo
            if (error?.data instanceof Blob) {
                const { message } = JSON.parse(await error.data.text());
                throw new Error(Array.isArray(message) ? message.join('. ') : message);
            }
            throw error;
        }
        const { data, headers } = respuesta;
        const nombre = /filename\*=UTF-8''([^;]+)/.exec(headers['content-disposition'] ?? '')?.[1];
        const url = window.URL.createObjectURL(new Blob([data]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', nombre ? decodeURIComponent(nombre) : 'Informe_Marea.docx');
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        return JSON.parse(decodeURIComponent(headers['x-informe-avisos'] ?? '%5B%5D')) as string[];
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
