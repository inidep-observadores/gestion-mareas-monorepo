export class MareaFrancoDiaDto {
  fecha: string;
  esFinSemana: boolean;
  feriadoNombre: string | null;
}

export class MareaFrancoObservadorDto {
  observadorId: string;
  nombre: string;
  apellido: string;
  esSecundario: boolean;
  totalFrancos: number;
  detalleFrancos: MareaFrancoDiaDto[];
}

export class MareaFrancosResponseDto {
  mareaId: string;
  totalFrancos: number;
  observadores: MareaFrancoObservadorDto[];
}
