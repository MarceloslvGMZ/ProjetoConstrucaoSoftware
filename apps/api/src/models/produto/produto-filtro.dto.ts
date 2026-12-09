import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginacaoQueryDto } from '../common/paginacao-query.dto';
import { SituacaoProduto } from './produto.model';

/**
 * Filtros de busca para consulta de produtos no catálogo (CU03 – UC01).
 */
export class ProdutoFiltroDto extends PaginacaoQueryDto {
  @ApiPropertyOptional({
    example: 'PVC',
    description: 'Buscar por nome ou código do produto (busca parcial)',
  })
  @IsString()
  @IsOptional()
  busca?: string;

  @ApiPropertyOptional({
    example: 'Forro de PVC',
    description: 'Filtrar pela categoria do produto',
  })
  @IsString()
  @IsOptional()
  categoria?: string;

  @ApiPropertyOptional({
    enum: SituacaoProduto,
    example: SituacaoProduto.ATIVO,
    description: 'Filtrar pela situação (Ativo ou Inativo)',
  })
  @IsEnum(SituacaoProduto)
  @IsOptional()
  situacao?: SituacaoProduto;
}
