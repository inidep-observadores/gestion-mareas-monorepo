import { Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayNotEmpty, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min,
    ValidateNested,
} from 'class-validator';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Un registro que se guarda con lo que contiene, o que se borra. */
export class CambioDto {
    @IsIn(['guardar', 'eliminar'])
    accion!: 'guardar' | 'eliminar';

    @IsString()
    @IsNotEmpty()
    tabla!: string;

    /** Sin id, se agrega. */
    @IsOptional()
    @IsUUID('all')
    id?: string;

    /** El registro que lo contiene (el lance de una muestra). En uno que ya existe, lo pasa a otro. */
    @IsOptional()
    @IsUUID('all')
    contenedorId?: string;

    /** Los datos con los nombres del contrato de OBS 2027. */
    @IsOptional()
    @IsObject()
    datos?: Record<string, unknown>;
}

export class ControlLargoPesoDto {
    @IsBoolean()
    activo!: boolean;
}

/** Lo que se confirma junto: un formulario o una baja. */
export class OperacionDto {
    @IsArray()
    @ArrayNotEmpty()
    @ArrayMaxSize(500)
    @ValidateNested({ each: true })
    @Type(() => CambioDto)
    cambios!: CambioDto[];

    @IsOptional()
    @IsString()
    @MaxLength(500)
    motivo?: string;
}

export class RenglonProduccionDto {
    @IsUUID('all')
    mareaProductoId!: string;

    @IsOptional()
    @IsString()
    categoria!: string | null;

    @IsOptional()
    @IsInt()
    @Min(0)
    cajas?: number | null;

    @IsOptional()
    @IsInt()
    @Min(0)
    bolsas?: number | null;

    @IsOptional()
    @IsInt()
    @Min(0)
    piezas?: number | null;

    @IsOptional()
    @IsInt()
    @Min(0)
    pesoG?: number | null;
}

export class GuardarProduccionDiaDto {
    @Matches(FECHA, { message: 'La fecha no es válida' })
    fecha!: string;

    @IsOptional()
    @IsUUID('all')
    lanceId?: string | null;

    @IsArray()
    @ArrayMaxSize(500)
    @ValidateNested({ each: true })
    @Type(() => RenglonProduccionDto)
    items!: RenglonProduccionDto[];
}

export class AceptarAdvertenciaDto {
    @IsString()
    @IsNotEmpty()
    codigoRegla!: string;

    @IsString()
    @IsNotEmpty()
    tabla!: string;

    @IsOptional()
    @IsString()
    registroId?: string;

    @IsOptional()
    @IsString()
    campo?: string;

    @IsString()
    @IsNotEmpty()
    mensaje!: string;

    @IsString()
    @IsNotEmpty()
    comentario!: string;
}

export class ReemplazarEspecieDto {
    @IsUUID('all')
    especieOrigenId!: string;

    @IsUUID('all')
    especieDestinoId!: string;

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class RecalcularPesosDto {
    @IsOptional()
    @IsUUID('all')
    muestraId?: string;

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class DesplazarFechasDto {
    @IsInt()
    nroLanceDesde!: number;

    @IsInt()
    nroLanceHasta!: number;

    @IsInt()
    @Min(-3660)
    @Max(3660)
    diasDelta!: number;

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class ConvertirDescartesDto {
    @IsArray()
    @IsUUID('all', { each: true })
    lanceIds!: string[];

    /** 0 kg, 1 % */
    @IsIn([0, 1])
    tipoDestino!: 0 | 1;

    /** Estaba mal la unidad y no el número. Si no, se pasa al valor equivalente. */
    @IsBoolean()
    conservarNumero!: boolean;

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class UnificarArtesDto {
    @IsIn(['red', 'palangre'])
    tipo!: 'red' | 'palangre';

    /** La que queda. */
    @IsUUID('all')
    destinoId!: string;

    /** Las que se reemplazan y se quitan. */
    @IsArray()
    @ArrayNotEmpty()
    @IsUUID('all', { each: true })
    origenIds!: string[];

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class CambiarFactorDto {
    @IsUUID('all')
    mareaProductoId!: string;

    @IsInt()
    @Min(1)
    factorConversionX100!: number;

    @IsOptional()
    @IsInt()
    @Min(1)
    factorBuqueX100?: number | null;

    /** Sin fecha se corrige en todo lo cargado; con ella, desde ese día y el factor anterior se conserva. */
    @IsOptional()
    @Matches(FECHA, { message: 'La fecha no es válida' })
    desde?: string;

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class AceptarReglaDto {
    @IsString()
    @IsNotEmpty()
    codigoRegla!: string;

    @IsString()
    @IsNotEmpty()
    comentario!: string;
}

export class ReabrirLoteDto {
    @IsString()
    @IsNotEmpty()
    motivo!: string;
}

export class ReasignarLoteDto {
    @IsUUID('all')
    usuarioId!: string;
}
