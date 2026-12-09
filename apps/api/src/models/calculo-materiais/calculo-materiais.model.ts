import { PapelCalculoMaterial } from '../produto/produto.model';

/**
 * Origem do cálculo (aba da Calculadora – CU05).
 */
export enum OrigemCalculoMateriais {
  MANUAL = 'MANUAL',
  IA = 'IA',
}

/**
 * Cômodo identificado (manual: 1 ambiente; IA: N ambientes).
 */
export class ComodoIdentificado {
  nome!: string;
  larguraM!: number;
  comprimentoM!: number;
  areaM2!: number;
  /**
   * True quando laterais foram aproximadas a partir de área (ex.: só "35m²").
   * O perímetro passa a ser estimativa (sala quadrada equivalente).
   */
  dimensoesInferidas!: boolean;

  constructor(data: {
    nome: string;
    larguraM: number;
    comprimentoM: number;
    areaM2?: number;
    dimensoesInferidas?: boolean;
  }) {
    this.nome = data.nome;
    this.larguraM = data.larguraM;
    this.comprimentoM = data.comprimentoM;
    this.areaM2 =
      data.areaM2 !== undefined
        ? Number(data.areaM2.toFixed(4))
        : Number((data.larguraM * data.comprimentoM).toFixed(4));
    this.dimensoesInferidas = data.dimensoesInferidas ?? false;
  }
}

/**
 * Item de material estimado pela calculadora.
 */
export class ItemMaterialCalculado {
  produtoId!: string;
  produtoCodigo!: string;
  descricao!: string;
  papelCalculo!: PapelCalculoMaterial;
  quantidade!: number;
  unidade!: string;
  valorUnitarioEstimado!: number;
  valorTotal!: number;

  constructor(data: {
    produtoId: string;
    produtoCodigo: string;
    descricao: string;
    papelCalculo: PapelCalculoMaterial;
    quantidade: number;
    unidade: string;
    valorUnitarioEstimado: number;
  }) {
    this.produtoId = data.produtoId;
    this.produtoCodigo = data.produtoCodigo;
    this.descricao = data.descricao;
    this.papelCalculo = data.papelCalculo;
    this.quantidade = data.quantidade;
    this.unidade = data.unidade;
    this.valorUnitarioEstimado = data.valorUnitarioEstimado;
    this.valorTotal = Number(
      (data.quantidade * data.valorUnitarioEstimado).toFixed(2),
    );
  }
}

/**
 * Entidade de domínio do Cálculo de Materiais (CU05).
 * Serve de base técnica obrigatória para a emissão do orçamento (CU06).
 */
export class CalculoMateriais {
  id!: string;
  nome!: string | null;
  origem!: OrigemCalculoMateriais;
  tipoAcabamento!: string;
  margemPerdaPercentual!: number;
  comodos!: ComodoIdentificado[];
  areaTotalM2!: number;
  perimetroTotalM!: number;
  textoLivreOriginal!: string | null;
  itens!: ItemMaterialCalculado[];
  valorMateriais!: number;
  /** Sugestão de instalação (R$ / m² × área) — R4. */
  valorInstalacaoEstimada!: number;
  valorEstimadoTotal!: number;
  tipoServico!: string;
  descricaoAmbientes!: string;
  criadoPorId!: string;
  criadoPorNome!: string;
  dataCalculo!: Date;
  /**
   * Aviso só da resposta da interpretação. Não é persistido.
   * Preenchido quando o texto cita um acabamento fora do catálogo.
   */
  avisoAcabamento: string | null = null;

  constructor(data: {
    id: string;
    nome?: string | null;
    origem: OrigemCalculoMateriais;
    tipoAcabamento: string;
    margemPerdaPercentual: number;
    comodos: ComodoIdentificado[];
    areaTotalM2: number;
    perimetroTotalM: number;
    textoLivreOriginal?: string | null;
    itens: ItemMaterialCalculado[];
    valorMateriais: number;
    valorInstalacaoEstimada: number;
    valorEstimadoTotal: number;
    tipoServico: string;
    descricaoAmbientes: string;
    criadoPorId: string;
    criadoPorNome: string;
    dataCalculo: Date;
  }) {
    this.id = data.id;
    this.nome = data.nome ?? null;
    this.origem = data.origem;
    this.tipoAcabamento = data.tipoAcabamento;
    this.margemPerdaPercentual = data.margemPerdaPercentual;
    this.comodos = data.comodos;
    this.areaTotalM2 = data.areaTotalM2;
    this.perimetroTotalM = data.perimetroTotalM;
    this.textoLivreOriginal = data.textoLivreOriginal ?? null;
    this.itens = data.itens;
    this.valorMateriais = data.valorMateriais;
    this.valorInstalacaoEstimada = data.valorInstalacaoEstimada;
    this.valorEstimadoTotal = data.valorEstimadoTotal;
    this.tipoServico = data.tipoServico;
    this.descricaoAmbientes = data.descricaoAmbientes;
    this.criadoPorId = data.criadoPorId;
    this.criadoPorNome = data.criadoPorNome;
    this.dataCalculo = data.dataCalculo;
  }
}
