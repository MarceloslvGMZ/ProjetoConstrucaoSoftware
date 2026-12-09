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
import { MotivoEntradaEstoque } from './estoque.model';

/**
 * Payload para registrar uma entrada de estoque (reposição ou compra) (CU04 – UC02).
 */
export class RegistrarEntradaEstoqueDto {
  @ApiProperty({
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    description:
      'Identificador do produto ativo que receberá a entrada (R2 / R4)',
  })
  @IsString()
  @IsNotEmpty({ message: 'O produto é obrigatório' })
  produtoId!: string;

  @ApiProperty({
    example: 50,
    description: 'Quantidade a dar entrada (deve ser maior que zero — R3)',
    minimum: 0.01,
  })
  @IsNumber({}, { message: 'A quantidade deve ser numérica' })
  @IsPositive({ message: 'A quantidade informada deve ser maior que zero' })
  quantidade!: number;

  @ApiProperty({
    enum: MotivoEntradaEstoque,
    example: MotivoEntradaEstoque.COMPRA,
    description: 'Motivo da entrada: Reposicao (Reposição) ou Compra (R3)',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const normalizado = value.trim().toLowerCase();
    if (normalizado === 'reposição' || normalizado === 'reposicao') {
      return MotivoEntradaEstoque.REPOSICAO;
    }
    if (normalizado === 'compra') {
      return MotivoEntradaEstoque.COMPRA;
    }
    return value;
  })
  @IsEnum(MotivoEntradaEstoque, {
    message: 'Motivo da entrada deve ser Reposicao ou Compra',
  })
  motivo!: MotivoEntradaEstoque;

  @ApiPropertyOptional({
    example: '2026-11-23T12:00:00.000Z',
    description:
      'Data da movimentação. Quando não informada, utiliza a data/hora atual (R5)',
  })
  @IsString()
  @IsOptional()
  data?: string;

  @ApiPropertyOptional({
    example: 'Nota Fiscal #4521 - Fornecedor PlastForro',
    description: 'Observações complementares da entrada',
  })
  @IsString()
  @IsOptional()
  observacao?: string;

  @ApiPropertyOptional({
    example: 'LOTE-2026-01',
    maxLength: 60,
    description: 'Identificador opcional do lote do material',
  })
  @IsString()
  @MaxLength(60, { message: 'O lote deve ter no máximo 60 caracteres' })
  @IsOptional()
  lote?: string;
}
