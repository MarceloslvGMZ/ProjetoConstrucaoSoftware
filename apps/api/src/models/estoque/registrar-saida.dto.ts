import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { MotivoSaidaEstoque } from './estoque.model';

/**
 * Payload para registrar uma saída de estoque (uso ou consumo) (CU04 – UC03).
 */
export class RegistrarSaidaEstoqueDto {
  @ApiProperty({
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    description: 'Identificador do produto a ser baixado do estoque (R2)',
  })
  @IsString()
  @IsNotEmpty({ message: 'O produto é obrigatório' })
  produtoId!: string;

  @ApiProperty({
    example: 10,
    description:
      'Quantidade da saída (maior que zero e menor ou igual ao saldo disponível — R3 / R4)',
    minimum: 0.01,
  })
  @IsNumber({}, { message: 'A quantidade deve ser numérica' })
  @IsPositive({ message: 'A quantidade informada deve ser maior que zero' })
  quantidade!: number;

  @ApiProperty({
    enum: MotivoSaidaEstoque,
    example: MotivoSaidaEstoque.USO,
    description: 'Motivo da saída: Uso ou Consumo (R3)',
  })
  @IsEnum(MotivoSaidaEstoque, {
    message: 'Motivo da saída deve ser Uso ou Consumo',
  })
  motivo!: MotivoSaidaEstoque;

  @ApiPropertyOptional({
    example: '2026-11-23T14:30:00.000Z',
    description:
      'Data da movimentação. Quando não informada, utiliza a data/hora atual (R5)',
  })
  @IsString()
  @IsOptional()
  data?: string;

  @ApiPropertyOptional({
    example: 'Material separado para obra do Orçamento #1001',
    description: 'Observação opcional da saída',
  })
  @IsString()
  @IsOptional()
  observacao?: string;

  @ApiPropertyOptional({
    example: 'LOTE-2026-01',
    maxLength: 60,
    description: 'Identificador opcional do lote a ser baixado',
  })
  @IsString()
  @MaxLength(60, { message: 'O lote deve ter no máximo 60 caracteres' })
  @IsOptional()
  lote?: string;
}
