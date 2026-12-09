import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginacaoQueryDto } from '../common/paginacao-query.dto';
import { TipoMovimentacaoEstoque } from './estoque.model';

/**
 * Filtros para consulta do histórico de movimentações de estoque (CU04 – UC05).
 */
export class HistoricoMovimentacaoFiltroDto extends PaginacaoQueryDto {
  @ApiPropertyOptional({
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    description: 'Filtrar movimentações por ID exato do produto',
  })
  @IsString()
  @IsOptional()
  produtoId?: string;

  @ApiPropertyOptional({
    example: 'Régua de PVC',
    description: 'Filtrar movimentações por nome ou código do produto',
  })
  @IsString()
  @IsOptional()
  produto?: string;

  @ApiPropertyOptional({
    enum: TipoMovimentacaoEstoque,
    example: TipoMovimentacaoEstoque.ENTRADA,
    description:
      'Filtrar por tipo de movimentação (Entrada, Saida/Saída ou Ajuste)',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const normalizado = value.trim().toLowerCase();
    if (normalizado === 'entrada') {
      return TipoMovimentacaoEstoque.ENTRADA;
    }
    if (normalizado === 'saída' || normalizado === 'saida') {
      return TipoMovimentacaoEstoque.SAIDA;
    }
    if (normalizado === 'ajuste') {
      return TipoMovimentacaoEstoque.AJUSTE;
    }
    return value;
  })
  @IsEnum(TipoMovimentacaoEstoque)
  @IsOptional()
  tipo?: TipoMovimentacaoEstoque;

  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Data inicial do período (YYYY-MM-DD)',
  })
  @IsString()
  @IsOptional()
  periodoInicial?: string;

  @ApiPropertyOptional({
    example: '2026-11-30',
    description: 'Data final do período (YYYY-MM-DD)',
  })
  @IsString()
  @IsOptional()
  periodoFinal?: string;

  @ApiPropertyOptional({
    example: 'LOTE-2026-01',
    maxLength: 60,
    description: 'Filtrar movimentações por código de lote (busca parcial)',
  })
  @IsString()
  @MaxLength(60, { message: 'O lote deve ter no máximo 60 caracteres' })
  @IsOptional()
  lote?: string;
}
