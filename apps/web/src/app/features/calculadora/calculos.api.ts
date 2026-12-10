import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../core/api-base-url';
import {
  SeletorQuery,
  SeletorRespostaDto,
  aplicarParamsSeletor,
} from '../../shared/ui/searchable-select/seletor-api';

export interface OpcoesCalculadoraDto {
  tiposAcabamento: string[];
  margensPerdaPercentual: number[];
  valorInstalacaoPorM2: number;
}

export interface ComodoDto {
  nome: string;
  larguraM: number;
  comprimentoM: number;
  areaM2: number;
  dimensoesInferidas: boolean;
}

export interface ItemCalculoDto {
  produtoId: string;
  produtoCodigo: string;
  descricao: string;
  papelCalculo: string;
  quantidade: number;
  unidade: string;
  valorUnitarioEstimado: number;
  valorTotal: number;
}

export interface CalculoDto {
  id: string;
  nome: string | null;
  origem: string;
  tipoAcabamento: string;
  avisoAcabamento?: string | null;
  margemPerdaPercentual: number;
  comodos: ComodoDto[];
  quantidadeComodos: number;
  areaTotalM2: number;
  perimetroTotalM: number;
  textoLivreOriginal: string | null;
  itens: ItemCalculoDto[];
  valorMateriais: number;
  valorInstalacaoEstimada: number;
  valorEstimadoTotal: number;
  tipoServico: string;
  descricaoAmbientes: string;
  dataCalculo: string;
}

@Injectable({ providedIn: 'root' })
export class CalculosApi {
  private readonly http = inject(HttpClient);

  opcoes(): Observable<OpcoesCalculadoraDto> {
    return this.http.get<OpcoesCalculadoraDto>(apiUrl('/calculos-materiais/opcoes'));
  }

  listar(opts: SeletorQuery = {}): Observable<SeletorRespostaDto<CalculoDto>> {
    const params = aplicarParamsSeletor(new HttpParams(), opts);
    return this.http.get<SeletorRespostaDto<CalculoDto>>(
      apiUrl('/calculos-materiais'),
      { params },
    );
  }

  buscar(id: string): Observable<CalculoDto> {
    return this.http.get<CalculoDto>(apiUrl(`/calculos-materiais/${id}`));
  }

  manual(body: {
    larguraM: number;
    comprimentoM: number;
    tipoAcabamento: string;
    margemPerdaPercentual: number;
    nomeAmbiente?: string;
    nome?: string;
  }): Observable<CalculoDto> {
    return this.http.post<CalculoDto>(apiUrl('/calculos-materiais/manual'), body);
  }

  interpretar(body: {
    textoLivre: string;
    tipoAcabamento?: string;
    margemPerdaPercentual?: number;
    nome?: string;
  }): Observable<CalculoDto> {
    return this.http.post<CalculoDto>(
      apiUrl('/calculos-materiais/ia/interpretar'),
      body,
    );
  }

  recalcular(
    id: string,
    body: {
      tipoAcabamento?: string;
      margemPerdaPercentual?: number;
      nome?: string;
    },
  ): Observable<CalculoDto> {
    return this.http.patch<CalculoDto>(
      apiUrl(`/calculos-materiais/${id}/recalcular`),
      body,
    );
  }
}
