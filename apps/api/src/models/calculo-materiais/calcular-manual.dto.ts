import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Payload da aba "Cálculo Manual" (CU05).
 */
export class CalcularManualDto {
  @ApiProperty({
    example: 4,
    description: 'Largura do cômodo em metros (obrigatória, > 0 — R1)',
    minimum: 0.01,
  })
  @IsNumber({}, { message: 'Largura deve ser numérica' })
  @IsPositive({ message: 'Largura deve ser maior que zero' })
  larguraM!: number;

  @ApiProperty({
    example: 5,
    description: 'Comprimento do cômodo em metros (obrigatório, > 0 — R1)',
    minimum: 0.01,
  })
  @IsNumber({}, { message: 'Comprimento deve ser numérico' })
  @IsPositive({ message: 'Comprimento deve ser maior que zero' })
  comprimentoM!: number;

  @ApiProperty({
    example: 'PVC Branco',
    description: 'Tipo de acabamento (ex.: PVC Branco, PVC Amadeirado — R2)',
  })
  @IsString()
  tipoAcabamento!: string;

  @ApiProperty({
    example: 10,
    description: 'Margem de perda em percentual (ex.: 10 — R2)',
    minimum: 0,
    maximum: 50,
  })
  @IsNumber({}, { message: 'Margem de perda deve ser numérica' })
  @Min(0, { message: 'Margem de perda não pode ser negativa' })
  @Max(50, { message: 'Margem de perda não pode exceder 50%' })
  margemPerdaPercentual!: number;

  @ApiPropertyOptional({
    example: 'Sala',
    description: 'Nome opcional do ambiente',
  })
  @IsString()
  @IsOptional()
  nomeAmbiente?: string;

  @ApiPropertyOptional({
    example: 'Casa João - Sala',
    description: 'Nome opcional do cálculo',
    maxLength: 120,
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nome?: string;
}
