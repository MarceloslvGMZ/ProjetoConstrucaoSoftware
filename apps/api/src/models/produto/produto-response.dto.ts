import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PapelCalculoMaterial,
  Produto,
  ProdutoAuditLog,
  SituacaoProduto,
} from './produto.model';

export class ProdutoAuditLogResponseDto {
  @ApiProperty()
  dataHora!: Date;

  @ApiProperty({ example: 'user-admin-1' })
  usuarioId!: string;

  @ApiProperty({ example: 'admin' })
  usuarioNome!: string;

  @ApiProperty({ example: 'INCLUSAO' })
  acao!: string;

  @ApiProperty({ example: 'PVC-200-6M' })
  produtoCodigo!: string;

  @ApiPropertyOptional()
  detalhes?: string;

  static fromModel(log: ProdutoAuditLog): ProdutoAuditLogResponseDto {
    const dto = new ProdutoAuditLogResponseDto();
    dto.dataHora = log.dataHora;
    dto.usuarioId = log.usuarioId;
    dto.usuarioNome = log.usuarioNome;
    dto.acao = log.acao;
    dto.produtoCodigo = log.produtoCodigo;
    dto.detalhes = log.detalhes;
    return dto;
  }
}

/**
 * Representação de resposta HTTP do Produto (CU03).
 */
export class ProdutoResponseDto {
  @ApiProperty({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  id!: string;

  @ApiProperty({ example: 'PVC-200-6M' })
  codigo!: string;

  @ApiProperty({ example: 'Régua de PVC Branco 20cm x 6m' })
  nome!: string;

  @ApiProperty({ example: 'Forro de PVC' })
  categoria!: string;

  @ApiProperty({ example: 'barra' })
  unidadeMedida!: string;

  @ApiProperty({ example: 35.0 })
  valorUnitario!: number;

  @ApiProperty({
    example: 30,
    description:
      'Limite mínimo recomendado de estoque configurado para o produto',
  })
  limiteMinimoEstoque!: number;

  @ApiPropertyOptional({ example: 0.85, nullable: true })
  coeficienteConsumo!: number | null;

  @ApiPropertyOptional({
    enum: PapelCalculoMaterial,
    example: PapelCalculoMaterial.REGUA,
    nullable: true,
  })
  papelCalculo!: PapelCalculoMaterial | null;

  @ApiPropertyOptional({ example: 'PVC Branco', nullable: true })
  tipoAcabamento!: string | null;

  @ApiProperty({
    example: 'Régua de PVC branco liso 200mm x 6000mm',
  })
  descricao!: string;

  @ApiProperty({ enum: SituacaoProduto, example: SituacaoProduto.ATIVO })
  situacao!: SituacaoProduto;

  @ApiProperty({
    example: 0,
    description: 'Saldo atual disponível no estoque (CU04)',
  })
  saldoEstoque!: number;

  @ApiProperty({ type: [ProdutoAuditLogResponseDto] })
  historico!: ProdutoAuditLogResponseDto[];

  @ApiProperty()
  criadoEm!: Date;

  @ApiProperty()
  atualizadoEm!: Date;

  static fromModel(produto: Produto, saldoEstoque = 0): ProdutoResponseDto {
    const dto = new ProdutoResponseDto();
    dto.id = produto.id;
    dto.codigo = produto.codigo;
    dto.nome = produto.nome;
    dto.categoria = produto.categoria;
    dto.unidadeMedida = produto.unidadeMedida;
    dto.valorUnitario = produto.valorUnitario;
    dto.limiteMinimoEstoque = produto.limiteMinimoEstoque;
    dto.coeficienteConsumo = produto.coeficienteConsumo;
    dto.papelCalculo = produto.papelCalculo;
    dto.tipoAcabamento = produto.tipoAcabamento;
    dto.descricao = produto.descricao;
    dto.situacao = produto.situacao;
    dto.saldoEstoque = saldoEstoque;
    dto.historico = produto.historico.map((h) =>
      ProdutoAuditLogResponseDto.fromModel(h),
    );
    dto.criadoEm = produto.criadoEm;
    dto.atualizadoEm = produto.atualizadoEm;
    return dto;
  }
}
