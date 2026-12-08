import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../core/api-base-url';

export type SituacaoProduto = 'Ativo' | 'Inativo';

export type PapelCalculoProduto = 'REGUA' | 'CANTONEIRA' | 'EMENDA' | 'KIT_FIXACAO';

export interface ProdutoDto {
  id: string;
  codigo: string;
  nome: string;
  categoria: string;
  unidadeMedida: string;
  valorUnitario: number;
  coeficienteConsumo: number | null;
  papelCalculo: PapelCalculoProduto | null;
  tipoAcabamento: string | null;
  descricao: string | null;
  situacao: SituacaoProduto;
  saldoEstoque: number;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ProdutosListaDto {
  total: number;
  mensagem?: string;
  produtos: ProdutoDto[];
}

export interface CreateProdutoPayload {
  codigo: string;
  nome: string;
  categoria: string;
  unidadeMedida: string;
  valorUnitario: number;
  coeficienteConsumo?: number | null;
  papelCalculo?: PapelCalculoProduto | null;
  tipoAcabamento?: string | null;
  descricao?: string;
}

export interface UpdateProdutoPayload {
  nome?: string;
  categoria?: string;
  unidadeMedida?: string;
  valorUnitario?: number;
  coeficienteConsumo?: number | null;
  papelCalculo?: PapelCalculoProduto | null;
  tipoAcabamento?: string | null;
  descricao?: string | null;
  situacao?: SituacaoProduto;
}

@Injectable({ providedIn: 'root' })
export class ProdutosApi {
  private readonly http = inject(HttpClient);

  listar(filtros: {
    busca?: string;
    categoria?: string;
    situacao?: SituacaoProduto;
  }): Observable<ProdutosListaDto> {
    let params = new HttpParams();
    if (filtros.busca?.trim()) params = params.set('busca', filtros.busca.trim());
    if (filtros.categoria?.trim())
      params = params.set('categoria', filtros.categoria.trim());
    if (filtros.situacao) params = params.set('situacao', filtros.situacao);
    return this.http.get<ProdutosListaDto>(apiUrl('/produtos'), { params });
  }

  listarAtivos(): Observable<ProdutoDto[]> {
    return this.http.get<ProdutoDto[]>(apiUrl('/produtos/ativos'));
  }

  buscarPorId(id: string): Observable<ProdutoDto> {
    return this.http.get<ProdutoDto>(apiUrl(`/produtos/${id}`));
  }

  criar(payload: CreateProdutoPayload): Observable<ProdutoDto> {
    return this.http.post<ProdutoDto>(apiUrl('/produtos'), payload);
  }

  atualizar(id: string, payload: UpdateProdutoPayload): Observable<ProdutoDto> {
    return this.http.patch<ProdutoDto>(apiUrl(`/produtos/${id}`), payload);
  }

  excluir(id: string): Observable<void> {
    return this.http.delete<void>(apiUrl(`/produtos/${id}`));
  }
}
