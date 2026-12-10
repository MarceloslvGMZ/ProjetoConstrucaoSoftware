/**
 * Doubles em memória só para unit tests (sem TypeORM / sem banco).
 * Produção usa os repositories TypeORM em src/repositories.
 */
import {
  BadRequestException,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common';
import { AgendamentoFiltroDto } from '../../src/models/agenda/agendamento-filtro.dto';
import { Agendamento } from '../../src/models/agenda/agendamento.model';
import { CalculoMateriais } from '../../src/models/calculo-materiais/calculo-materiais.model';
import {
  BuscaSeletorQueryDto,
  SeletorResultado,
  normalizarBuscaSeletor,
} from '../../src/models/common/busca-seletor-query.dto';
import { normalizarPaginacao } from '../../src/models/common/paginacao-query.dto';
import {
  OpcaoProdutoEstoqueDto,
  SaldoEstoqueResponseDto,
} from '../../src/models/estoque/estoque-response.dto';
import {
  ItemEstoque,
  ItemEstoqueLote,
  MovimentacaoEstoque,
  StatusNivelEstoque,
  arredondarQuantidade,
  criarErroSaldoInsuficienteLote,
  normalizarChaveLote,
  ordenarLotesEstoque,
} from '../../src/models/estoque/estoque.model';
import { HistoricoMovimentacaoFiltroDto } from '../../src/models/estoque/historico-movimentacao-filtro.dto';
import { OrcamentoFiltroDto } from '../../src/models/orcamento/orcamento-filtro.dto';
import {
  Orcamento,
  SituacaoOrcamento,
} from '../../src/models/orcamento/orcamento.model';
import { ProdutoFiltroDto } from '../../src/models/produto/produto-filtro.dto';
import {
  Produto,
  ProdutoAuditLog,
  SituacaoProduto,
} from '../../src/models/produto/produto.model';
import { UsuarioFiltroDto } from '../../src/models/usuario/usuario-filtro.dto';
import { Usuario } from '../../src/models/usuario/usuario.model';
import type {
  ConsultarEstoquePaginadoFiltros,
  ConsultarEstoquePaginadoResultado,
  ExecutarMovimentacaoAtomicaParams,
} from '../../src/repositories/estoque.repository';
import { ProdutoRepository } from '../../src/repositories/produto.repository';

export class FakeUsuarioRepository {
  private readonly usuarios: Usuario[] = [];

  create(usuario: Usuario): Promise<Usuario> {
    this.usuarios.push(usuario);
    return Promise.resolve(usuario);
  }

  findAll(): Promise<Usuario[]> {
    return Promise.resolve([...this.usuarios]);
  }

  findById(id: string): Promise<Usuario | undefined> {
    return Promise.resolve(this.usuarios.find((u) => u.id === id));
  }

  findByEmail(email: string): Promise<Usuario | undefined> {
    return Promise.resolve(
      this.usuarios.find((u) => u.email.toLowerCase() === email.toLowerCase()),
    );
  }

  findByNome(nome: string): Promise<Usuario | undefined> {
    return Promise.resolve(
      this.usuarios.find((u) => u.nome.toLowerCase() === nome.toLowerCase()),
    );
  }

  search(filtro?: string): Promise<Usuario[]> {
    if (!filtro?.trim()) return this.findAll();
    const termo = filtro.trim().toLowerCase();
    return Promise.resolve(
      this.usuarios.filter(
        (u) =>
          u.nome.toLowerCase().includes(termo) ||
          u.funcao.toLowerCase().includes(termo),
      ),
    );
  }

  async searchPaginado(
    filtros?: UsuarioFiltroDto,
  ): Promise<{ itens: Usuario[]; total: number }> {
    const { limit, skip } = normalizarPaginacao(filtros);
    const filtrados = await this.search(filtros?.filtro);
    const ordenados = [...filtrados].sort((a, b) => {
      const cmp = a.nome.localeCompare(b.nome, 'pt-BR');
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });
    return {
      itens: ordenados.slice(skip, skip + limit),
      total: ordenados.length,
    };
  }

  update(usuario: Usuario): Promise<Usuario> {
    const i = this.usuarios.findIndex((u) => u.id === usuario.id);
    if (i === -1) {
      return Promise.reject(new Error(`Usuário ${usuario.id} não encontrado`));
    }
    this.usuarios[i] = usuario;
    return Promise.resolve(usuario);
  }
}

export class FakeProdutoRepository {
  private readonly produtos: Produto[] = [];
  private readonly logsAuditoria: ProdutoAuditLog[] = [];

  create(produto: Produto): Promise<Produto> {
    this.produtos.push(produto);
    return Promise.resolve(produto);
  }

  findAll(): Promise<Produto[]> {
    return Promise.resolve([...this.produtos]);
  }

  count(): Promise<number> {
    return Promise.resolve(this.produtos.length);
  }

  findById(id: string): Promise<Produto | undefined> {
    return Promise.resolve(this.produtos.find((p) => p.id === id));
  }

  findByCodigo(codigo: string): Promise<Produto | undefined> {
    const n = codigo.trim().toLowerCase();
    return Promise.resolve(
      this.produtos.find((p) => p.codigo.trim().toLowerCase() === n),
    );
  }

  findByNome(nome: string): Promise<Produto | undefined> {
    const n = nome.trim().toLowerCase();
    return Promise.resolve(
      this.produtos.find((p) => p.nome.trim().toLowerCase() === n),
    );
  }

  search(filtros?: ProdutoFiltroDto): Promise<Produto[]> {
    if (!filtros) return this.findAll();
    const termo = filtros.busca?.trim().toLowerCase();
    const cat = filtros.categoria?.trim().toLowerCase();
    return Promise.resolve(
      this.produtos.filter((p) => {
        if (termo) {
          if (
            !p.nome.toLowerCase().includes(termo) &&
            !p.codigo.toLowerCase().includes(termo)
          ) {
            return false;
          }
        }
        if (cat && p.categoria.trim().toLowerCase() !== cat) return false;
        if (filtros.situacao && p.situacao !== filtros.situacao) return false;
        return true;
      }),
    );
  }

  async searchPaginado(
    filtros?: ProdutoFiltroDto,
  ): Promise<{ itens: Produto[]; total: number }> {
    const { limit, skip } = normalizarPaginacao(filtros);
    const filtrados = await this.search(filtros);
    const ordenados = [...filtrados].sort((a, b) => {
      const cmp = a.nome.localeCompare(b.nome, 'pt-BR');
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });
    return {
      itens: ordenados.slice(skip, skip + limit),
      total: ordenados.length,
    };
  }

  buscarAtivosParaSeletor(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<{ itens: Produto[]; total: number }> {
    const { busca, limit } = normalizarBuscaSeletor(filtros);
    const termo = busca?.toLowerCase();

    const filtrados = this.produtos.filter((p) => {
      if (p.situacao !== SituacaoProduto.ATIVO) {
        return false;
      }
      if (!termo) {
        return true;
      }
      return (
        p.nome.toLowerCase().includes(termo) ||
        p.codigo.toLowerCase().includes(termo)
      );
    });

    const ordenados = [...filtrados].sort((a, b) => {
      const cmp = a.nome.localeCompare(b.nome, 'pt-BR');
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });

    return Promise.resolve({
      itens: ordenados.slice(0, limit),
      total: ordenados.length,
    });
  }

  update(produto: Produto): Promise<Produto> {
    const i = this.produtos.findIndex((p) => p.id === produto.id);
    if (i === -1) {
      return Promise.reject(
        new Error(`Produto com ID ${produto.id} não encontrado`),
      );
    }
    this.produtos[i] = produto;
    return Promise.resolve(produto);
  }

  delete(id: string): Promise<void> {
    const i = this.produtos.findIndex((p) => p.id === id);
    if (i !== -1) this.produtos.splice(i, 1);
    return Promise.resolve();
  }

  registrarLog(log: ProdutoAuditLog): Promise<void> {
    this.logsAuditoria.push(log);
    return Promise.resolve();
  }

  listarLogs(): Promise<ProdutoAuditLog[]> {
    return Promise.resolve([...this.logsAuditoria]);
  }
}

@Injectable()
export class FakeEstoqueRepository {
  private readonly saldos = new Map<string, ItemEstoque>();
  private readonly lotes = new Map<string, Map<string, ItemEstoqueLote>>();
  private readonly movimentacoes: MovimentacaoEstoque[] = [];
  private sequencial = 0;

  constructor(
    @Optional()
    @Inject(ProdutoRepository)
    private readonly fakeProdutoRepo?: FakeProdutoRepository,
  ) {}

  proximoCodigoMovimentacao(): Promise<string> {
    this.sequencial += 1;
    return Promise.resolve(`MOV-${String(this.sequencial).padStart(3, '0')}`);
  }

  inicializarSaldo(
    produtoId: string,
    dataReferencia = new Date(),
  ): Promise<ItemEstoque> {
    const ex = this.saldos.get(produtoId);
    if (ex) return Promise.resolve(ex);
    const novo = new ItemEstoque({
      produtoId,
      quantidadeAtual: 0,
      atualizadoEm: dataReferencia,
    });
    this.saldos.set(produtoId, novo);
    return Promise.resolve(novo);
  }

  obterSaldoPorProdutoId(produtoId: string): Promise<ItemEstoque | undefined> {
    return Promise.resolve(this.saldos.get(produtoId));
  }

  obterSaldosPorProdutoIds(
    produtoIds: string[],
  ): Promise<Map<string, number>> {
    const resultado = new Map<string, number>();
    for (const produtoId of produtoIds) {
      const saldo = this.saldos.get(produtoId);
      if (saldo) {
        resultado.set(produtoId, saldo.quantidadeAtual);
      }
    }
    return Promise.resolve(resultado);
  }

  obterSaldoLote(produtoId: string, chaveLote: string): Promise<number> {
    const lotesProduto = this.lotes.get(produtoId);
    const loteEncontrado = lotesProduto?.get(chaveLote);
    if (loteEncontrado) {
      return Promise.resolve(loteEncontrado.quantidadeAtual);
    }

    if (chaveLote === '' && (!lotesProduto || lotesProduto.size === 0)) {
      return Promise.resolve(this.saldos.get(produtoId)?.quantidadeAtual ?? 0);
    }

    return Promise.resolve(0);
  }

  listarLotesPorProdutoIds(
    produtoIds: string[],
  ): Promise<Map<string, ItemEstoqueLote[]>> {
    const resultado = new Map<string, ItemEstoqueLote[]>();
    for (const produtoId of produtoIds) {
      const lotesProduto = this.lotes.get(produtoId);
      if (!lotesProduto) continue;
      const positivos = [...lotesProduto.values()]
        .filter((l) => l.quantidadeAtual > 0)
        .sort(ordenarLotesEstoque);
      if (positivos.length > 0) {
        resultado.set(produtoId, positivos);
      }
    }
    return Promise.resolve(resultado);
  }

  async executarMovimentacaoAtomica(
    params: ExecutarMovimentacaoAtomicaParams,
  ): Promise<MovimentacaoEstoque> {
    const itemEstoque = await this.inicializarSaldo(
      params.produto.id,
      params.criadoEm,
    );
    const saldoAnterior = itemEstoque.quantidadeAtual;

    let lotesProduto = this.lotes.get(params.produto.id);
    if (!lotesProduto) {
      lotesProduto = new Map<string, ItemEstoqueLote>();
      this.lotes.set(params.produto.id, lotesProduto);
    }

    if (lotesProduto.size === 0 && saldoAnterior > 0) {
      lotesProduto.set(
        '',
        new ItemEstoqueLote({
          produtoId: params.produto.id,
          lote: null,
          quantidadeAtual: saldoAnterior,
          atualizadoEm: itemEstoque.atualizadoEm,
        }),
      );
    }

    const chaveLote = normalizarChaveLote(params.lote);
    const loteAtual = lotesProduto.get(chaveLote);
    const saldoLoteAnterior = loteAtual ? loteAtual.quantidadeAtual : 0;
    const saldoLotePosterior = arredondarQuantidade(
      saldoLoteAnterior + params.delta,
    );

    if (saldoLotePosterior < 0) {
      throw new BadRequestException(
        criarErroSaldoInsuficienteLote({
          tipo: params.tipo,
          quantidade: params.quantidade,
          saldoDisponivel: saldoLoteAnterior,
          unidadeMedida: params.produto.unidadeMedida,
          lote: params.lote,
        }),
      );
    }

    const saldoPosterior = arredondarQuantidade(saldoAnterior + params.delta);

    lotesProduto.set(
      chaveLote,
      new ItemEstoqueLote({
        produtoId: params.produto.id,
        lote: params.lote,
        quantidadeAtual: saldoLotePosterior,
        atualizadoEm: params.criadoEm,
      }),
    );

    await this.atualizarSaldo(
      params.produto.id,
      saldoPosterior,
      params.criadoEm,
    );

    const codigo = await this.proximoCodigoMovimentacao();
    const movimentacao = new MovimentacaoEstoque({
      id: params.id,
      codigo,
      produtoId: params.produto.id,
      produtoCodigo: params.produto.codigo,
      produtoNome: params.produto.nome,
      unidadeMedida: params.produto.unidadeMedida,
      tipo: params.tipo,
      motivo: params.motivo,
      tipoAjuste: params.tipoAjuste,
      quantidade: params.quantidade,
      saldoAnterior,
      saldoPosterior,
      lote: params.lote,
      saldoLoteAnterior,
      saldoLotePosterior,
      data: params.data,
      usuarioResponsavelId: params.usuarioResponsavelId,
      usuarioResponsavelNome: params.usuarioResponsavelNome,
      observacao: params.observacao,
      justificativa: params.justificativa,
      movimentacaoOrigemId: params.movimentacaoOrigemId,
      criadoEm: params.criadoEm,
    });

    return this.registrarMovimentacao(movimentacao);
  }

  async consultarEstoquePaginado(
    filtros: ConsultarEstoquePaginadoFiltros,
  ): Promise<ConsultarEstoquePaginadoResultado> {
    const { limit, skip } = normalizarPaginacao({
      page: filtros.page,
      limit: filtros.limit,
    });
    const todosProdutos = (await this.fakeProdutoRepo?.findAll()) ?? [];

    const ordenados = [...todosProdutos].sort((a, b) => {
      const cmp = a.nome.localeCompare(b.nome, 'pt-BR');
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });

    let totalEstoqueBaixo = 0;
    for (const p of ordenados) {
      const qtd = this.saldos.get(p.id)?.quantidadeAtual ?? 0;
      const status = SaldoEstoqueResponseDto.calcularStatusEstoque(
        qtd,
        p.limiteMinimoEstoque,
      );
      if (
        p.situacao === SituacaoProduto.ATIVO &&
        status !== StatusNivelEstoque.EM_ESTOQUE
      ) {
        totalEstoqueBaixo += 1;
      }
    }

    const termo = filtros.termo?.trim().toLowerCase();
    const filtrados = ordenados.filter((p) => {
      if (
        termo &&
        !p.nome.toLowerCase().includes(termo) &&
        !p.codigo.toLowerCase().includes(termo)
      ) {
        return false;
      }
      if (filtros.apenasEstoqueBaixo) {
        const qtd = this.saldos.get(p.id)?.quantidadeAtual ?? 0;
        const status = SaldoEstoqueResponseDto.calcularStatusEstoque(
          qtd,
          p.limiteMinimoEstoque,
        );
        if (status === StatusNivelEstoque.EM_ESTOQUE) {
          return false;
        }
      }
      return true;
    });

    const paginaProdutos = filtrados.slice(skip, skip + limit);
    const lotesMap = await this.listarLotesPorProdutoIds(
      paginaProdutos.map((p) => p.id),
    );

    const itens = paginaProdutos.map((p) =>
      SaldoEstoqueResponseDto.fromModel(
        p,
        this.saldos.get(p.id),
        lotesMap.get(p.id) ?? [],
      ),
    );

    return {
      itens,
      total: filtrados.length,
      totalEstoqueBaixo,
    };
  }

  async listarOpcoesProdutos(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<SeletorResultado<OpcaoProdutoEstoqueDto>> {
    const { busca, limit } = normalizarBuscaSeletor(filtros);
    const termo = busca?.toLowerCase();
    const todosProdutos = (await this.fakeProdutoRepo?.findAll()) ?? [];

    const filtrados = termo
      ? todosProdutos.filter(
          (p) =>
            p.nome.toLowerCase().includes(termo) ||
            p.codigo.toLowerCase().includes(termo),
        )
      : todosProdutos;

    const ordenados = [...filtrados].sort((a, b) => {
      const cmp = a.nome.localeCompare(b.nome, 'pt-BR');
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });

    const limitados = ordenados.slice(0, limit);
    const saldosMap = await this.obterSaldosPorProdutoIds(
      limitados.map((p) => p.id),
    );

    const itens = limitados.map((p) => {
      const dto = new OpcaoProdutoEstoqueDto();
      dto.produtoId = p.id;
      dto.codigo = p.codigo;
      dto.nome = p.nome;
      dto.unidadeMedida = p.unidadeMedida;
      dto.situacao = p.situacao;
      dto.quantidadeAtual = saldosMap.get(p.id) ?? 0;
      return dto;
    });

    return {
      itens,
      total: ordenados.length,
      limit,
    };
  }

  atualizarSaldo(
    produtoId: string,
    novaQuantidade: number,
    atualizadoEm = new Date(),
  ): Promise<ItemEstoque> {
    const item = new ItemEstoque({
      produtoId,
      quantidadeAtual: novaQuantidade,
      atualizadoEm,
    });
    this.saldos.set(produtoId, item);
    return Promise.resolve(item);
  }

  removerSaldoProduto(produtoId: string): Promise<void> {
    this.lotes.delete(produtoId);
    this.saldos.delete(produtoId);
    return Promise.resolve();
  }

  registrarMovimentacao(
    movimentacao: MovimentacaoEstoque,
  ): Promise<MovimentacaoEstoque> {
    this.movimentacoes.push(movimentacao);
    return Promise.resolve(movimentacao);
  }

  findMovimentacaoById(id: string): Promise<MovimentacaoEstoque | undefined> {
    return Promise.resolve(this.movimentacoes.find((m) => m.id === id));
  }

  possuiMovimentacoes(produtoId: string): Promise<boolean> {
    return Promise.resolve(
      this.movimentacoes.some((m) => m.produtoId === produtoId),
    );
  }

  listarMovimentacoes(
    filtros?: HistoricoMovimentacaoFiltroDto,
  ): Promise<MovimentacaoEstoque[]> {
    const loteFiltro = filtros?.lote?.trim().toLowerCase();
    const filtradas = this.movimentacoes.filter((mov) => {
      if (filtros?.produtoId && mov.produtoId !== filtros.produtoId)
        return false;
      if (filtros?.produto?.trim()) {
        const t = filtros.produto.trim().toLowerCase();
        if (
          !mov.produtoNome.toLowerCase().includes(t) &&
          !mov.produtoCodigo.toLowerCase().includes(t)
        ) {
          return false;
        }
      }
      if (filtros?.tipo && mov.tipo !== filtros.tipo) return false;
      if (loteFiltro && !(mov.lote ?? '').toLowerCase().includes(loteFiltro)) {
        return false;
      }
      if (filtros?.periodoInicial) {
        const d = new Date(filtros.periodoInicial);
        if (!isNaN(d.getTime()) && mov.data < d) return false;
      }
      if (filtros?.periodoFinal) {
        const d = new Date(filtros.periodoFinal);
        if (!isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          if (mov.data > d) return false;
        }
      }
      return true;
    });
    filtradas.sort((a, b) => {
      const diff = b.data.getTime() - a.data.getTime();
      if (diff !== 0) return diff;
      const diffCriado = b.criadoEm.getTime() - a.criadoEm.getTime();
      return diffCriado !== 0 ? diffCriado : b.id.localeCompare(a.id);
    });
    return Promise.resolve(filtradas);
  }

  async listarMovimentacoesPaginado(
    filtros?: HistoricoMovimentacaoFiltroDto,
  ): Promise<{ itens: MovimentacaoEstoque[]; total: number }> {
    const { limit, skip } = normalizarPaginacao(filtros);
    const ordenadas = await this.listarMovimentacoes(filtros);
    return {
      itens: ordenadas.slice(skip, skip + limit),
      total: ordenadas.length,
    };
  }
}

export class FakeCalculoMateriaisRepository {
  private readonly calculos: CalculoMateriais[] = [];

  create(calculo: CalculoMateriais): Promise<CalculoMateriais> {
    this.calculos.push(calculo);
    return Promise.resolve(calculo);
  }

  update(calculo: CalculoMateriais): Promise<CalculoMateriais> {
    const i = this.calculos.findIndex((c) => c.id === calculo.id);
    if (i === -1) {
      return Promise.reject(
        new Error(`Cálculo de materiais '${calculo.id}' não encontrado`),
      );
    }
    this.calculos[i] = calculo;
    return Promise.resolve(calculo);
  }

  findById(id: string): Promise<CalculoMateriais | undefined> {
    return Promise.resolve(this.calculos.find((c) => c.id === id));
  }

  findAll(): Promise<CalculoMateriais[]> {
    return Promise.resolve(
      [...this.calculos].sort(
        (a, b) => b.dataCalculo.getTime() - a.dataCalculo.getTime(),
      ),
    );
  }

  buscarParaSeletor(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<{ itens: CalculoMateriais[]; total: number }> {
    const { busca, limit } = normalizarBuscaSeletor(filtros);
    const termo = busca?.toLowerCase();

    const filtrados = termo
      ? this.calculos.filter(
          (c) =>
            (c.nome ?? '').toLowerCase().includes(termo) ||
            c.tipoAcabamento.toLowerCase().includes(termo) ||
            c.descricaoAmbientes.toLowerCase().includes(termo) ||
            c.tipoServico.toLowerCase().includes(termo),
        )
      : [...this.calculos];

    const ordenados = [...filtrados].sort((a, b) => {
      const diff = b.dataCalculo.getTime() - a.dataCalculo.getTime();
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });

    return Promise.resolve({
      itens: ordenados.slice(0, limit),
      total: ordenados.length,
    });
  }
}

export class FakeOrcamentoRepository {
  private readonly orcamentos: Orcamento[] = [];
  private sequencialNumero = 1000;

  proximoNumero(): Promise<number> {
    this.sequencialNumero += 1;
    return Promise.resolve(this.sequencialNumero);
  }

  create(orcamento: Orcamento): Promise<Orcamento> {
    this.orcamentos.push(orcamento);
    return Promise.resolve(orcamento);
  }

  findAll(): Promise<Orcamento[]> {
    return Promise.resolve([...this.orcamentos]);
  }

  findById(id: string): Promise<Orcamento | undefined> {
    return Promise.resolve(this.orcamentos.find((o) => o.id === id));
  }

  findByNumero(numero: number): Promise<Orcamento | undefined> {
    return Promise.resolve(this.orcamentos.find((o) => o.numero === numero));
  }

  search(filtros?: OrcamentoFiltroDto): Promise<Orcamento[]> {
    if (!filtros) return this.findAll();
    return Promise.resolve(
      this.orcamentos.filter((o) => {
        if (filtros.numero !== undefined && o.numero !== filtros.numero)
          return false;
        if (
          filtros.cliente?.trim() &&
          !o.cliente.nome
            .toLowerCase()
            .includes(filtros.cliente.trim().toLowerCase())
        ) {
          return false;
        }
        if (filtros.situacao && o.situacao !== filtros.situacao) return false;
        if (filtros.periodoInicial) {
          const di = new Date(filtros.periodoInicial);
          const ref = o.dataEmissao ?? o.criadoEm;
          if (ref < di) return false;
        }
        if (filtros.periodoFinal) {
          const df = new Date(filtros.periodoFinal);
          df.setHours(23, 59, 59, 999);
          const ref = o.dataEmissao ?? o.criadoEm;
          if (ref > df) return false;
        }
        return true;
      }),
    );
  }

  async searchPaginado(
    filtros?: OrcamentoFiltroDto,
  ): Promise<{ itens: Orcamento[]; total: number }> {
    const { limit, skip } = normalizarPaginacao(filtros);
    const filtrados = await this.search(filtros);
    const ordenados = [...filtrados].sort((a, b) => {
      const diff = b.numero - a.numero;
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });
    return {
      itens: ordenados.slice(skip, skip + limit),
      total: ordenados.length,
    };
  }

  buscarAprovadosParaAgendamento(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<{ itens: Orcamento[]; total: number }> {
    const { busca, limit } = normalizarBuscaSeletor(filtros);
    const termo = busca?.toLowerCase();
    const termoNumero = busca
      ? busca
          .replace(/^#?(?:orc-)?/i, '')
          .trim()
          .toLowerCase()
      : '';
    const alvoNumero = termoNumero.length > 0 ? termoNumero : termo;

    const filtrados = this.orcamentos.filter((o) => {
      if (o.situacao !== SituacaoOrcamento.APROVADO || o.possuiAgendamento) {
        return false;
      }
      if (!termo) {
        return true;
      }
      return (
        o.cliente.nome.toLowerCase().includes(termo) ||
        String(o.numero).toLowerCase().includes(alvoNumero!) ||
        o.tipoServico.toLowerCase().includes(termo) ||
        o.cliente.enderecoObra.toLowerCase().includes(termo)
      );
    });

    const ordenados = [...filtrados].sort((a, b) => {
      const diff = b.numero - a.numero;
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });

    return Promise.resolve({
      itens: ordenados.slice(0, limit),
      total: ordenados.length,
    });
  }

  update(orcamento: Orcamento): Promise<Orcamento> {
    const i = this.orcamentos.findIndex((o) => o.id === orcamento.id);
    if (i === -1) {
      return Promise.reject(
        new Error(`Orçamento com ID ${orcamento.id} não encontrado`),
      );
    }
    this.orcamentos[i] = orcamento;
    return Promise.resolve(orcamento);
  }

  delete(id: string): Promise<void> {
    const i = this.orcamentos.findIndex((o) => o.id === id);
    if (i !== -1) this.orcamentos.splice(i, 1);
    return Promise.resolve();
  }
}

export class FakeAgendamentoRepository {
  private readonly agendamentos: Agendamento[] = [];

  create(agendamento: Agendamento): Promise<Agendamento> {
    this.agendamentos.push(agendamento);
    return Promise.resolve(agendamento);
  }

  findAll(): Promise<Agendamento[]> {
    return Promise.resolve([...this.agendamentos]);
  }

  findById(id: string): Promise<Agendamento | undefined> {
    return Promise.resolve(this.agendamentos.find((a) => a.id === id));
  }

  findByOrcamentoId(orcamentoId: string): Promise<Agendamento | undefined> {
    return Promise.resolve(
      this.agendamentos.find((a) => a.orcamentoId === orcamentoId),
    );
  }

  search(filtros?: AgendamentoFiltroDto): Promise<Agendamento[]> {
    if (!filtros) return this.findAll();
    return Promise.resolve(
      this.agendamentos.filter((item) => {
        if (
          filtros.cliente?.trim() &&
          !item.clienteNome
            .toLowerCase()
            .includes(filtros.cliente.trim().toLowerCase())
        ) {
          return false;
        }
        if (filtros.situacao && item.situacao !== filtros.situacao)
          return false;
        if (filtros.data) {
          const dataFiltroStr = filtros.data.split('T')[0];
          const dataItemStr = item.dataInicio.toISOString().split('T')[0];
          if (dataItemStr !== dataFiltroStr) return false;
        }
        if (filtros.dataInicio) {
          if (item.dataInicio < new Date(filtros.dataInicio)) return false;
        }
        if (filtros.dataFim) {
          const fim = new Date(filtros.dataFim);
          fim.setHours(23, 59, 59, 999);
          if (item.dataInicio > fim) return false;
        }
        return true;
      }),
    );
  }

  async searchPaginado(
    filtros?: AgendamentoFiltroDto,
  ): Promise<{ itens: Agendamento[]; total: number }> {
    const { limit, skip } = normalizarPaginacao(filtros);
    const filtrados = await this.search(filtros);
    const ordenados = [...filtrados].sort((a, b) => {
      const diff = a.dataInicio.getTime() - b.dataInicio.getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });
    return {
      itens: ordenados.slice(skip, skip + limit),
      total: ordenados.length,
    };
  }

  update(agendamento: Agendamento): Promise<Agendamento> {
    const i = this.agendamentos.findIndex((a) => a.id === agendamento.id);
    if (i === -1) {
      return Promise.reject(
        new Error(`Agendamento com ID ${agendamento.id} não encontrado`),
      );
    }
    this.agendamentos[i] = agendamento;
    return Promise.resolve(agendamento);
  }

  delete(id: string): Promise<void> {
    const i = this.agendamentos.findIndex((a) => a.id === id);
    if (i !== -1) this.agendamentos.splice(i, 1);
    return Promise.resolve();
  }
}
