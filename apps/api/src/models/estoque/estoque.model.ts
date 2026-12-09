/**
 * Tipos de movimentação de estoque suportados (CU04).
 */
export enum TipoMovimentacaoEstoque {
  ENTRADA = 'Entrada',
  SAIDA = 'Saida',
  AJUSTE = 'Ajuste',
}

/**
 * Motivos válidos para movimentação de entrada no estoque (CU04 – UC02).
 */
export enum MotivoEntradaEstoque {
  REPOSICAO = 'Reposicao',
  COMPRA = 'Compra',
}

/**
 * Motivos válidos para movimentação de saída do estoque (CU04 – UC03).
 */
export enum MotivoSaidaEstoque {
  USO = 'Uso',
  CONSUMO = 'Consumo',
}

/**
 * Direção do ajuste de estoque (CU04 – UC04).
 */
export enum TipoAjusteEstoque {
  ACRESCENTAR = 'Acrescentar',
  REDUZIR = 'Reduzir',
}

/**
 * Status visual do nível de estoque exibido na listagem de Estoque do Figma (CU04 – UC01).
 */
export enum StatusNivelEstoque {
  EM_ESTOQUE = 'Em estoque',
  ESTOQUE_BAIXO = 'Estoque baixo',
  SEM_ESTOQUE = 'Sem estoque',
}

/**
 * Nível mínimo recomendado padrão para alerta de "Estoque baixo" na tela de Estoque.
 */
export const ESTOQUE_NIVEL_RECOMENDADO_PADRAO = 30;

export function normalizarChaveLote(lote?: string | null): string {
  return lote?.trim() ?? '';
}

export function arredondarQuantidade(valor: number): number {
  return Math.round(valor * 1000) / 1000;
}

export function ordenarLotesEstoque<T extends { lote: string | null }>(
  a: T,
  b: T,
): number {
  if (a.lote === null && b.lote === null) return 0;
  if (a.lote === null) return 1;
  if (b.lote === null) return -1;
  return a.lote.localeCompare(b.lote, 'pt-BR');
}

export function criarErroSaldoInsuficienteLote(params: {
  tipo: TipoMovimentacaoEstoque;
  quantidade: number;
  saldoDisponivel: number;
  unidadeMedida: string;
  lote: string | null;
}): { campo: string; motivo: string; saldoDisponivel: number } {
  const descricaoLote = params.lote ? ` no lote '${params.lote}'` : '';
  const prefixo =
    params.tipo === TipoMovimentacaoEstoque.AJUSTE
      ? 'Ajuste não permitido: a redução informada'
      : 'Saída não permitida: a quantidade informada';
  return {
    campo: 'quantidade',
    motivo: `${prefixo} (${params.quantidade}) é superior ao saldo disponível${descricaoLote} (${params.saldoDisponivel} ${params.unidadeMedida})`,
    saldoDisponivel: params.saldoDisponivel,
  };
}

/**
 * Registro de saldo atual de um produto no estoque (CU04 – UC01).
 * Todo produto cadastrado no CU03 inicia com saldo zero.
 */
export class ItemEstoque {
  produtoId!: string;
  quantidadeAtual!: number;
  atualizadoEm!: Date;

  constructor(data: {
    produtoId: string;
    quantidadeAtual: number;
    atualizadoEm: Date;
  }) {
    this.produtoId = data.produtoId;
    this.quantidadeAtual = data.quantidadeAtual;
    this.atualizadoEm = data.atualizadoEm;
  }
}

/**
 * Saldo disponível de um produto em um lote específico (`lote === null` representa saldo sem lote).
 */
export class ItemEstoqueLote {
  produtoId!: string;
  lote!: string | null;
  quantidadeAtual!: number;
  atualizadoEm!: Date;

  constructor(data: {
    produtoId: string;
    lote: string | null;
    quantidadeAtual: number;
    atualizadoEm: Date;
  }) {
    this.produtoId = data.produtoId;
    this.lote = data.lote;
    this.quantidadeAtual = data.quantidadeAtual;
    this.atualizadoEm = data.atualizadoEm;
  }
}

/**
 * Registro imutável de movimentação de estoque (CU04 – UC02, UC03, UC04, UC05).
 * Para preservar a rastreabilidade, movimentações nunca são editadas ou excluídas.
 */
export class MovimentacaoEstoque {
  id!: string;
  codigo!: string;
  produtoId!: string;
  produtoCodigo!: string;
  produtoNome!: string;
  unidadeMedida!: string;
  tipo!: TipoMovimentacaoEstoque;
  motivo!: string;
  tipoAjuste!: TipoAjusteEstoque | null;
  quantidade!: number;
  saldoAnterior!: number;
  saldoPosterior!: number;
  lote!: string | null;
  saldoLoteAnterior!: number | null;
  saldoLotePosterior!: number | null;
  data!: Date;
  usuarioResponsavelId!: string;
  usuarioResponsavelNome!: string;
  observacao!: string | null;
  justificativa!: string | null;
  movimentacaoOrigemId!: string | null;
  criadoEm!: Date;

  constructor(data: {
    id: string;
    codigo: string;
    produtoId: string;
    produtoCodigo: string;
    produtoNome: string;
    unidadeMedida: string;
    tipo: TipoMovimentacaoEstoque;
    motivo: string;
    tipoAjuste?: TipoAjusteEstoque | null;
    quantidade: number;
    saldoAnterior: number;
    saldoPosterior: number;
    lote?: string | null;
    saldoLoteAnterior?: number | null;
    saldoLotePosterior?: number | null;
    data: Date;
    usuarioResponsavelId: string;
    usuarioResponsavelNome: string;
    observacao?: string | null;
    justificativa?: string | null;
    movimentacaoOrigemId?: string | null;
    criadoEm: Date;
  }) {
    this.id = data.id;
    this.codigo = data.codigo;
    this.produtoId = data.produtoId;
    this.produtoCodigo = data.produtoCodigo;
    this.produtoNome = data.produtoNome;
    this.unidadeMedida = data.unidadeMedida;
    this.tipo = data.tipo;
    this.motivo = data.motivo;
    this.tipoAjuste = data.tipoAjuste ?? null;
    this.quantidade = data.quantidade;
    this.saldoAnterior = data.saldoAnterior;
    this.saldoPosterior = data.saldoPosterior;
    this.lote = data.lote ?? null;
    this.saldoLoteAnterior = data.saldoLoteAnterior ?? null;
    this.saldoLotePosterior = data.saldoLotePosterior ?? null;
    this.data = data.data;
    this.usuarioResponsavelId = data.usuarioResponsavelId;
    this.usuarioResponsavelNome = data.usuarioResponsavelNome;
    this.observacao = data.observacao ?? null;
    this.justificativa = data.justificativa ?? null;
    this.movimentacaoOrigemId = data.movimentacaoOrigemId ?? null;
    this.criadoEm = data.criadoEm;
  }
}
