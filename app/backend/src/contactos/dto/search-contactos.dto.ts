import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ContactosViewType } from '../interfaces/contactos-data.interface';

const parseOptionalBoolean = ({ value }: { value: unknown }): boolean | undefined => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    return value.toLowerCase() === 'true' || value === '1';
  }
  return Boolean(value);
};

export class SearchContactosDto {
  @IsOptional()
  @IsIn(['contactos', 'buques', 'designaciones'])
  view: ContactosViewType = 'contactos';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  tipo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  confianza?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  tipoDominio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  localidad?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  fuente?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  anio?: string;

  @IsOptional()
  @Transform(parseOptionalBoolean)
  @IsBoolean()
  soloExt?: boolean;

  @IsOptional()
  @Transform(parseOptionalBoolean)
  @IsBoolean()
  conTel?: boolean;

  @IsOptional()
  @Transform(parseOptionalBoolean)
  @IsBoolean()
  conCorreos?: boolean;

  @IsOptional()
  @Transform(parseOptionalBoolean)
  @IsBoolean()
  noCoincide?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  sort?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(80)
  limit = 60;
}
