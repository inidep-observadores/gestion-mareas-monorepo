import { IsArray, IsBoolean, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class ActualizarRegistroStagingDto {
    @IsString()
    @IsNotEmpty()
    tabla!: string;

    @IsUUID()
    registroId!: string;

    @IsObject()
    cambios!: Record<string, any>;

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class CrearRegistroStagingDto {
    @IsString()
    @IsNotEmpty()
    tabla!: string;

    @IsObject()
    datos!: Record<string, any>;

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class GuardarProduccionDiaDto {
    @IsString()
    @IsNotEmpty()
    fecha!: string;

    @IsOptional()
    @IsUUID()
    lanceId?: string | null;

    @IsArray()
    items!: Array<{
        mareaProductoId: string;
        categoria: string | null;
        cajas?: number | null;
        bolsas?: number | null;
        piezas?: number | null;
        pesoG?: number | null;
    }>;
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
    @IsUUID()
    especieOrigenId!: string;

    @IsUUID()
    especieDestinoId!: string;

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class RecalcularPesosDto {
    @IsOptional()
    @IsUUID()
    muestraId?: string;

    @IsBoolean()
    aplicarCambios!: boolean;
}

export class DesplazarFechasDto {
    @IsInt()
    nroLanceDesde!: number;

    @IsInt()
    nroLanceHasta!: number;

    @IsInt()
    diasDelta!: number;

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class ConvertirDescartesDto {
    @IsArray()
    @IsUUID('4', { each: true })
    lanceIds!: string[];

    @IsInt()
    tipoDestino!: 0 | 1; // 0 = kg, 1 = %

    @IsOptional()
    @IsString()
    motivo?: string;
}

export class ConsolidarLoteDto {
    @IsOptional()
    @IsBoolean()
    confirmarAdvertenciasPendientes?: boolean;
}

export class ReabrirLoteDto {
    @IsString()
    @IsNotEmpty()
    motivo!: string;
}

export class ReasignarLoteDto {
    @IsUUID()
    usuarioId!: string;
}
