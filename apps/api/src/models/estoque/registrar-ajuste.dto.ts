import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { TipoAjusteEstoque } from './estoque.model';

/**
 * Payload para registrar uma movimentação de ajuste de estoque (CU04 – UC04).
 */
export class RegistrarAjusteEstoqueDto {
  @ApiProperty({
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    description: 'Identificador do produto cujo saldo será ajustado (R2)',
  })
  @IsString()
  @IsNotEmpty({ message: 'O produto é obrigatório' })
  produtoId!: string;

  @ApiProperty({
    enum: TipoAjusteEstoque,
    example: TipoAjusteEstoque.REDUZIR,
    description:
      'Tipo de ajuste: Acrescentar (Acréscimo) ou Reduzir (Redução) a quantidade em estoque (R2)',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const normalizado = value.trim().toLowerCase();
    if (
      normalizado === 'acréscimo' ||
      normalizado === 'acrescimo' ||
      normalizado === 'acrescentar'
    ) {
      return TipoAjusteEstoque.ACRESCENTAR;
    }
    if (
      normalizado === 'redução' ||
      normalizado === 'reducao' ||
      normalizado === 'reduzir'
    ) {
      return TipoAjusteEstoque.REDUZIR;
    }
    return value;
  })
  @IsEnum(TipoAjusteEstoque, {
    message:
      'O tipo de ajuste deve ser Acrescentar (Acréscimo) ou Reduzir (Redução)',
  })
  tipoAjuste!: TipoAjusteEstoque;

  @ApiProperty({
    example: 2,
    description: 'Quantidade do ajuste (deve ser maior que zero — R3)',
    minimum: 0.01,
  })
  @IsNumber({}, { message: 'A quantidade deve ser numérica' })
  @IsPositive({ message: 'A quantidade informada deve ser maior que zero' })
  quantidade!: number;

  @ApiProperty({
    example: 'Avaria identificada durante conferência física no galpão',
    description:
      'Justificativa obrigatória que explica o motivo do ajuste (R3)',
  })
  @IsString()
  @IsNotEmpty({ message: 'A justificativa é de preenchimento obrigatório' })
  justificativa!: string;

  @ApiPropertyOptional({
    example: '2026-11-23T16:00:00.000Z',
    description:
      'Data do ajuste. Quando não informada, utiliza a data/hora atual (R2)',
  })
  @IsString()
  @IsOptional()
  data?: string;

  @ApiPropertyOptional({
    example: 'Conferência realizada pelo turno da manhã',
    description:
      'Observação complementar opcional exibida no modal Registrar ajuste do protótipo',
  })
  @IsString()
  @IsOptional()
  observacao?: string;

  @ApiPropertyOptional({
    example: 'mov-uuid-origem',
    description:
      'Identificador opcional da movimentação de origem sendo corrigida a partir do histórico (UC04 FA4 / R5)',
  })
  @IsString()
  @IsOptional()
  movimentacaoOrigemId?: string;

  @ApiPropertyOptional({
    example: 'LOTE-2026-01',
    maxLength: 60,
    description:
      'Identificador opcional do lote ajustado (quando omitido com movimentacaoOrigemId, herda o lote da movimentação original)',
  })
  @IsString()
  @MaxLength(60, { message: 'O lote deve ter no máximo 60 caracteres' })
  @IsOptional()
  lote?: string;
}
