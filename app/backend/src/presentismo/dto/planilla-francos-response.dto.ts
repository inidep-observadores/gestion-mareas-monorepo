export class FrancoDiaDetalleDto {
  fecha: string;
  estado: string;
  detalle?: string;
  esFinSemana: boolean;
  feriadoNombre: string | null;
  enMesSeleccionado: boolean;
}

export class FrancoMareaRowDto {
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
  fechaInicioObservador: Date | string | null;
  fechaFinObservador: Date | string | null;
  fechaZarpada: Date | string | null;
  fechaArribo: Date | string | null;
  enCurso: boolean;
  francosTotalesMarea: number;
  francosMes: number;
  detalleFrancos: FrancoDiaDetalleDto[];
}

export class PlanillaFrancosResponseDto {
  year: number;
  month: number;
  items: FrancoMareaRowDto[];
}
