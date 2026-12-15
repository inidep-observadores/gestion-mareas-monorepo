import { IsArray, IsBoolean, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class ImportarMareaOpcionesDto {
    @IsOptional()
    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    confirmarReemplazo?: boolean;

    @IsOptional()
    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    confirmarDiferenciaCabecera?: boolean;

    @IsOptional()
    @IsString()
    motivoDiferenciaCabecera?: string;
}

export class EquivalenciaItemDto {
    @IsString()
    entidad!: 'especie' | 'buque' | 'puerto' | 'arte' | 'producto';

    @IsUUID()
    obsUuid!: string;

    @IsUUID()
    sigmaId!: string;

    @IsOptional()
    @IsString()
    claveNatural?: string;
}

export class ConciliarCatalogosDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => EquivalenciaItemDto)
    equivalencias!: EquivalenciaItemDto[];
}
