import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../core/api-base-url';

export interface SaldoEstoqueDto {
  produtoId: string;
  codigo: string;
  nome: string;
  categoria: string;
  unidadeMedida: string;
  situacao: string;
  quantidadeAtual: number;
  statusEstoque: string;
  abaixoNivelRecomendado: boolean;
  atualizadoEm: string;
}

export interface EstoqueListaDto {
  total: number;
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
  data: string;
  observacao: string | null;
  justificativa: string | null;
  usuarioResponsavelNome: string;
}

export interface MovimentacoesListaDto {
  total: number;
  movimentacoes: MovimentacaoDto[];
}

@Injectable({ providedIn: 'root' })
export class EstoqueApi {
  private readonly http = inject(HttpClient);

  listar(opts: { nome?: string; estoqueBaixo?: boolean }): Observable<EstoqueListaDto> {
    let params = new HttpParams();
    if (opts.nome?.trim()) params = params.set('nome', opts.nome.trim());
    if (opts.estoqueBaixo) params = params.set('estoqueBaixo', 'true');
    return this.http.get<EstoqueListaDto>(apiUrl('/estoque'), { params });
  }

  movimentacoes(opts: {
    produtoId?: string;
    tipo?: string;
    periodoInicial?: string;
    periodoFinal?: string;
  }): Observable<MovimentacoesListaDto> {
    let params = new HttpParams();
    if (opts.produtoId) params = params.set('produtoId', opts.produtoId);
    if (opts.tipo) params = params.set('tipo', opts.tipo);
    if (opts.periodoInicial) params = params.set('periodoInicial', opts.periodoInicial);
    if (opts.periodoFinal) params = params.set('periodoFinal', opts.periodoFinal);
    return this.http.get<MovimentacoesListaDto>(apiUrl('/estoque/movimentacoes'), {
      params,
    });
  }

  entrada(body: {
    produtoId: string;
    quantidade: number;
    motivo: string;
    data?: string;
    observacao?: string;
  }) {
    return this.http.post(apiUrl('/estoque/entradas'), body);
  }

  saida(body: {
    produtoId: string;
    quantidade: number;
    motivo: string;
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
    data?: string;
    observacao?: string;
  }) {
    return this.http.post(apiUrl('/estoque/ajustes'), body);
  }
}
