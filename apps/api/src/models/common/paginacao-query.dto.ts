import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const PAGINACAO_LIMITE_PADRAO = 10;
export const PAGINACAO_LIMITE_MAXIMO = 100;

/**
 * Parâmetros padrão de paginação para endpoints de listagem.
 */
export class PaginacaoQueryDto {
  @ApiPropertyOptional({
    example: 1,
    minimum: 1,
    default: 1,
    description: 'Número da página (inicia em 1)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    example: PAGINACAO_LIMITE_PADRAO,
    minimum: 1,
    maximum: PAGINACAO_LIMITE_MAXIMO,
    default: PAGINACAO_LIMITE_PADRAO,
    description: 'Quantidade de registros por página (máximo 100)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGINACAO_LIMITE_MAXIMO)
  limit?: number;
}

export interface PaginacaoMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function normalizarPaginacao(dto?: { page?: number; limit?: number }): {
  page: number;
  limit: number;
  skip: number;
} {
  const rawPage =
    dto?.page !== undefined && dto?.page !== null ? Number(dto.page) : NaN;
  const page =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const rawLimit =
    dto?.limit !== undefined && dto?.limit !== null ? Number(dto.limit) : NaN;
  const limit = Number.isFinite(rawLimit)
    ? Math.min(PAGINACAO_LIMITE_MAXIMO, Math.max(1, Math.floor(rawLimit)))
    : PAGINACAO_LIMITE_PADRAO;

  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export function calcularPaginacao(
  total: number,
  page: number,
  limit: number,
): PaginacaoMeta {
  const totalNormalizado = Math.max(0, total);
  const totalPages =
    totalNormalizado === 0 ? 0 : Math.ceil(totalNormalizado / limit);
  return {
    total: totalNormalizado,
    page,
    limit,
    totalPages,
  };
}
