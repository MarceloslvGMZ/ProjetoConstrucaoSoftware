import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';
import { PapelCalculoMaterial } from './produto.model';

/**
 * Payload de entrada para cadastro de um novo produto no catálogo (CU03 – UC02).
 */
export class CreateProdutoDto {
  @ApiProperty({
    example: 'PVC-200-6M',
    description: 'Código único do produto no catálogo (RN01)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Código do produto é obrigatório' })
  codigo!: string;

  @ApiProperty({
    example: 'Régua de PVC Branco 20cm x 6m',
    description: 'Nome do produto ou material',
  })
  @IsString()
  @IsNotEmpty({ message: 'Nome do produto é obrigatório' })
  nome!: string;

  @ApiProperty({
    example: 'Forro de PVC',
    description:
      'Categoria do produto (ex.: Forro de PVC, Perfis e Acabamentos, Placas de Drywall, Parafusos e Fixadores, Acessórios)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Categoria do produto é obrigatória' })
  categoria!: string;

  @ApiProperty({
    example: 'barra',
    description:
      'Unidade de medida (ex.: unidade, metro, metro quadrado, barra, caixa, placa, kit)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Unidade de medida é obrigatória' })
  unidadeMedida!: string;

  @ApiProperty({
    example: 35.0,
    description: 'Valor unitário do produto (deve ser maior que zero — RN02)',
    minimum: 0.01,
  })
  @IsNumber({}, { message: 'Valor unitário deve ser numérico' })
  @IsPositive({ message: 'O valor unitário deve ser maior que zero' })
  valorUnitario!: number;

  @ApiPropertyOptional({
    example: 30,
    description:
      'Limite mínimo recomendado de estoque para alerta de estoque baixo (padrão 30, não pode ser negativo)',
    minimum: 0,
    default: 30,
  })
  @IsOptional()
  @IsNumber({}, { message: 'Limite mínimo de estoque deve ser numérico' })
  @Min(0, { message: 'O limite mínimo de estoque não pode ser negativo' })
  limiteMinimoEstoque?: number;

  @ApiPropertyOptional({
    example: 0.85,
    description:
      'Coeficiente de consumo utilizado pelo cálculo padrão de materiais (opcional, não pode ser negativo — RN02). Para REGUA/EMENDA/KIT: unidades por m²; para CANTONEIRA: unidades por metro de perímetro.',
    minimum: 0,
  })
  @IsNumber({}, { message: 'Coeficiente de consumo deve ser numérico' })
  @Min(0, { message: 'O coeficiente de consumo não pode ser negativo' })
  @IsOptional()
  coeficienteConsumo?: number | null;

  @ApiPropertyOptional({
    enum: PapelCalculoMaterial,
    example: PapelCalculoMaterial.REGUA,
    description:
      'Papel do produto nas fórmulas do CU05 (Cálculo de Materiais). Ausente = não participa do cálculo automático.',
  })
  @IsEnum(PapelCalculoMaterial, {
    message: 'Papel de cálculo inválido',
  })
  @IsOptional()
  papelCalculo?: PapelCalculoMaterial | null;

  @ApiPropertyOptional({
    example: 'PVC Branco',
    description:
      'Tipo de acabamento associado (ex.: PVC Branco, PVC Amadeirado). Usado pela calculadora para selecionar a régua principal.',
  })
  @IsString()
  @IsOptional()
  tipoAcabamento?: string | null;

  @ApiPropertyOptional({
    example: 'Régua de PVC branco liso 200mm x 6000mm, espessura 8mm',
    description: 'Descrição técnica e características do produto',
  })
  @IsString()
  @IsOptional()
  descricao?: string;

  @ApiPropertyOptional({
    example: false,
    description:
      'Confirmação explícita do usuário quando o nome informado já existir em outro produto (RN01 / UC02 FA4)',
    default: false,
  })
  @IsBoolean()
  @IsOptional()
  confirmarNomeDuplicado?: boolean;
}
