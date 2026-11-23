/**
 * Situação cadastral do produto no catálogo (CU03 – RN04).
 */
export enum SituacaoProduto {
  ATIVO = 'Ativo',
  INATIVO = 'Inativo',
}

/**
 * Registro de auditoria das ações realizadas sobre o produto (CU03 – RN06).
 */
export class ProdutoAuditLog {
  dataHora!: Date;
  usuarioId!: string;
  usuarioNome!: string;
  acao!: 'INCLUSAO' | 'ALTERACAO' | 'INATIVACAO' | 'REATIVACAO' | 'EXCLUSAO';
  produtoId!: string;
  produtoCodigo!: string;
  detalhes?: string;

  constructor(data: {
    dataHora: Date;
    usuarioId: string;
    usuarioNome: string;
    acao: 'INCLUSAO' | 'ALTERACAO' | 'INATIVACAO' | 'REATIVACAO' | 'EXCLUSAO';
    produtoId: string;
    produtoCodigo: string;
    detalhes?: string;
  }) {
    this.dataHora = data.dataHora;
    this.usuarioId = data.usuarioId;
    this.usuarioNome = data.usuarioNome;
    this.acao = data.acao;
    this.produtoId = data.produtoId;
    this.produtoCodigo = data.produtoCodigo;
    this.detalhes = data.detalhes;
  }
}

/**
 * Entidade de domínio do Produto (CU03 – Manter Produto).
 * Forma o catálogo único que serve de base para Estoque (CU04), Cálculo de Materiais (CU05) e Orçamentos (CU06).
 */
export class Produto {
  id!: string;
  codigo!: string;
  nome!: string;
  categoria!: string;
  unidadeMedida!: string;
  valorUnitario!: number;
  coeficienteConsumo!: number | null;
  descricao!: string;
  situacao!: SituacaoProduto;
  historico!: ProdutoAuditLog[];
  criadoEm!: Date;
  atualizadoEm!: Date;

  constructor(data: {
    id: string;
    codigo: string;
    nome: string;
    categoria: string;
    unidadeMedida: string;
    valorUnitario: number;
    coeficienteConsumo?: number | null;
    descricao?: string;
    situacao?: SituacaoProduto;
    historico?: ProdutoAuditLog[];
    criadoEm: Date;
    atualizadoEm: Date;
  }) {
    this.id = data.id;
    this.codigo = data.codigo;
    this.nome = data.nome;
    this.categoria = data.categoria;
    this.unidadeMedida = data.unidadeMedida;
    this.valorUnitario = data.valorUnitario;
    this.coeficienteConsumo =
      data.coeficienteConsumo !== undefined ? data.coeficienteConsumo : null;
    this.descricao = data.descricao ?? '';
    this.situacao = data.situacao ?? SituacaoProduto.ATIVO;
    this.historico = data.historico ?? [];
    this.criadoEm = data.criadoEm;
    this.atualizadoEm = data.atualizadoEm;
  }
}
