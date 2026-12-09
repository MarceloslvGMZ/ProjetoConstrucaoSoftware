import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PaginacaoQueryDto } from '../common/paginacao-query.dto';

/**
 * Filtros de busca e paginação para consulta de usuários (CU01).
 */
export class UsuarioFiltroDto extends PaginacaoQueryDto {
  @ApiPropertyOptional({
    example: 'Vendas',
    description: 'Busca por nome ou função',
  })
  @IsString()
  @IsOptional()
  filtro?: string;
}
