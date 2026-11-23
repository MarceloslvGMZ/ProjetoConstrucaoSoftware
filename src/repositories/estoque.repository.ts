import { Injectable } from '@nestjs/common';
import {
  ItemEstoque,
  MovimentacaoEstoque,
} from '../models/estoque/estoque.model';
import { HistoricoMovimentacaoFiltroDto } from '../models/estoque/historico-movimentacao-filtro.dto';

/**
 * Camada de persistência in-memory do Estoque e Histórico de Movimentações (CU04 – Manter Estoque).
 */
@Injectable()
export class EstoqueRepository {
  private readonly saldos = new Map<string, ItemEstoque>();
  private readonly movimentacoes: MovimentacaoEstoque[] = [];
  private sequencialMovimentacao = 0;

  proximoCodigoMovimentacao(): Promise<string> {
    this.sequencialMovimentacao += 1;
    const numeroFormatado = String(this.sequencialMovimentacao).padStart(
      3,
      '0',
    );
    return Promise.resolve(`MOV-${numeroFormatado}`);
  }

  inicializarSaldo(
    produtoId: string,
    dataReferencia = new Date(),
  ): Promise<ItemEstoque> {
    const existente = this.saldos.get(produtoId);
    if (existente) {
      return Promise.resolve(existente);
    }

    const novoItem = new ItemEstoque({
      produtoId,
      quantidadeAtual: 0,
      atualizadoEm: dataReferencia,
    });
    this.saldos.set(produtoId, novoItem);
    return Promise.resolve(novoItem);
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
      if (filtros?.produtoId && mov.produtoId !== filtros.produtoId) {
        return false;
      }

      if (filtros?.produto?.trim()) {
        const termo = filtros.produto.trim().toLowerCase();
        const matchNome = mov.produtoNome.toLowerCase().includes(termo);
        const matchCodigo = mov.produtoCodigo.toLowerCase().includes(termo);
        if (!matchNome && !matchCodigo) {
          return false;
        }
      }

      if (filtros?.tipo && mov.tipo !== filtros.tipo) {
        return false;
      }

      if (filtros?.periodoInicial) {
        const dataInicial = new Date(filtros.periodoInicial);
        if (!isNaN(dataInicial.getTime()) && mov.data < dataInicial) {
          return false;
        }
      }

      if (filtros?.periodoFinal) {
        const dataFinal = new Date(filtros.periodoFinal);
        if (!isNaN(dataFinal.getTime())) {
          dataFinal.setHours(23, 59, 59, 999);
          if (mov.data > dataFinal) {
            return false;
          }
        }
      }

      return true;
    });

    // UC05 – Passo 7: Ordenar da movimentação mais recente para a mais antiga
    filtradas.sort((a, b) => {
      const diffData = b.data.getTime() - a.data.getTime();
      if (diffData !== 0) {
        return diffData;
      }
      return b.criadoEm.getTime() - a.criadoEm.getTime();
    });

    return Promise.resolve(filtradas);
  }
}
