import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { UsuarioAutenticado } from '../auth/usuario-autenticado';
import {
  MovimentacaoEstoqueResponseDto,
  SaldoEstoqueResponseDto,
} from '../models/estoque/estoque-response.dto';
import {
  MovimentacaoEstoque,
  TipoAjusteEstoque,
  TipoMovimentacaoEstoque,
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
 * de movimentações de entrada, saída e ajuste, garantindo saldo não negativo e rastreabilidade total.
 */
@Injectable()
export class EstoqueService {
  constructor(
    private readonly estoqueRepository: EstoqueRepository,
    private readonly produtoRepository: ProdutoRepository,
  ) {}

  /**
   * UC01 – Consultar estoque:
   * Lista os produtos cadastrados com suas quantidades atuais disponíveis, unidades de medida
   * e status de nível de estoque (Em estoque, Estoque baixo, Sem estoque), além do contador
   * de produtos que precisam de atenção para o banner de alerta da UI.
   */
  async consultarEstoque(
    buscaNome?: string,
    apenasEstoqueBaixo = false,
  ): Promise<{
    total: number;
    totalEstoqueBaixo: number;
    mensagem?: string;
    itens: SaldoEstoqueResponseDto[];
  }> {
    const todosProdutos = await this.produtoRepository.findAll();

    const todosItens = await Promise.all(
      todosProdutos.map(async (produto) => {
        const estoque = await this.estoqueRepository.obterSaldoPorProdutoId(
          produto.id,
        );
        return SaldoEstoqueResponseDto.fromModel(produto, estoque);
      }),
    );

    const totalEstoqueBaixo = todosItens.filter(
      (item) =>
        item.situacao === SituacaoProduto.ATIVO && item.abaixoNivelRecomendado,
    ).length;

    const termo = buscaNome?.trim().toLowerCase();
    let filtrados = termo
      ? todosItens.filter(
          (item) =>
            item.nome.toLowerCase().includes(termo) ||
            item.codigo.toLowerCase().includes(termo),
        )
      : todosItens;

    if (apenasEstoqueBaixo) {
      filtrados = filtrados.filter((item) => item.abaixoNivelRecomendado);
    }

    if (filtrados.length === 0) {
      // UC01 FA1: Nenhum produto encontrado
      return {
        total: 0,
        totalEstoqueBaixo,
        mensagem: 'Nenhum produto encontrado',
        itens: [],
      };
    }

    return {
      total: filtrados.length,
      totalEstoqueBaixo,
      itens: filtrados,
    };
  }

  /**
   * Consulta o saldo disponível atual de um produto específico (apoio ao UC01 e UC03 Passo 9).
   */
  async consultarSaldoProduto(
    produtoId: string,
  ): Promise<SaldoEstoqueResponseDto> {
    const produto = await this.obterProdutoOuFalhar(produtoId);
    const estoque =
      await this.estoqueRepository.obterSaldoPorProdutoId(produtoId);
    return SaldoEstoqueResponseDto.fromModel(produto, estoque);
  }

  /**
   * UC02 – Registrar entrada:
   * Registra entrada de produtos (Reposição ou Compra) para produtos ativos,
   * somando automaticamente a quantidade ao saldo disponível.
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

    const dataMovimentacao = this.interpretarDataMovimentacao(dto.data);
    const agora = new Date();

    const itemEstoque =
      (await this.estoqueRepository.obterSaldoPorProdutoId(produto.id)) ??
      (await this.estoqueRepository.inicializarSaldo(produto.id, agora));

    const saldoAnterior = itemEstoque.quantidadeAtual;
    const saldoPosterior = saldoAnterior + dto.quantidade;
    const codigo = await this.estoqueRepository.proximoCodigoMovimentacao();

    // UC02 R5 / R6: Grava movimentação e atualiza saldo atomicamente
    const movimentacao = new MovimentacaoEstoque({
      id: randomUUID(),
      codigo,
      produtoId: produto.id,
      produtoCodigo: produto.codigo,
      produtoNome: produto.nome,
      unidadeMedida: produto.unidadeMedida,
      tipo: TipoMovimentacaoEstoque.ENTRADA,
      motivo: dto.motivo,
      tipoAjuste: null,
      quantidade: dto.quantidade,
      saldoAnterior,
      saldoPosterior,
      data: dataMovimentacao,
      usuarioResponsavelId: usuario.id,
      usuarioResponsavelNome: usuario.nome,
      observacao: dto.observacao?.trim() || null,
      justificativa: null,
      movimentacaoOrigemId: null,
      criadoEm: agora,
    });

    await this.estoqueRepository.atualizarSaldo(
      produto.id,
      saldoPosterior,
      agora,
    );
    const registrada =
      await this.estoqueRepository.registrarMovimentacao(movimentacao);

    return MovimentacaoEstoqueResponseDto.fromModel(registrada);
  }

  /**
   * UC03 – Registrar saída:
   * Registra saída de produtos (Uso ou Consumo), reduzindo a quantidade disponível
   * e impedindo que o saldo em estoque fique negativo.
   */
  async registrarSaida(
    dto: RegistrarSaidaEstoqueDto,
    usuario: UsuarioAutenticado,
  ): Promise<MovimentacaoEstoqueResponseDto> {
    this.validarQuantidadePositiva(dto.quantidade);

    const produto = await this.obterProdutoOuFalhar(dto.produtoId);
    const dataMovimentacao = this.interpretarDataMovimentacao(dto.data);
    const agora = new Date();

    const itemEstoque =
      (await this.estoqueRepository.obterSaldoPorProdutoId(produto.id)) ??
      (await this.estoqueRepository.inicializarSaldo(produto.id, agora));

    const saldoAnterior = itemEstoque.quantidadeAtual;

    // UC03 R4 / FA3: Não permitir saídas com quantidade superior ao saldo disponível
    if (dto.quantidade > saldoAnterior) {
      throw new BadRequestException({
        campo: 'quantidade',
        motivo: `Saída não permitida: a quantidade informada (${dto.quantidade}) é superior ao saldo disponível (${saldoAnterior} ${produto.unidadeMedida})`,
        saldoDisponivel: saldoAnterior,
      });
    }

    const saldoPosterior = saldoAnterior - dto.quantidade;
    const codigo = await this.estoqueRepository.proximoCodigoMovimentacao();

    const movimentacao = new MovimentacaoEstoque({
      id: randomUUID(),
      codigo,
      produtoId: produto.id,
      produtoCodigo: produto.codigo,
      produtoNome: produto.nome,
      unidadeMedida: produto.unidadeMedida,
      tipo: TipoMovimentacaoEstoque.SAIDA,
      motivo: dto.motivo,
      tipoAjuste: null,
      quantidade: dto.quantidade,
      saldoAnterior,
      saldoPosterior,
      data: dataMovimentacao,
      usuarioResponsavelId: usuario.id,
      usuarioResponsavelNome: usuario.nome,
      observacao: dto.observacao?.trim() || null,
      justificativa: null,
      movimentacaoOrigemId: null,
      criadoEm: agora,
    });

    await this.estoqueRepository.atualizarSaldo(
      produto.id,
      saldoPosterior,
      agora,
    );
    const registrada =
      await this.estoqueRepository.registrarMovimentacao(movimentacao);

    return MovimentacaoEstoqueResponseDto.fromModel(registrada);
  }

  /**
   * UC04 – Registrar ajuste:
   * Corrige divergências por meio de nova movimentação de ajuste com justificativa obrigatória,
   * preservando as movimentações anteriores e impedindo saldo negativo.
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
    if (dto.movimentacaoOrigemId) {
      const origem = await this.estoqueRepository.findMovimentacaoById(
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
          motivo:
            'A movimentação de origem informada pertence a outro produto',
        });
      }
    }

    const dataMovimentacao = this.interpretarDataMovimentacao(dto.data);
    const agora = new Date();

    const itemEstoque =
      (await this.estoqueRepository.obterSaldoPorProdutoId(produto.id)) ??
      (await this.estoqueRepository.inicializarSaldo(produto.id, agora));

    const saldoAnterior = itemEstoque.quantidadeAtual;

    // UC04 R4 / FA3: Uma redução superior ao saldo disponível não deve ser permitida
    if (
      dto.tipoAjuste === TipoAjusteEstoque.REDUZIR &&
      dto.quantidade > saldoAnterior
    ) {
      throw new BadRequestException({
        campo: 'quantidade',
        motivo: `Ajuste não permitido: a redução informada (${dto.quantidade}) é superior ao saldo disponível (${saldoAnterior} ${produto.unidadeMedida})`,
        saldoDisponivel: saldoAnterior,
      });
    }

    const saldoPosterior =
      dto.tipoAjuste === TipoAjusteEstoque.ACRESCENTAR
        ? saldoAnterior + dto.quantidade
        : saldoAnterior - dto.quantidade;
    const codigo = await this.estoqueRepository.proximoCodigoMovimentacao();

    const movimentacao = new MovimentacaoEstoque({
      id: randomUUID(),
      codigo,
      produtoId: produto.id,
      produtoCodigo: produto.codigo,
      produtoNome: produto.nome,
      unidadeMedida: produto.unidadeMedida,
      tipo: TipoMovimentacaoEstoque.AJUSTE,
      motivo: `Ajuste (${dto.tipoAjuste})`,
      tipoAjuste: dto.tipoAjuste,
      quantidade: dto.quantidade,
      saldoAnterior,
      saldoPosterior,
      data: dataMovimentacao,
      usuarioResponsavelId: usuario.id,
      usuarioResponsavelNome: usuario.nome,
      observacao: dto.observacao?.trim() || null,
      justificativa,
      movimentacaoOrigemId: dto.movimentacaoOrigemId ?? null,
      criadoEm: agora,
    });

    await this.estoqueRepository.atualizarSaldo(
      produto.id,
      saldoPosterior,
      agora,
    );
    const registrada =
      await this.estoqueRepository.registrarMovimentacao(movimentacao);

    return MovimentacaoEstoqueResponseDto.fromModel(registrada);
  }

  /**
   * UC05 – Consultar histórico de movimentações:
   * Lista as movimentações da mais recente para a mais antiga, com filtros de produto, tipo e período.
   * As movimentações são somente para leitura (R4).
   */
  async consultarHistorico(
    filtros?: HistoricoMovimentacaoFiltroDto,
  ): Promise<{
    total: number;
    mensagem?: string;
    movimentacoes: MovimentacaoEstoqueResponseDto[];
  }> {
    const lista = await this.estoqueRepository.listarMovimentacoes(filtros);

    if (lista.length === 0) {
      // UC05 FA1: Nenhuma movimentação encontrada
      return {
        total: 0,
        mensagem: 'Nenhuma movimentação encontrada',
        movimentacoes: [],
      };
    }

    return {
      total: lista.length,
      movimentacoes: lista.map((m) =>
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
