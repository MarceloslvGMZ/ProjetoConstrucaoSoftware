/**
 * Doubles em memória só para unit tests (sem TypeORM / sem banco).
 * Produção usa os repositories TypeORM em src/repositories.
 */
import { AgendamentoFiltroDto } from '../../src/models/agenda/agendamento-filtro.dto';
import { Agendamento } from '../../src/models/agenda/agendamento.model';
import { CalculoMateriais } from '../../src/models/calculo-materiais/calculo-materiais.model';
import { normalizarPaginacao } from '../../src/models/common/paginacao-query.dto';
import {
  ItemEstoque,
  MovimentacaoEstoque,
} from '../../src/models/estoque/estoque.model';
import { HistoricoMovimentacaoFiltroDto } from '../../src/models/estoque/historico-movimentacao-filtro.dto';
import { OrcamentoFiltroDto } from '../../src/models/orcamento/orcamento-filtro.dto';
import { Orcamento } from '../../src/models/orcamento/orcamento.model';
import { ProdutoFiltroDto } from '../../src/models/produto/produto-filtro.dto';
import {
  Produto,
  ProdutoAuditLog,
} from '../../src/models/produto/produto.model';
import { UsuarioFiltroDto } from '../../src/models/usuario/usuario-filtro.dto';
import { Usuario } from '../../src/models/usuario/usuario.model';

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

export class FakeEstoqueRepository {
  private readonly saldos = new Map<string, ItemEstoque>();
  private readonly movimentacoes: MovimentacaoEstoque[] = [];
  private sequencial = 0;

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
      return diff !== 0 ? diff : b.criadoEm.getTime() - a.criadoEm.getTime();
    });
    return Promise.resolve(filtradas);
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
