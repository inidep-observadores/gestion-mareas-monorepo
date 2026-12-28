import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class GenerarInformeFinalDto {
    @IsUUID(undefined, { message: 'Debe elegir quién preparó el informe.' })
    preparadoPorId: string;

    @IsOptional()
    @IsString()
    @MaxLength(2000, { message: 'El registro de aves y mamíferos admite hasta 2000 caracteres.' })
    registroAvesMamiferos?: string;

    @IsOptional()
    @IsString()
    @MaxLength(2000, { message: 'El texto sobre aleteo admite hasta 2000 caracteres.' })
    aleteo?: string;

    @IsOptional()
    @IsString()
    @MaxLength(2000, { message: 'El texto sobre habitabilidad admite hasta 2000 caracteres.' })
    habitabilidad?: string;
}
