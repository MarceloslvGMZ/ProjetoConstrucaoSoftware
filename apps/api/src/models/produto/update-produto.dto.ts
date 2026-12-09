import { ApiPropertyOptional } from '@nestjs/swagger';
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
import { PapelCalculoMaterial, SituacaoProduto } from './produto.model';

/**
 * Payload para alteração cadastral ou inativação/reativação de produto (CU03 – UC03 / UC04).
 */
export class UpdateProdutoDto {
  @ApiPropertyOptional({
    example: 'PVC-200-6M',
    description: 'Código único do produto (RN01)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Código não pode ser vazio' })
  @IsOptional()
  codigo?: string;

  @ApiPropertyOptional({
    example: 'Régua de PVC Branco 20cm x 6m Premium',
    description: 'Nome do produto ou material',
  })
  @IsString()
  @IsNotEmpty({ message: 'Nome não pode ser vazio' })
  @IsOptional()
  nome?: string;

  @ApiPropertyOptional({
    example: 'Forro de PVC',
    description: 'Categoria do produto',
  })
  @IsString()
  @IsNotEmpty({ message: 'Categoria não pode ser vazia' })
  @IsOptional()
  categoria?: string;

  @ApiPropertyOptional({
    example: 'barra',
    description: 'Unidade de medida do produto',
  })
  @IsString()
  @IsNotEmpty({ message: 'Unidade de medida não pode ser vazia' })
  @IsOptional()
  unidadeMedida?: string;

  @ApiPropertyOptional({
    example: 38.5,
    description:
      'Novo valor unitário (maior que zero, aplicável apenas para usos futuros — RN02 / RN05)',
    minimum: 0.01,
  })
  @IsNumber({}, { message: 'Valor unitário deve ser numérico' })
  @IsPositive({ message: 'O valor unitário deve ser maior que zero' })
  @IsOptional()
  valorUnitario?: number;

  @ApiPropertyOptional({
    example: 30,
    description:
      'Limite mínimo recomendado de estoque para alerta de estoque baixo (não pode ser negativo)',
    minimum: 0,
  })
  @IsOptional()
  @IsNumber({}, { message: 'Limite mínimo de estoque deve ser numérico' })
  @Min(0, { message: 'O limite mínimo de estoque não pode ser negativo' })
  limiteMinimoEstoque?: number;

  @ApiPropertyOptional({
    example: 0.85,
    description: 'Coeficiente de consumo (não pode ser negativo — RN02)',
    minimum: 0,
  })
  @IsNumber({}, { message: 'Coeficiente de consumo deve ser numérico' })
  @Min(0, { message: 'O coeficiente de consumo não pode ser negativo' })
  @IsOptional()
  coeficienteConsumo?: number | null;

  @ApiPropertyOptional({
    enum: PapelCalculoMaterial,
    example: PapelCalculoMaterial.REGUA,
    description: 'Papel do produto nas fórmulas do CU05',
  })
  @IsEnum(PapelCalculoMaterial, {
    message: 'Papel de cálculo inválido',
  })
  @IsOptional()
  papelCalculo?: PapelCalculoMaterial | null;

  @ApiPropertyOptional({
    example: 'PVC Branco',
    description: 'Tipo de acabamento associado ao produto',
  })
  @IsString()
  @IsOptional()
  tipoAcabamento?: string | null;

  @ApiPropertyOptional({
    example: 'Régua de PVC branco liso 200mm x 6000mm',
    description: 'Descrição e características do produto',
  })
  @IsString()
  @IsOptional()
  descricao?: string;

  @ApiPropertyOptional({
    enum: SituacaoProduto,
    example: SituacaoProduto.ATIVO,
    description: 'Situação do produto: Ativo ou Inativo (UC04 / RN04)',
  })
  @IsEnum(SituacaoProduto, {
    message: 'Situação deve ser Ativo ou Inativo',
  })
  @IsOptional()
  situacao?: SituacaoProduto;

  @ApiPropertyOptional({
    example: false,
    description:
      'Confirmação explícita caso o novo nome já exista em outro produto (RN01 / UC03 FA3)',
    default: false,
  })
  @IsBoolean()
  @IsOptional()
  confirmarNomeDuplicado?: boolean;
}
