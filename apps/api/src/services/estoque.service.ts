import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { UsuarioAutenticado } from '../auth/usuario-autenticado';
import {
  BuscaSeletorQueryDto,
  SeletorResultado,
} from '../models/common/busca-seletor-query.dto';
import {
  PaginacaoMeta,
  calcularPaginacao,
  normalizarPaginacao,
} from '../models/common/paginacao-query.dto';
import { EstoqueFiltroDto } from '../models/estoque/estoque-filtro.dto';
import {
  MovimentacaoEstoqueResponseDto,
  OpcaoProdutoEstoqueDto,
  SaldoEstoqueResponseDto,
} from '../models/estoque/estoque-response.dto';
import {
  MovimentacaoEstoque,
  TipoAjusteEstoque,
  TipoMovimentacaoEstoque,
  criarErroSaldoInsuficienteLote,
  normalizarChaveLote,
} from '../models/estoque/estoque.model';
import { HistoricoMovimentacaoFiltroDto } from '../models/estoque/historico-movimentacao-filtro.dto';
import { RegistrarAjusteEstoqueDto } from '../models/estoque/registrar-ajuste.dto';
import { RegistrarEntradaEstoqueDto } from '../models/estoque/registrar-entrada.dto';
import { RegistrarSaidaEstoqueDto } from '../models/estoque/registrar-saida.dto';
import { Produto, SituacaoProduto } from '../models/produto/produto.model';
import { EstoqueRepository } from '../repositories/estoque.repository';
import { ProdutoRepository } from '../repositories/produto.repository';

/**
 * Camada de negócio do Caso de Uso 04 – Manter Estoque.
 * Mantém atualizada a quantidade disponível de cada produto exclusivamente por meio
 * de movimentações de entrada, saída e ajuste, garantindo saldo não negativo por lote e rastreabilidade total.
 */
@Injectable()
export class EstoqueService {
  constructor(
    private readonly estoqueRepository: EstoqueRepository,
    private readonly produtoRepository: ProdutoRepository,
  ) {}

  /**
   * UC01 – Consultar estoque:
   * Lista os produtos cadastrados de forma paginada com seus saldos totais, detalhamento por lote,
   * limite mínimo configurado e status de nível de estoque, além da contagem global totalEstoqueBaixo.
   */
  async consultarEstoque(
    filtrosOuNome?: EstoqueFiltroDto | string,
    apenasEstoqueBaixo = false,
  ): Promise<
    PaginacaoMeta & {
      totalEstoqueBaixo: number;
      mensagem?: string;
      itens: SaldoEstoqueResponseDto[];
    }
  > {
    const filtrosObj =
      typeof filtrosOuNome === 'string' ? undefined : filtrosOuNome;
    const termo =
      typeof filtrosOuNome === 'string'
        ? filtrosOuNome
        : (filtrosObj?.nome ?? filtrosObj?.busca);
    const somenteBaixo =
      filtrosObj?.estoqueBaixo !== undefined
        ? filtrosObj.estoqueBaixo === 'true' || filtrosObj.estoqueBaixo === '1'
        : apenasEstoqueBaixo;
    const { page, limit } = normalizarPaginacao(filtrosObj);

    const { itens, total, totalEstoqueBaixo } =
      await this.estoqueRepository.consultarEstoquePaginado({
        termo,
        apenasEstoqueBaixo: somenteBaixo,
        page,
        limit,
      });

    if (total === 0) {
      // UC01 FA1: Nenhum produto encontrado
      return {
        ...calcularPaginacao(0, page, limit),
        totalEstoqueBaixo,
        mensagem: 'Nenhum produto encontrado',
        itens: [],
      };
    }

    return {
      ...calcularPaginacao(total, page, limit),
      totalEstoqueBaixo,
      itens,
    };
  }

  /**
   * Lista produtos (ativos e inativos) com saldo consolidado para popular seletores dos modais,
   * com busca textual e limite configurável.
   */
  async listarOpcoesProdutos(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<SeletorResultado<OpcaoProdutoEstoqueDto>> {
    return this.estoqueRepository.listarOpcoesProdutos(filtros);
  }

  /**
   * Consulta o saldo disponível atual e os lotes de um produto específico (apoio ao UC01 e UC03).
   */
  async consultarSaldoProduto(
    produtoId: string,
  ): Promise<SaldoEstoqueResponseDto> {
    const produto = await this.obterProdutoOuFalhar(produtoId);
    const [estoque, lotesMap] = await Promise.all([
      this.estoqueRepository.obterSaldoPorProdutoId(produtoId),
      this.estoqueRepository.listarLotesPorProdutoIds([produtoId]),
    ]);
    return SaldoEstoqueResponseDto.fromModel(
      produto,
      estoque,
      lotesMap.get(produtoId) ?? [],
    );
  }

  /**
   * UC02 – Registrar entrada:
   * Registra entrada de produtos (Reposição ou Compra) para produtos ativos,
   * somando atomicamente a quantidade ao saldo do lote e ao saldo consolidado.
   */
  async registrarEntrada(
    dto: RegistrarEntradaEstoqueDto,
    usuario: UsuarioAutenticado,
  ): Promise<MovimentacaoEstoqueResponseDto> {
    this.validarQuantidadePositiva(dto.quantidade);

    const produto = await this.obterProdutoOuFalhar(dto.produtoId);

    // UC02 R4 / CU03 RN04: Somente produtos ativos podem ser selecionados para entrada de estoque
    if (produto.situacao !== SituacaoProduto.ATIVO) {
      throw new BadRequestException({
        campo: 'produtoId',
        motivo:
          'Somente produtos ativos podem ser selecionados para entrada de estoque',
      });
    }

    const chaveLote = normalizarChaveLote(dto.lote);
    const lote = chaveLote || null;
    const dataMovimentacao = this.interpretarDataMovimentacao(dto.data);
    const agora = new Date();

    const registrada = await this.estoqueRepository.executarMovimentacaoAtomica(
      {
        id: randomUUID(),
        produto,
        tipo: TipoMovimentacaoEstoque.ENTRADA,
        motivo: dto.motivo,
        tipoAjuste: null,
        quantidade: dto.quantidade,
        delta: dto.quantidade,
        lote,
        data: dataMovimentacao,
        usuarioResponsavelId: usuario.id,
        usuarioResponsavelNome: usuario.nome,
        observacao: dto.observacao?.trim() || null,
        justificativa: null,
        movimentacaoOrigemId: null,
        criadoEm: agora,
      },
    );

    return MovimentacaoEstoqueResponseDto.fromModel(registrada);
  }

  /**
   * UC03 – Registrar saída:
   * Registra saída de produtos (Uso ou Consumo) de um lote específico (ou saldo sem lote),
   * impedindo que o saldo do lote fique negativo.
   */
  async registrarSaida(
    dto: RegistrarSaidaEstoqueDto,
    usuario: UsuarioAutenticado,
  ): Promise<MovimentacaoEstoqueResponseDto> {
    this.validarQuantidadePositiva(dto.quantidade);

    const produto = await this.obterProdutoOuFalhar(dto.produtoId);
    const chaveLote = normalizarChaveLote(dto.lote);
    const lote = chaveLote || null;

    const saldoLoteDisponivel = await this.estoqueRepository.obterSaldoLote(
      produto.id,
      chaveLote,
    );

    // UC03 R4 / FA3: Não permitir saídas com quantidade superior ao saldo disponível no lote
    if (dto.quantidade > saldoLoteDisponivel) {
      throw new BadRequestException(
        criarErroSaldoInsuficienteLote({
          tipo: TipoMovimentacaoEstoque.SAIDA,
          quantidade: dto.quantidade,
          saldoDisponivel: saldoLoteDisponivel,
          unidadeMedida: produto.unidadeMedida,
          lote,
        }),
      );
    }

    const dataMovimentacao = this.interpretarDataMovimentacao(dto.data);
    const agora = new Date();

    const registrada = await this.estoqueRepository.executarMovimentacaoAtomica(
      {
        id: randomUUID(),
        produto,
        tipo: TipoMovimentacaoEstoque.SAIDA,
        motivo: dto.motivo,
        tipoAjuste: null,
        quantidade: dto.quantidade,
        delta: -dto.quantidade,
        lote,
        data: dataMovimentacao,
        usuarioResponsavelId: usuario.id,
        usuarioResponsavelNome: usuario.nome,
        observacao: dto.observacao?.trim() || null,
        justificativa: null,
        movimentacaoOrigemId: null,
        criadoEm: agora,
      },
    );

    return MovimentacaoEstoqueResponseDto.fromModel(registrada);
  }

  /**
   * UC04 – Registrar ajuste:
   * Corrige divergências por meio de nova movimentação de ajuste com justificativa obrigatória,
   * herdando o lote da movimentação de origem quando omitido e impedindo saldo negativo no lote.
   */
  async registrarAjuste(
    dto: RegistrarAjusteEstoqueDto,
    usuario: UsuarioAutenticado,
  ): Promise<MovimentacaoEstoqueResponseDto> {
    this.validarQuantidadePositiva(dto.quantidade);

    const justificativa = dto.justificativa?.trim();
    // UC04 R3 / FA2: A justificativa é de preenchimento obrigatório
    if (!justificativa) {
      throw new BadRequestException({
        campo: 'justificativa',
        motivo: 'A justificativa é de preenchimento obrigatório para ajustes',
      });
    }

    const produto = await this.obterProdutoOuFalhar(dto.produtoId);

    // UC04 FA4 / R5: Validar vínculo opcional com movimentação de origem
    let origem: MovimentacaoEstoque | undefined;
    if (dto.movimentacaoOrigemId) {
      origem = await this.estoqueRepository.findMovimentacaoById(
        dto.movimentacaoOrigemId,
      );
      if (!origem) {
        throw new NotFoundException({
          campo: 'movimentacaoOrigemId',
          motivo: `Movimentação de origem '${dto.movimentacaoOrigemId}' não encontrada`,
        });
      }
      if (origem.produtoId !== produto.id) {
        throw new BadRequestException({
          campo: 'movimentacaoOrigemId',
          motivo: 'A movimentação de origem informada pertence a outro produto',
        });
      }
    }

    const loteBruto = dto.lote !== undefined ? dto.lote : origem?.lote;
    const chaveLote = normalizarChaveLote(loteBruto);
    const lote = chaveLote || null;

    // UC04 R4 / FA3: Uma redução superior ao saldo disponível no lote não deve ser permitida
    if (dto.tipoAjuste === TipoAjusteEstoque.REDUZIR) {
      const saldoLoteDisponivel = await this.estoqueRepository.obterSaldoLote(
        produto.id,
        chaveLote,
      );
      if (dto.quantidade > saldoLoteDisponivel) {
        throw new BadRequestException(
          criarErroSaldoInsuficienteLote({
            tipo: TipoMovimentacaoEstoque.AJUSTE,
            quantidade: dto.quantidade,
            saldoDisponivel: saldoLoteDisponivel,
            unidadeMedida: produto.unidadeMedida,
            lote,
          }),
        );
      }
    }

    const delta =
      dto.tipoAjuste === TipoAjusteEstoque.ACRESCENTAR
        ? dto.quantidade
        : -dto.quantidade;
    const dataMovimentacao = this.interpretarDataMovimentacao(dto.data);
    const agora = new Date();

    const registrada = await this.estoqueRepository.executarMovimentacaoAtomica(
      {
        id: randomUUID(),
        produto,
        tipo: TipoMovimentacaoEstoque.AJUSTE,
        motivo: `Ajuste (${dto.tipoAjuste})`,
        tipoAjuste: dto.tipoAjuste,
        quantidade: dto.quantidade,
        delta,
        lote,
        data: dataMovimentacao,
        usuarioResponsavelId: usuario.id,
        usuarioResponsavelNome: usuario.nome,
        observacao: dto.observacao?.trim() || null,
        justificativa,
        movimentacaoOrigemId: dto.movimentacaoOrigemId ?? null,
        criadoEm: agora,
      },
    );

    return MovimentacaoEstoqueResponseDto.fromModel(registrada);
  }

  /**
   * UC05 – Consultar histórico de movimentações:
   * Lista as movimentações de forma paginada da mais recente para a mais antiga,
   * com filtros de produto, tipo, lote e período. As movimentações são somente para leitura (R4).
   */
  async consultarHistorico(filtros?: HistoricoMovimentacaoFiltroDto): Promise<
    PaginacaoMeta & {
      mensagem?: string;
      movimentacoes: MovimentacaoEstoqueResponseDto[];
    }
  > {
    const { page, limit } = normalizarPaginacao(filtros);
    const { itens, total } =
      await this.estoqueRepository.listarMovimentacoesPaginado(filtros);

    if (total === 0) {
      // UC05 FA1: Nenhuma movimentação encontrada
      return {
        ...calcularPaginacao(0, page, limit),
        mensagem: 'Nenhuma movimentação encontrada',
        movimentacoes: [],
      };
    }

    return {
      ...calcularPaginacao(total, page, limit),
      movimentacoes: itens.map((m) =>
        MovimentacaoEstoqueResponseDto.fromModel(m),
      ),
    };
  }

  private validarQuantidadePositiva(quantidade: number): void {
    if (
      quantidade === undefined ||
      quantidade === null ||
      isNaN(quantidade) ||
      quantidade <= 0
    ) {
      throw new BadRequestException({
        campo: 'quantidade',
        motivo: 'A quantidade informada deve ser maior que zero',
      });
    }
  }

  private interpretarDataMovimentacao(dataStr?: string): Date {
    if (!dataStr?.trim()) {
      return new Date();
    }
    const data = new Date(dataStr);
    if (isNaN(data.getTime())) {
      throw new BadRequestException({
        campo: 'data',
        motivo: 'Data da movimentação em formato inválido',
      });
    }
    return data;
  }

  private async obterProdutoOuFalhar(produtoId: string): Promise<Produto> {
    const produto = await this.produtoRepository.findById(produtoId);
    if (!produto) {
      throw new NotFoundException(`Produto '${produtoId}' não encontrado`);
    }
    return produto;
  }
}
