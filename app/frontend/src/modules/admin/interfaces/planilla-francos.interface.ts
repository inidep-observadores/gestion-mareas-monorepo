export interface FrancoDiaDetalle {
  fecha: string;
  estado: string;
  detalle?: string;
  esFinSemana: boolean;
  feriadoNombre: string | null;
  enMesSeleccionado: boolean;
}

export interface FrancoMareaRow {
  mareaId: string;
  codigoMarea: string;
  buqueNombre?: string;
  esSecundario: boolean;
  observador: {
    id: string;
    nombre: string;
    apellido: string;
    codigoInterno: number;
    tipoObservador: string;
    tipoContrato: string;
  };
  fechaInicioObservador: string | null;
  fechaFinObservador: string | null;
  fechaZarpada: string | null;
  fechaArribo: string | null;
  enCurso: boolean;
  francosTotalesMarea: number;
  francosMes: number;
  detalleFrancos: FrancoDiaDetalle[];
}

export interface PlanillaFrancosResponse {
  year: number;
  month: number;
  items: FrancoMareaRow[];
}
