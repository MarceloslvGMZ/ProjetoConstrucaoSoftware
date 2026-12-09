import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Produto, SituacaoProduto } from '../produto/produto.model';
import {
  ESTOQUE_NIVEL_RECOMENDADO_PADRAO,
  ItemEstoque,
  ItemEstoqueLote,
  MovimentacaoEstoque,
  StatusNivelEstoque,
  TipoAjusteEstoque,
  TipoMovimentacaoEstoque,
  ordenarLotesEstoque,
} from './estoque.model';

export class LoteEstoqueResponseDto {
  @ApiPropertyOptional({ example: 'LOTE-2026-01', nullable: true })
  lote!: string | null;

  @ApiProperty({ example: 25 })
  quantidadeAtual!: number;

  @ApiProperty()
  atualizadoEm!: Date;
}

export class OpcaoProdutoEstoqueDto {
  @ApiProperty({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  produtoId!: string;

  @ApiProperty({ example: 'PVC-200-6M' })
  codigo!: string;

  @ApiProperty({ example: 'Régua de PVC Branco 20cm x 6m' })
  nome!: string;

  @ApiProperty({ example: 'barra' })
  unidadeMedida!: string;

  @ApiProperty({ enum: SituacaoProduto, example: SituacaoProduto.ATIVO })
  situacao!: SituacaoProduto;

  @ApiProperty({ example: 40 })
  quantidadeAtual!: number;
}

/**
 * Representação do saldo atual de um produto na consulta de estoque (CU04 – UC01).
 */
export class SaldoEstoqueResponseDto {
  @ApiProperty({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  produtoId!: string;

  @ApiProperty({ example: 'PVC-200-6M' })
  codigo!: string;

  @ApiProperty({ example: 'Régua de PVC Branco 20cm x 6m' })
  nome!: string;

  @ApiProperty({ example: 'Forro de PVC' })
  categoria!: string;

  @ApiProperty({ example: 'barra' })
  unidadeMedida!: string;

  @ApiProperty({ enum: SituacaoProduto, example: SituacaoProduto.ATIVO })
  situacao!: SituacaoProduto;

  @ApiProperty({ example: 40 })
  quantidadeAtual!: number;

  @ApiProperty({ example: 30 })
  limiteMinimoEstoque!: number;

  @ApiProperty({ type: [LoteEstoqueResponseDto] })
  lotes!: LoteEstoqueResponseDto[];

  @ApiProperty({
    enum: StatusNivelEstoque,
    example: StatusNivelEstoque.EM_ESTOQUE,
    description:
      'Status visual de nível de estoque exibido na coluna STATUS do protótipo (Em estoque, Estoque baixo ou Sem estoque)',
  })
  statusEstoque!: StatusNivelEstoque;

  @ApiProperty({
    example: false,
    description:
      'Indica se o produto está abaixo do nível recomendado de estoque (aciona o alerta na tela de Estoque)',
  })
  abaixoNivelRecomendado!: boolean;

  @ApiProperty()
  atualizadoEm!: Date;

  static calcularStatusEstoque(
    quantidadeAtual: number,
    limiteMinimoEstoque = ESTOQUE_NIVEL_RECOMENDADO_PADRAO,
  ): StatusNivelEstoque {
    if (quantidadeAtual <= 0) {
      return StatusNivelEstoque.SEM_ESTOQUE;
    }
    if (limiteMinimoEstoque > 0 && quantidadeAtual <= limiteMinimoEstoque) {
      return StatusNivelEstoque.ESTOQUE_BAIXO;
    }
    return StatusNivelEstoque.EM_ESTOQUE;
  }

  static fromModel(
    produto: Produto,
    estoque?: ItemEstoque,
    lotes: ItemEstoqueLote[] = [],
  ): SaldoEstoqueResponseDto {
    const dto = new SaldoEstoqueResponseDto();
    const quantidadeAtual = estoque?.quantidadeAtual ?? 0;
    const limiteMinimoEstoque =
      produto.limiteMinimoEstoque !== undefined &&
      produto.limiteMinimoEstoque !== null
        ? produto.limiteMinimoEstoque
        : ESTOQUE_NIVEL_RECOMENDADO_PADRAO;
    const statusEstoque = SaldoEstoqueResponseDto.calcularStatusEstoque(
      quantidadeAtual,
      limiteMinimoEstoque,
    );

    dto.produtoId = produto.id;
    dto.codigo = produto.codigo;
    dto.nome = produto.nome;
    dto.categoria = produto.categoria;
    dto.unidadeMedida = produto.unidadeMedida;
    dto.situacao = produto.situacao;
    dto.quantidadeAtual = quantidadeAtual;
    dto.limiteMinimoEstoque = limiteMinimoEstoque;
    dto.statusEstoque = statusEstoque;
    dto.abaixoNivelRecomendado =
      statusEstoque !== StatusNivelEstoque.EM_ESTOQUE;
    dto.atualizadoEm = estoque?.atualizadoEm ?? produto.atualizadoEm;

    const lotesPositivos = [...lotes]
      .filter((l) => l.quantidadeAtual > 0)
      .sort(ordenarLotesEstoque)
      .map((l) => {
        const loteDto = new LoteEstoqueResponseDto();
        loteDto.lote = l.lote;
        loteDto.quantidadeAtual = l.quantidadeAtual;
        loteDto.atualizadoEm = l.atualizadoEm;
        return loteDto;
      });

    if (lotesPositivos.length > 0) {
      dto.lotes = lotesPositivos;
    } else if (quantidadeAtual > 0) {
      const loteLegado = new LoteEstoqueResponseDto();
      loteLegado.lote = null;
      loteLegado.quantidadeAtual = quantidadeAtual;
      loteLegado.atualizadoEm = dto.atualizadoEm;
      dto.lotes = [loteLegado];
    } else {
      dto.lotes = [];
    }

    return dto;
  }
}

/**
 * Representação de uma movimentação de estoque para o histórico (CU04 – UC05).
 */
export class MovimentacaoEstoqueResponseDto {
  @ApiProperty({ example: '7c9e6679-7425-40de-944b-e07fc1f90ae7' })
  id!: string;

  @ApiProperty({
    example: 'MOV-001',
    description:
      'Código sequencial legível exibido abaixo da data na tabela de histórico do Figma',
  })
  codigo!: string;

  @ApiProperty({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  produtoId!: string;

  @ApiProperty({ example: 'PVC-200-6M' })
  produtoCodigo!: string;

  @ApiProperty({ example: 'Régua de PVC Branco 20cm x 6m' })
  produtoNome!: string;

  @ApiProperty({ example: 'barra' })
  unidadeMedida!: string;

  @ApiProperty({
    enum: TipoMovimentacaoEstoque,
    example: TipoMovimentacaoEstoque.ENTRADA,
  })
  tipo!: TipoMovimentacaoEstoque;

  @ApiProperty({ example: 'Compra' })
  motivo!: string;

  @ApiPropertyOptional({ enum: TipoAjusteEstoque, nullable: true })
  tipoAjuste!: TipoAjusteEstoque | null;

  @ApiProperty({ example: 50 })
  quantidade!: number;

  @ApiProperty({ example: 0 })
  saldoAnterior!: number;

  @ApiProperty({ example: 50 })
  saldoPosterior!: number;

  @ApiPropertyOptional({ example: 'LOTE-2026-01', nullable: true })
  lote!: string | null;

  @ApiPropertyOptional({ example: 0, nullable: true })
  saldoLoteAnterior!: number | null;

  @ApiPropertyOptional({ example: 50, nullable: true })
  saldoLotePosterior!: number | null;

  @ApiProperty()
  data!: Date;

  @ApiProperty({ example: 'user-admin-1' })
  usuarioResponsavelId!: string;

  @ApiProperty({ example: 'admin' })
  usuarioResponsavelNome!: string;

  @ApiPropertyOptional({ nullable: true })
  observacao!: string | null;

  @ApiPropertyOptional({ nullable: true })
  justificativa!: string | null;

  @ApiPropertyOptional({ nullable: true })
  movimentacaoOrigemId!: string | null;

  @ApiProperty()
  criadoEm!: Date;

  static fromModel(
    movimentacao: MovimentacaoEstoque,
  ): MovimentacaoEstoqueResponseDto {
    const dto = new MovimentacaoEstoqueResponseDto();
    dto.id = movimentacao.id;
    dto.codigo = movimentacao.codigo;
    dto.produtoId = movimentacao.produtoId;
    dto.produtoCodigo = movimentacao.produtoCodigo;
    dto.produtoNome = movimentacao.produtoNome;
    dto.unidadeMedida = movimentacao.unidadeMedida;
    dto.tipo = movimentacao.tipo;
    dto.motivo = movimentacao.motivo;
    dto.tipoAjuste = movimentacao.tipoAjuste;
    dto.quantidade = movimentacao.quantidade;
    dto.saldoAnterior = movimentacao.saldoAnterior;
    dto.saldoPosterior = movimentacao.saldoPosterior;
    dto.lote = movimentacao.lote;
    dto.saldoLoteAnterior = movimentacao.saldoLoteAnterior;
    dto.saldoLotePosterior = movimentacao.saldoLotePosterior;
    dto.data = movimentacao.data;
    dto.usuarioResponsavelId = movimentacao.usuarioResponsavelId;
    dto.usuarioResponsavelNome = movimentacao.usuarioResponsavelNome;
    dto.observacao = movimentacao.observacao;
    dto.justificativa = movimentacao.justificativa;
    dto.movimentacaoOrigemId = movimentacao.movimentacaoOrigemId;
    dto.criadoEm = movimentacao.criadoEm;
    return dto;
  }
}
