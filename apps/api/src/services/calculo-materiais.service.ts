import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { UsuarioAutenticado } from '../auth/usuario-autenticado';
import { CalcularManualDto } from '../models/calculo-materiais/calcular-manual.dto';
import {
  CalculoMateriaisResponseDto,
  OpcoesCalculadoraDto,
} from '../models/calculo-materiais/calculo-materiais-response.dto';
import {
  CalculoMateriais,
  ComodoIdentificado,
  ItemMaterialCalculado,
  OrigemCalculoMateriais,
} from '../models/calculo-materiais/calculo-materiais.model';
import { InterpretarIaDto } from '../models/calculo-materiais/interpretar-ia.dto';
import { RecalcularDto } from '../models/calculo-materiais/recalcular.dto';
import {
  BuscaSeletorQueryDto,
  SeletorResultado,
  normalizarBuscaSeletor,
} from '../models/common/busca-seletor-query.dto';
import {
  PapelCalculoMaterial,
  Produto,
  SituacaoProduto,
} from '../models/produto/produto.model';
import { CalculoMateriaisRepository } from '../repositories/calculo-materiais.repository';
import { EstoqueRepository } from '../repositories/estoque.repository';
import { ProdutoRepository } from '../repositories/produto.repository';
import {
  CalculoMateriaisAprovadoDto,
  CalculoMateriaisContract,
  ItemCalculadoDto,
} from './contracts/calculo-materiais.contract';
import { IaMedidasService } from './ia-medidas.service';

/** Tarifa de instalação estimada (R$/m²) — R4 definida pela equipe. */
export const VALOR_INSTALACAO_POR_M2 = 28;

/** Margens de perda sugeridas na UI (%). */
export const MARGENS_PERDA_SUGERIDAS = [5, 10, 15, 20];

const PALAVRAS_IGNORADAS_ACABAMENTO = new Set([
  'pvc',
  'forro',
  'de',
  'do',
  'da',
  'dos',
  'das',
  'para',
  'com',
  'em',
  'no',
  'na',
  'um',
  'uma',
]);

export function normalizarAcabamento(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Casa o texto informado com um tipo do catálogo (ex.: "cinza" → "PVC Cinza"). */
export function corresponderTipoAcabamento(
  informado: string,
  opcoes: string[],
): string | null {
  const alvo = normalizarAcabamento(informado);
  if (!alvo) return null;

  const exato = opcoes.find((opcao) => normalizarAcabamento(opcao) === alvo);
  if (exato) return exato;

  const porInclusao = opcoes.filter((opcao) =>
    normalizarAcabamento(opcao).includes(alvo),
  );
  if (porInclusao.length === 1) return porInclusao[0];

  const palavras = alvo
    .split(' ')
    .filter(
      (parte) => parte.length > 2 && !PALAVRAS_IGNORADAS_ACABAMENTO.has(parte),
    );
  if (palavras.length === 0) return null;

  const porPalavra = opcoes.filter((opcao) => {
    const nome = normalizarAcabamento(opcao);
    return palavras.every((parte) => nome.includes(parte));
  });
  return porPalavra.length === 1 ? porPalavra[0] : null;
}

export function acabamentoBrancoPadrao(opcoes: string[]): string | null {
  return (
    corresponderTipoAcabamento('PVC Branco', opcoes) ??
    corresponderTipoAcabamento('branco', opcoes) ??
    opcoes[0] ??
    null
  );
}

export function resolverAcabamentoDaInterpretacao(params: {
  texto: string;
  inferido: string | null | undefined;
  escolhidoNoFormulario: string | null | undefined;
  opcoes: string[];
}): { tipoAcabamento: string | null; avisoAcabamento: string | null } {
  const opcoes = params.opcoes;
  const branco = acabamentoBrancoPadrao(opcoes);
  const inferido = params.inferido?.trim() || null;
  const escolhido = params.escolhidoNoFormulario?.trim() || null;

  const informado = inferido ?? acabamentoCitadoNoTexto(params.texto, opcoes);
  if (informado) {
    const encontrado = corresponderTipoAcabamento(informado, opcoes);
    if (encontrado) {
      return { tipoAcabamento: encontrado, avisoAcabamento: null };
    }
    return {
      tipoAcabamento: branco,
      avisoAcabamento: `O tipo de acabamento informado na descrição (${informado}) não está disponível.`,
    };
  }

  if (escolhido) {
    return {
      tipoAcabamento:
        corresponderTipoAcabamento(escolhido, opcoes) ?? escolhido,
      avisoAcabamento: null,
    };
  }

  return { tipoAcabamento: branco, avisoAcabamento: null };
}

function acabamentoCitadoNoTexto(
  texto: string,
  opcoes: string[],
): string | null {
  const normalizado = normalizarAcabamento(texto);
  const encontrados = opcoes.filter((opcao) => {
    const nome = normalizarAcabamento(opcao);
    if (normalizado.includes(nome)) return true;
    const palavras = nome
      .split(' ')
      .filter(
        (parte) =>
          parte.length > 3 && !PALAVRAS_IGNORADAS_ACABAMENTO.has(parte),
      );
    return palavras.some((parte) => normalizado.includes(parte));
  });
  if (encontrados.length > 0) {
    return encontrados.sort(
      (a, b) => normalizarAcabamento(b).length - normalizarAcabamento(a).length,
    )[0];
  }

  const mencao = normalizado.match(
    /\b(?:acabamento|forro|pvc)\s+([a-z]{3,})\b/,
  );
  const palavra = mencao?.[1];
  if (!palavra || PALAVRAS_IGNORADAS_ACABAMENTO.has(palavra)) return null;
  return palavra;
}

const PAPEIS_OBRIGATORIOS: PapelCalculoMaterial[] = [
  PapelCalculoMaterial.REGUA,
  PapelCalculoMaterial.CANTONEIRA,
  PapelCalculoMaterial.EMENDA,
  PapelCalculoMaterial.KIT_FIXACAO,
];

/**
 * Caso de Uso 05 – Cálculo de Materiais.
 * Substitui o stub do contrato usado pelo CU06.
 */
@Injectable()
export class CalculoMateriaisService
  extends CalculoMateriaisContract
  implements OnModuleInit
{
  private readonly logger = new Logger(CalculoMateriaisService.name);

  constructor(
    private readonly calculoRepository: CalculoMateriaisRepository,
    private readonly produtoRepository: ProdutoRepository,
    private readonly estoqueRepository: EstoqueRepository,
    private readonly iaMedidasService: IaMedidasService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.garantirCatalogoBaseParaCalculo();
  }

  async obterOpcoes(): Promise<OpcoesCalculadoraDto> {
    const ativos = await this.listarProdutosAtivosParaCalculo();
    const tipos = [
      ...new Set(
        ativos
          .filter((p) => p.papelCalculo === PapelCalculoMaterial.REGUA)
          .map((p) => p.tipoAcabamento)
          .filter((t): t is string => !!t && t.trim().length > 0),
      ),
    ].sort((a, b) => a.localeCompare(b, 'pt-BR'));

    return {
      tiposAcabamento: tipos,
      margensPerdaPercentual: MARGENS_PERDA_SUGERIDAS,
      valorInstalacaoPorM2: VALOR_INSTALACAO_POR_M2,
    };
  }

  async calcularManual(
    dto: CalcularManualDto,
    usuario: UsuarioAutenticado,
  ): Promise<CalculoMateriaisResponseDto> {
    this.validarDimensoes(dto.larguraM, dto.comprimentoM);

    const tipoAcabamento = dto.tipoAcabamento?.trim();
    if (!tipoAcabamento) {
      throw new BadRequestException({
        campo: 'tipoAcabamento',
        motivo: 'Tipo de acabamento é obrigatório',
      });
    }

    const comodo = new ComodoIdentificado({
      nome: dto.nomeAmbiente?.trim() || 'Ambiente',
      larguraM: dto.larguraM,
      comprimentoM: dto.comprimentoM,
    });

    const calculo = await this.montarEPersistirCalculo({
      nome: dto.nome?.trim() || null,
      origem: OrigemCalculoMateriais.MANUAL,
      tipoAcabamento,
      margemPerdaPercentual: dto.margemPerdaPercentual,
      comodos: [comodo],
      textoLivreOriginal: null,
      usuario,
    });

    return CalculoMateriaisResponseDto.fromModel(calculo);
  }

  async interpretarComIa(
    dto: InterpretarIaDto,
    usuario: UsuarioAutenticado,
  ): Promise<CalculoMateriaisResponseDto> {
    const texto = dto.textoLivre?.trim();
    if (!texto) {
      throw new BadRequestException({
        campo: 'textoLivre',
        motivo: 'Informe as medidas em texto livre',
      });
    }

    const interpretacao = await this.iaMedidasService.interpretar(texto);
    const opcoes = await this.obterOpcoes();
    const resolvido = resolverAcabamentoDaInterpretacao({
      texto,
      inferido: interpretacao.tipoAcabamentoInferido,
      escolhidoNoFormulario: dto.tipoAcabamento,
      opcoes: opcoes.tiposAcabamento,
    });

    if (!resolvido.tipoAcabamento) {
      throw new BadRequestException({
        campo: 'tipoAcabamento',
        motivo:
          'Não foi possível determinar o tipo de acabamento. Selecione um na calculadora.',
      });
    }

    const calculo = await this.montarEPersistirCalculo({
      nome: dto.nome?.trim() || null,
      origem: OrigemCalculoMateriais.IA,
      tipoAcabamento: resolvido.tipoAcabamento,
      margemPerdaPercentual: dto.margemPerdaPercentual ?? 10,
      comodos: interpretacao.comodos,
      textoLivreOriginal: texto,
      usuario,
    });
    calculo.avisoAcabamento = resolvido.avisoAcabamento;

    return CalculoMateriaisResponseDto.fromModel(calculo);
  }

  async recalcular(
    id: string,
    dto: RecalcularDto,
    usuario: UsuarioAutenticado,
  ): Promise<CalculoMateriaisResponseDto> {
    const existente = await this.buscarModeloPorId(id);

    const tipoAcabamento =
      dto.tipoAcabamento?.trim() || existente.tipoAcabamento;
    const margem =
      dto.margemPerdaPercentual !== undefined
        ? dto.margemPerdaPercentual
        : existente.margemPerdaPercentual;
    const nome =
      dto.nome !== undefined ? dto.nome?.trim() || null : existente.nome;

    const calculo = await this.montarEPersistirCalculo({
      nome,
      origem: existente.origem,
      tipoAcabamento,
      margemPerdaPercentual: margem,
      comodos: existente.comodos,
      textoLivreOriginal: existente.textoLivreOriginal,
      usuario,
      idExistente: existente.id,
    });

    return CalculoMateriaisResponseDto.fromModel(calculo);
  }

  async listar(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<SeletorResultado<CalculoMateriaisResponseDto>> {
    const { limit } = normalizarBuscaSeletor(filtros);
    const { itens, total } =
      await this.calculoRepository.buscarParaSeletor(filtros);
    return {
      itens: itens.map((c) => CalculoMateriaisResponseDto.fromModel(c)),
      total,
      limit,
    };
  }

  async buscarPorId(id: string): Promise<CalculoMateriaisResponseDto> {
    const calculo = await this.buscarModeloPorId(id);
    return CalculoMateriaisResponseDto.fromModel(calculo);
  }

  /** Contrato CU06. */
  async obterCalculoPorId(
    id: string,
  ): Promise<CalculoMateriaisAprovadoDto | null> {
    const calculo = await this.calculoRepository.findById(id);
    return calculo ? this.paraContrato(calculo) : null;
  }

  /** Contrato CU06. */
  async listarCalculosDisponiveisParaOrcamento(): Promise<
    CalculoMateriaisAprovadoDto[]
  > {
    const lista = await this.calculoRepository.findAll();
    return lista.map((c) => this.paraContrato(c));
  }

  private async montarEPersistirCalculo(params: {
    nome?: string | null;
    origem: OrigemCalculoMateriais;
    tipoAcabamento: string;
    margemPerdaPercentual: number;
    comodos: ComodoIdentificado[];
    textoLivreOriginal: string | null;
    usuario: UsuarioAutenticado;
    idExistente?: string;
  }): Promise<CalculoMateriais> {
    const areaTotalM2 = Number(
      params.comodos.reduce((acc, c) => acc + c.areaM2, 0).toFixed(4),
    );
    const perimetroTotalM = Number(
      params.comodos
        .reduce((acc, c) => acc + 2 * (c.larguraM + c.comprimentoM), 0)
        .toFixed(4),
    );

    const produtos = await this.selecionarProdutosParaCalculo(
      params.tipoAcabamento,
    );
    const fatorPerda = 1 + params.margemPerdaPercentual / 100;

    const itens = produtos.map((produto) => {
      const base =
        produto.papelCalculo === PapelCalculoMaterial.CANTONEIRA
          ? perimetroTotalM
          : areaTotalM2;
      const bruto = base * (produto.coeficienteConsumo as number) * fatorPerda;
      const quantidade = Math.max(1, Math.ceil(bruto));

      return new ItemMaterialCalculado({
        produtoId: produto.id,
        produtoCodigo: produto.codigo,
        descricao: produto.nome,
        papelCalculo: produto.papelCalculo as PapelCalculoMaterial,
        quantidade,
        unidade: produto.unidadeMedida,
        valorUnitarioEstimado: produto.valorUnitario,
      });
    });

    const valorMateriais = Number(
      itens.reduce((acc, i) => acc + i.valorTotal, 0).toFixed(2),
    );
    const valorInstalacaoEstimada = Number(
      (areaTotalM2 * VALOR_INSTALACAO_POR_M2).toFixed(2),
    );
    const valorEstimadoTotal = Number(
      (valorMateriais + valorInstalacaoEstimada).toFixed(2),
    );

    const descricaoAmbientes = params.comodos
      .map((c) => `${c.nome} (${c.larguraM}x${c.comprimentoM}m)`)
      .join(' e ');

    const agora = new Date();
    const calculo = new CalculoMateriais({
      id: params.idExistente ?? randomUUID(),
      nome: params.nome ?? null,
      origem: params.origem,
      tipoAcabamento: params.tipoAcabamento,
      margemPerdaPercentual: params.margemPerdaPercentual,
      comodos: params.comodos,
      areaTotalM2,
      perimetroTotalM,
      textoLivreOriginal: params.textoLivreOriginal,
      itens,
      valorMateriais,
      valorInstalacaoEstimada,
      valorEstimadoTotal,
      tipoServico: `Forro de ${params.tipoAcabamento}`,
      descricaoAmbientes,
      criadoPorId: params.usuario.id,
      criadoPorNome: params.usuario.nome,
      dataCalculo: agora,
    });

    if (params.idExistente) {
      return this.calculoRepository.update(calculo);
    }
    return this.calculoRepository.create(calculo);
  }

  private async selecionarProdutosParaCalculo(
    tipoAcabamento: string,
  ): Promise<Produto[]> {
    const ativos = await this.listarProdutosAtivosParaCalculo();
    const tipoNorm = tipoAcabamento.trim().toLowerCase();
    const selecionados: Produto[] = [];
    const pendentes: string[] = [];

    for (const papel of PAPEIS_OBRIGATORIOS) {
      const candidatos = ativos.filter((p) => p.papelCalculo === papel);
      let escolhido: Produto | undefined;

      if (papel === PapelCalculoMaterial.REGUA) {
        escolhido = candidatos.find(
          (p) => p.tipoAcabamento?.trim().toLowerCase() === tipoNorm,
        );
      } else {
        escolhido =
          candidatos.find(
            (p) =>
              !p.tipoAcabamento ||
              p.tipoAcabamento.trim().toLowerCase() === tipoNorm,
          ) ?? candidatos[0];
      }

      if (
        !escolhido ||
        escolhido.coeficienteConsumo === null ||
        escolhido.coeficienteConsumo === undefined ||
        escolhido.valorUnitario <= 0
      ) {
        pendentes.push(this.rotuloPapel(papel));
        continue;
      }

      selecionados.push(escolhido);
    }

    if (pendentes.length > 0) {
      throw new BadRequestException({
        motivo:
          'Existem produtos sem coeficiente de consumo ou valor cadastrado para completar o cálculo',
        produtosPendentes: pendentes,
        orientacao:
          'Cadastre ou complete os produtos no catálogo (CU03 – Manter Produto) com coeficiente, valor unitário e papel de cálculo.',
      });
    }

    return selecionados;
  }

  private async listarProdutosAtivosParaCalculo(): Promise<Produto[]> {
    const todos = await this.produtoRepository.findAll();
    return todos.filter(
      (p) =>
        p.situacao === SituacaoProduto.ATIVO &&
        p.papelCalculo !== null &&
        p.papelCalculo !== undefined,
    );
  }

  private validarDimensoes(larguraM: number, comprimentoM: number): void {
    if (larguraM === undefined || larguraM === null || larguraM <= 0) {
      throw new BadRequestException({
        campo: 'larguraM',
        motivo: 'Largura é obrigatória e deve ser maior que zero',
      });
    }
    if (
      comprimentoM === undefined ||
      comprimentoM === null ||
      comprimentoM <= 0
    ) {
      throw new BadRequestException({
        campo: 'comprimentoM',
        motivo: 'Comprimento é obrigatório e deve ser maior que zero',
      });
    }
  }

  private async buscarModeloPorId(id: string): Promise<CalculoMateriais> {
    const calculo = await this.calculoRepository.findById(id);
    if (!calculo) {
      throw new NotFoundException(
        `Cálculo de materiais '${id}' não encontrado`,
      );
    }
    return calculo;
  }

  private paraContrato(calculo: CalculoMateriais): CalculoMateriaisAprovadoDto {
    const itens: ItemCalculadoDto[] = calculo.itens.map((item) => ({
      descricao: item.descricao,
      quantidade: item.quantidade,
      unidade: item.unidade,
      valorUnitarioEstimado: item.valorUnitarioEstimado,
      valorTotal: item.valorTotal,
    }));

    return {
      id: calculo.id,
      tipoServico: calculo.tipoServico,
      descricaoAmbientes: calculo.descricaoAmbientes,
      areaTotalM2: calculo.areaTotalM2,
      // CU06 recebe apenas materiais; instalação segue como sugestão de mão de obra
      valorEstimadoMateriais: calculo.valorMateriais,
      itens,
      dataCalculo: calculo.dataCalculo,
    };
  }

  private rotuloPapel(papel: PapelCalculoMaterial): string {
    switch (papel) {
      case PapelCalculoMaterial.REGUA:
        return 'Régua / forro principal';
      case PapelCalculoMaterial.CANTONEIRA:
        return 'Perfil cantoneira';
      case PapelCalculoMaterial.EMENDA:
        return 'Emenda H';
      case PapelCalculoMaterial.KIT_FIXACAO:
        return 'Kit de fixação';
      default:
        return papel;
    }
  }

  /**
   * Seed do catálogo mínimo exigido pela pré-condição do CU05
   * (produtos com coeficiente e valor — CU03).
   */
  private async garantirCatalogoBaseParaCalculo(): Promise<void> {
    const existentes = await this.listarProdutosAtivosParaCalculo();
    const temRegua = existentes.some(
      (p) => p.papelCalculo === PapelCalculoMaterial.REGUA,
    );
    if (temRegua) {
      return;
    }

    this.logger.log(
      'Catálogo sem produtos para CU05 — cadastrando seed de materiais PVC.',
    );

    const agora = new Date();
    const seed: Array<{
      codigo: string;
      nome: string;
      categoria: string;
      unidadeMedida: string;
      valorUnitario: number;
      coeficienteConsumo: number;
      papelCalculo: PapelCalculoMaterial;
      tipoAcabamento: string | null;
      descricao: string;
    }> = [
      {
        codigo: 'PVC-200-BR-6M',
        nome: 'Régua de PVC Branco 20cm x 6m',
        categoria: 'Forro de PVC',
        unidadeMedida: 'barra',
        valorUnitario: 35,
        // 1 barra cobre 1,2 m² → ~0,833 barra/m²
        coeficienteConsumo: 0.85,
        papelCalculo: PapelCalculoMaterial.REGUA,
        tipoAcabamento: 'PVC Branco',
        descricao: 'Régua PVC branco liso 200mm x 6000mm',
      },
      {
        codigo: 'PVC-200-AM-6M',
        nome: 'Régua de PVC Amadeirado 20cm x 6m',
        categoria: 'Forro de PVC',
        unidadeMedida: 'barra',
        valorUnitario: 42,
        coeficienteConsumo: 0.85,
        papelCalculo: PapelCalculoMaterial.REGUA,
        tipoAcabamento: 'PVC Amadeirado',
        descricao: 'Régua PVC amadeirado 200mm x 6000mm',
      },
      {
        codigo: 'PVC-CANT-6M',
        nome: 'Perfil Cantoneira PVC 6m',
        categoria: 'Perfis e Acabamentos',
        unidadeMedida: 'barra',
        valorUnitario: 25,
        // 1 barra / 6 m de perímetro
        coeficienteConsumo: 0.167,
        papelCalculo: PapelCalculoMaterial.CANTONEIRA,
        tipoAcabamento: null,
        descricao: 'Cantoneira de acabamento PVC 6m',
      },
      {
        codigo: 'PVC-EMENDA-H-6M',
        nome: 'Emenda H de PVC 6m',
        categoria: 'Perfis e Acabamentos',
        unidadeMedida: 'barra',
        valorUnitario: 30,
        coeficienteConsumo: 0.25,
        papelCalculo: PapelCalculoMaterial.EMENDA,
        tipoAcabamento: null,
        descricao: 'Perfil emenda H PVC 6m',
      },
      {
        codigo: 'KIT-FIX-PVC',
        nome: 'Kit de Fixação e Parafusos',
        categoria: 'Parafusos e Fixadores',
        unidadeMedida: 'kit',
        valorUnitario: 100,
        // ~1 kit a cada 15 m²
        coeficienteConsumo: 0.07,
        papelCalculo: PapelCalculoMaterial.KIT_FIXACAO,
        tipoAcabamento: null,
        descricao: 'Kit de fixação para forro PVC',
      },
    ];

    for (const item of seed) {
      const jaExiste = await this.produtoRepository.findByCodigo(item.codigo);
      if (jaExiste) {
        continue;
      }
      const produto = new Produto({
        id: randomUUID(),
        codigo: item.codigo,
        nome: item.nome,
        categoria: item.categoria,
        unidadeMedida: item.unidadeMedida,
        valorUnitario: item.valorUnitario,
        coeficienteConsumo: item.coeficienteConsumo,
        papelCalculo: item.papelCalculo,
        tipoAcabamento: item.tipoAcabamento,
        descricao: item.descricao,
        situacao: SituacaoProduto.ATIVO,
        historico: [],
        criadoEm: agora,
        atualizadoEm: agora,
      });
      await this.produtoRepository.create(produto);
      await this.estoqueRepository.inicializarSaldo(produto.id, agora);
    }
  }
}
