import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Ajuste de acabamento e/ou margem após um cálculo (fluxo alternativo CU05).
 */
export class RecalcularDto {
  @ApiPropertyOptional({
    example: 'PVC Amadeirado',
    description: 'Novo tipo de acabamento',
  })
  @IsString()
  @IsOptional()
  tipoAcabamento?: string;

  @ApiPropertyOptional({
    example: 15,
    description: 'Nova margem de perda (%)',
    minimum: 0,
    maximum: 50,
  })
  @IsNumber({}, { message: 'Margem de perda deve ser numérica' })
  @Min(0)
  @Max(50)
  @IsOptional()
  margemPerdaPercentual?: number;

  @ApiPropertyOptional({
    example: 'Casa João - Atualizado',
    description: 'Nome opcional do cálculo',
    maxLength: 120,
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nome?: string;
}
