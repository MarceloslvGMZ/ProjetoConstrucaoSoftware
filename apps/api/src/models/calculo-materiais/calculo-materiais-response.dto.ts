import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PapelCalculoMaterial } from '../produto/produto.model';
import {
  CalculoMateriais,
  ComodoIdentificado,
  ItemMaterialCalculado,
  OrigemCalculoMateriais,
} from './calculo-materiais.model';

export class ComodoIdentificadoDto {
  @ApiProperty({ example: 'Cômodo 1' })
  nome!: string;

  @ApiProperty({ example: 3 })
  larguraM!: number;

  @ApiProperty({ example: 3 })
  comprimentoM!: number;

  @ApiProperty({ example: 9 })
  areaM2!: number;

  @ApiProperty({
    example: false,
    description:
      'True quando largura/comprimento foram aproximados a partir de área em m²',
  })
  dimensoesInferidas!: boolean;

  static fromModel(comodo: ComodoIdentificado): ComodoIdentificadoDto {
    const dto = new ComodoIdentificadoDto();
    dto.nome = comodo.nome;
    dto.larguraM = comodo.larguraM;
    dto.comprimentoM = comodo.comprimentoM;
    dto.areaM2 = comodo.areaM2;
    dto.dimensoesInferidas = comodo.dimensoesInferidas;
    return dto;
  }
}

export class ItemMaterialCalculadoDto {
  @ApiProperty()
  produtoId!: string;

  @ApiProperty({ example: 'PVC-200-BR-6M' })
  produtoCodigo!: string;

  @ApiProperty({ example: 'Régua de PVC Branco 20cm x 6m' })
  descricao!: string;

  @ApiProperty({ enum: PapelCalculoMaterial })
  papelCalculo!: PapelCalculoMaterial;

  @ApiProperty({ example: 28 })
  quantidade!: number;

  @ApiProperty({ example: 'barra' })
  unidade!: string;

  @ApiProperty({ example: 35 })
  valorUnitarioEstimado!: number;

  @ApiProperty({ example: 980 })
  valorTotal!: number;

  static fromModel(item: ItemMaterialCalculado): ItemMaterialCalculadoDto {
    const dto = new ItemMaterialCalculadoDto();
    dto.produtoId = item.produtoId;
    dto.produtoCodigo = item.produtoCodigo;
    dto.descricao = item.descricao;
    dto.papelCalculo = item.papelCalculo;
    dto.quantidade = item.quantidade;
    dto.unidade = item.unidade;
    dto.valorUnitarioEstimado = item.valorUnitarioEstimado;
    dto.valorTotal = item.valorTotal;
    return dto;
  }
}

/**
 * Resposta completa da Calculadora de Materiais (CU05).
 */
export class CalculoMateriaisResponseDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({
    example: 'Casa João - Sala',
    nullable: true,
    description: 'Nome opcional atribuído ao cálculo',
  })
  nome!: string | null;

  @ApiProperty({ enum: OrigemCalculoMateriais })
  origem!: OrigemCalculoMateriais;

  @ApiProperty({ example: 'PVC Branco' })
  tipoAcabamento!: string;

  @ApiPropertyOptional({
    example:
      'O tipo de acabamento informado na descrição (PVC Rosa) não está disponível.',
    nullable: true,
    description:
      'Preenchido na interpretação por IA quando o texto cita um acabamento que não existe no catálogo. O cálculo usa PVC Branco.',
  })
  avisoAcabamento!: string | null;

  @ApiProperty({ example: 10 })
  margemPerdaPercentual!: number;

  @ApiProperty({ type: [ComodoIdentificadoDto] })
  comodos!: ComodoIdentificadoDto[];

  @ApiProperty({
    example: 2,
    description: 'Quantidade de cômodos identificados',
  })
  quantidadeComodos!: number;

  @ApiProperty({ example: 32, description: 'Área total calculada (m²)' })
  areaTotalM2!: number;

  @ApiProperty({ example: 28 })
  perimetroTotalM!: number;

  @ApiPropertyOptional({
    example: '2 cômodos de 3x3 e outro de 7x9',
    nullable: true,
  })
  textoLivreOriginal!: string | null;

  @ApiProperty({
    type: [ItemMaterialCalculadoDto],
    description: 'Lista de materiais estimados',
  })
  itens!: ItemMaterialCalculadoDto[];

  @ApiProperty({ example: 1450 })
  valorMateriais!: number;

  @ApiProperty({
    example: 896,
    description:
      'Valor estimado de instalação (área × tarifa R$/m²). Sugestão para mão de obra no CU06.',
  })
  valorInstalacaoEstimada!: number;

  @ApiProperty({
    example: 2346,
    description: 'Valor estimado total (materiais + instalação — R4)',
  })
  valorEstimadoTotal!: number;

  @ApiProperty({ example: 'Forro de PVC Branco' })
  tipoServico!: string;

  @ApiProperty({ example: 'Sala (4x5m)' })
  descricaoAmbientes!: string;

  @ApiProperty({
    example:
      'Encaminhe este id em POST /orcamentos (campo calculoMateriaisId) para emitir o orçamento (CU06).',
  })
  orientacaoGerarOrcamento!: string;

  @ApiProperty()
  dataCalculo!: Date;

  static fromModel(calculo: CalculoMateriais): CalculoMateriaisResponseDto {
    const dto = new CalculoMateriaisResponseDto();
    dto.id = calculo.id;
    dto.nome = calculo.nome ?? null;
    dto.origem = calculo.origem;
    dto.tipoAcabamento = calculo.tipoAcabamento;
    dto.avisoAcabamento = calculo.avisoAcabamento ?? null;
    dto.margemPerdaPercentual = calculo.margemPerdaPercentual;
    dto.comodos = calculo.comodos.map((c) =>
      ComodoIdentificadoDto.fromModel(c),
    );
    dto.quantidadeComodos = calculo.comodos.length;
    dto.areaTotalM2 = calculo.areaTotalM2;
    dto.perimetroTotalM = calculo.perimetroTotalM;
    dto.textoLivreOriginal = calculo.textoLivreOriginal;
    dto.itens = calculo.itens.map((i) => ItemMaterialCalculadoDto.fromModel(i));
    dto.valorMateriais = calculo.valorMateriais;
    dto.valorInstalacaoEstimada = calculo.valorInstalacaoEstimada;
    dto.valorEstimadoTotal = calculo.valorEstimadoTotal;
    dto.tipoServico = calculo.tipoServico;
    dto.descricaoAmbientes = calculo.descricaoAmbientes;
    dto.orientacaoGerarOrcamento =
      'Use POST /orcamentos com calculoMateriaisId igual a este id (CU06 – Emitir Orçamento). Sugestão de mão de obra: valorInstalacaoEstimada.';
    dto.dataCalculo = calculo.dataCalculo;
    return dto;
  }
}

export class OpcoesCalculadoraDto {
  @ApiProperty({
    example: ['PVC Branco', 'PVC Amadeirado'],
    description: 'Tipos de acabamento disponíveis no catálogo (réguas ativas)',
  })
  tiposAcabamento!: string[];

  @ApiProperty({
    example: [5, 10, 15, 20],
    description: 'Margens de perda sugeridas (%)',
  })
  margensPerdaPercentual!: number[];

  @ApiProperty({
    example: 28,
    description: 'Tarifa de instalação usada no valor estimado (R$/m²)',
  })
  valorInstalacaoPorM2!: number;
}
