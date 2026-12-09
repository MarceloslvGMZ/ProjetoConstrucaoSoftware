import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const SELETOR_LIMITE_PADRAO = 20;
export const SELETOR_LIMITE_MAXIMO = 100;

/**
 * Parâmetros padrão de busca e limite para endpoints de seleção (autocomplete).
 */
export class BuscaSeletorQueryDto {
  @ApiPropertyOptional({
    maxLength: 120,
    description: 'Termo de busca textual para filtrar registros do seletor',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  busca?: string;

  @ApiPropertyOptional({
    example: SELETOR_LIMITE_PADRAO,
    minimum: 1,
    maximum: SELETOR_LIMITE_MAXIMO,
    default: SELETOR_LIMITE_PADRAO,
    description:
      'Quantidade máxima de registros retornados (padrão 20, máximo 100)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(SELETOR_LIMITE_MAXIMO)
  limit?: number;
}

export interface SeletorResultado<T> {
  itens: T[];
  total: number;
  limit: number;
}

export function normalizarBuscaSeletor(dto?: BuscaSeletorQueryDto): {
  busca?: string;
  limit: number;
} {
  const trimmed = dto?.busca?.trim();
  const busca = trimmed ? trimmed : undefined;

  const rawLimit =
    dto?.limit !== undefined && dto?.limit !== null ? Number(dto.limit) : NaN;
  const limit = Number.isFinite(rawLimit)
    ? Math.min(SELETOR_LIMITE_MAXIMO, Math.max(1, Math.floor(rawLimit)))
    : SELETOR_LIMITE_PADRAO;

  return { busca, limit };
}
