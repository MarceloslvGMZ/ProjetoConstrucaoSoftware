import { ESTOQUE_NIVEL_RECOMENDADO_PADRAO } from '../estoque/estoque.model';

/**
 * Situação cadastral do produto no catálogo (CU03 – RN04).
 */
export enum SituacaoProduto {
  ATIVO = 'Ativo',
  INATIVO = 'Inativo',
}

/**
 * Papel do produto nas fórmulas estáticas do CU05 – Cálculo de Materiais.
 * Define qual base dimensional (área ou perímetro) o coeficiente de consumo utiliza.
 */
export enum PapelCalculoMaterial {
  /** Régua/placa principal do acabamento — base: área (m²). */
  REGUA = 'REGUA',
  /** Perfil cantoneira — base: perímetro (m). */
  CANTONEIRA = 'CANTONEIRA',
  /** Emenda H / junção — base: área (m²). */
  EMENDA = 'EMENDA',
  /** Kit de fixação — base: área (m²). */
  KIT_FIXACAO = 'KIT_FIXACAO',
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
  limiteMinimoEstoque!: number;
  coeficienteConsumo!: number | null;
  /**
   * Papel nas fórmulas do CU05. Null = produto não participa do cálculo automático.
   */
  papelCalculo!: PapelCalculoMaterial | null;
  /**
   * Tipo de acabamento associado (ex.: "PVC Branco"). Obrigatório para REGUA;
   * acessórios compartilhados podem omitir (aplicam-se a qualquer acabamento).
   */
  tipoAcabamento!: string | null;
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
    limiteMinimoEstoque?: number;
    coeficienteConsumo?: number | null;
    papelCalculo?: PapelCalculoMaterial | null;
    tipoAcabamento?: string | null;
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
    this.limiteMinimoEstoque =
      data.limiteMinimoEstoque !== undefined &&
      data.limiteMinimoEstoque !== null
        ? data.limiteMinimoEstoque
        : ESTOQUE_NIVEL_RECOMENDADO_PADRAO;
    this.coeficienteConsumo =
      data.coeficienteConsumo !== undefined ? data.coeficienteConsumo : null;
    this.papelCalculo =
      data.papelCalculo !== undefined ? data.papelCalculo : null;
    this.tipoAcabamento =
      data.tipoAcabamento !== undefined ? data.tipoAcabamento : null;
    this.descricao = data.descricao ?? '';
    this.situacao = data.situacao ?? SituacaoProduto.ATIVO;
    this.historico = data.historico ?? [];
    this.criadoEm = data.criadoEm;
    this.atualizadoEm = data.atualizadoEm;
  }
}
