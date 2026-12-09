import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * Payload da aba "Assistente de IA" (CU05).
 */
export class InterpretarIaDto {
  @ApiProperty({
    example: '2 cômodos de 3x3 e outro de 7x9, forro PVC branco',
    description:
      'Texto livre com medidas dos cômodos e materiais desejados (mensagem do cliente — R1)',
  })
  @IsString()
  @MinLength(1, { message: 'Informe as medidas em texto livre' })
  @MaxLength(4000)
  textoLivre!: string;

  @ApiPropertyOptional({
    example: 'PVC Branco',
    description:
      'Tipo de acabamento preferido. Se omitido, o assistente tenta inferir do texto ou usa o padrão do catálogo.',
  })
  @IsString()
  @IsOptional()
  tipoAcabamento?: string;

  @ApiPropertyOptional({
    example: 10,
    description: 'Margem de perda em percentual (padrão: 10)',
    minimum: 0,
    maximum: 50,
    default: 10,
  })
  @IsNumber({}, { message: 'Margem de perda deve ser numérica' })
  @Min(0)
  @Max(50)
  @IsOptional()
  margemPerdaPercentual?: number;

  @ApiPropertyOptional({
    example: 'Apartamento Maria',
    description: 'Nome opcional do cálculo',
    maxLength: 120,
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nome?: string;
}
