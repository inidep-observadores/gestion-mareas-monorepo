import { ArrayNotEmpty, IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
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
    @IsIn(['especie', 'puerto', 'arte', 'producto'])
    entidad!: 'especie' | 'puerto' | 'arte' | 'producto';

    @IsUUID()
    obsUuid!: string;

    @IsUUID()
    sigmaId!: string;
}

export class ConciliarCatalogosDto {
    @IsArray()
    @ArrayNotEmpty()
    @ValidateNested({ each: true })
    @Type(() => EquivalenciaItemDto)
    equivalencias!: EquivalenciaItemDto[];
}
