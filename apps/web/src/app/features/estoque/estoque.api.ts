import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../core/api-base-url';
import {
  PaginacaoMetaDto,
  aplicarParamsPaginacao,
} from '../../shared/ui/pagination/paginacao-api';
import {
  SeletorQuery,
  SeletorRespostaDto,
  aplicarParamsSeletor,
} from '../../shared/ui/searchable-select/seletor-api';

export interface LoteEstoqueDto {
  lote: string | null;
  quantidadeAtual: number;
  atualizadoEm: string;
}

export interface OpcaoProdutoEstoqueDto {
  produtoId: string;
  codigo: string;
  nome: string;
  unidadeMedida: string;
  situacao: string;
  quantidadeAtual: number;
}

export interface SaldoEstoqueDto {
  produtoId: string;
  codigo: string;
  nome: string;
  categoria: string;
  unidadeMedida: string;
  situacao: string;
  quantidadeAtual: number;
  limiteMinimoEstoque: number;
  lotes: LoteEstoqueDto[];
  statusEstoque: string;
  abaixoNivelRecomendado: boolean;
  atualizadoEm: string;
}

export interface EstoqueListaDto extends PaginacaoMetaDto {
  totalEstoqueBaixo: number;
  mensagem?: string;
  itens: SaldoEstoqueDto[];
}

export interface MovimentacaoDto {
  id: string;
  codigo: string;
  produtoId: string;
  produtoCodigo: string;
  produtoNome: string;
  unidadeMedida: string;
  tipo: string;
  motivo: string;
  tipoAjuste: string | null;
  quantidade: number;
  saldoAnterior: number;
  saldoPosterior: number;
  lote: string | null;
  saldoLoteAnterior: number | null;
  saldoLotePosterior: number | null;
  data: string;
  observacao: string | null;
  justificativa: string | null;
  usuarioResponsavelNome: string;
}

export interface MovimentacoesListaDto extends PaginacaoMetaDto {
  mensagem?: string;
  movimentacoes: MovimentacaoDto[];
}

@Injectable({ providedIn: 'root' })
export class EstoqueApi {
  private readonly http = inject(HttpClient);

  listar(
    opts: {
      nome?: string;
      estoqueBaixo?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Observable<EstoqueListaDto> {
    let params = new HttpParams();
    if (opts.nome?.trim()) params = params.set('nome', opts.nome.trim());
    if (opts.estoqueBaixo) params = params.set('estoqueBaixo', 'true');
    params = aplicarParamsPaginacao(params, opts);
    return this.http.get<EstoqueListaDto>(apiUrl('/estoque'), { params });
  }

  listarOpcoesProdutos(
    opts: SeletorQuery = {},
  ): Observable<SeletorRespostaDto<OpcaoProdutoEstoqueDto>> {
    const params = aplicarParamsSeletor(new HttpParams(), opts);
    return this.http.get<SeletorRespostaDto<OpcaoProdutoEstoqueDto>>(
      apiUrl('/estoque/produtos-opcoes'),
      { params },
    );
  }

  buscarSaldo(produtoId: string): Observable<SaldoEstoqueDto> {
    return this.http.get<SaldoEstoqueDto>(apiUrl(`/estoque/${produtoId}`));
  }

  movimentacoes(
    opts: {
      produtoId?: string;
      tipo?: string;
      lote?: string;
      periodoInicial?: string;
      periodoFinal?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Observable<MovimentacoesListaDto> {
    let params = new HttpParams();
    if (opts.produtoId) params = params.set('produtoId', opts.produtoId);
    if (opts.tipo) params = params.set('tipo', opts.tipo);
    if (opts.lote?.trim()) params = params.set('lote', opts.lote.trim());
    if (opts.periodoInicial) {
      params = params.set('periodoInicial', opts.periodoInicial);
    }
    if (opts.periodoFinal) {
      params = params.set('periodoFinal', opts.periodoFinal);
    }
    params = aplicarParamsPaginacao(params, opts);
    return this.http.get<MovimentacoesListaDto>(
      apiUrl('/estoque/movimentacoes'),
      {
        params,
      },
    );
  }

  entrada(body: {
    produtoId: string;
    quantidade: number;
    motivo: string;
    lote?: string;
    data?: string;
    observacao?: string;
  }) {
    return this.http.post(apiUrl('/estoque/entradas'), body);
  }

  saida(body: {
    produtoId: string;
    quantidade: number;
    motivo: string;
    lote?: string;
    data?: string;
    observacao?: string;
  }) {
    return this.http.post(apiUrl('/estoque/saidas'), body);
  }

  ajuste(body: {
    produtoId: string;
    tipoAjuste: string;
    quantidade: number;
    justificativa: string;
    lote?: string;
    movimentacaoOrigemId?: string;
    data?: string;
    observacao?: string;
  }) {
    return this.http.post(apiUrl('/estoque/ajustes'), body);
  }
}
