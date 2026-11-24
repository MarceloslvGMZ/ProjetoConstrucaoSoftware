import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../core/api-base-url';

export interface OrcamentoRecenteDto {
  id: string;
  numero: number;
  clienteNome: string;
  valorTotal: number;
  situacao: string;
  criadoEm: string;
}

export interface IndicadoresDto {
  periodoInicio: string;
  periodoFim: string;
  orcamentosNoMes: number;
  faturamentoPrevisto: number;
  produtosCadastrados: number;
  produtosEstoqueBaixo: number;
  servicosAgendadosNoPeriodo: number;
  orcamentosRecentes: OrcamentoRecenteDto[];
}

@Injectable({ providedIn: 'root' })
export class IndicadoresApi {
  private readonly http = inject(HttpClient);

  obter(): Observable<IndicadoresDto> {
    return this.http.get<IndicadoresDto>(apiUrl('/indicadores'));
  }
}
