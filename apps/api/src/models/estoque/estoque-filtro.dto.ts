import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginacaoQueryDto } from '../common/paginacao-query.dto';

/**
 * Filtros e paginação para consulta do saldo atual de produtos no estoque (CU04 – UC01).
 */
export class EstoqueFiltroDto extends PaginacaoQueryDto {
  @ApiPropertyOptional({
    example: 'PVC',
    description: 'Filtrar produtos pelo nome ou código informado',
  })
  @IsString()
  @IsOptional()
  nome?: string;

  @ApiPropertyOptional({
    example: 'PVC',
    description: 'Alias para filtrar produtos pelo nome ou código informado',
  })
  @IsString()
  @IsOptional()
  busca?: string;

  @ApiPropertyOptional({
    example: 'true',
    enum: ['true', '1', 'false', '0'],
    description:
      'Se true ou 1, retorna apenas produtos com estoque abaixo do limite mínimo configurado',
  })
  @IsIn(['true', '1', 'false', '0'])
  @IsOptional()
  estoqueBaixo?: string;
}
