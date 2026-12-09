import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../core/api-base-url';
import {
  PaginacaoMetaDto,
  aplicarParamsPaginacao,
} from '../../shared/ui/pagination/paginacao-api';

export type SituacaoAgendamento =
  | 'Agendado'
  | 'Em Andamento'
  | 'Concluido'
  | 'Cancelado';

export interface AgendamentoMaterialResumoDto {
  descricao: string;
  quantidade: number;
  unidade: string;
}

export interface AgendamentoDto {
  id: string;
  orcamentoId: string;
  numeroOrcamento: number;
  clienteNome: string;
  clienteTelefone: string;
  clienteCpfCnpj?: string;
  enderecoObra: string;
  tipoServico: string;
  descricaoServico: string;
  valorAcordado: number;
  materiaisResumo?: AgendamentoMaterialResumoDto[];
  dataInicio: string;
  dataFimPrevisao: string | null;
  situacao: SituacaoAgendamento;
  equipeOuInstalador: string | null;
  criadoEm: string;
}

export interface AgendaListaDto extends PaginacaoMetaDto {
  agendamentos: AgendamentoDto[];
}

@Injectable({ providedIn: 'root' })
export class AgendaApi {
  private readonly http = inject(HttpClient);

  listar(f: {
    data?: string;
    dataInicio?: string;
    dataFim?: string;
    situacao?: SituacaoAgendamento;
    cliente?: string;
    page?: number;
    limit?: number;
  }): Observable<AgendaListaDto> {
    let params = new HttpParams();
    if (f.data) params = params.set('data', f.data);
    if (f.dataInicio) params = params.set('dataInicio', f.dataInicio);
    if (f.dataFim) params = params.set('dataFim', f.dataFim);
    if (f.situacao) params = params.set('situacao', f.situacao);
    if (f.cliente?.trim()) params = params.set('cliente', f.cliente.trim());
    params = aplicarParamsPaginacao(params, f);
    return this.http.get<AgendaListaDto>(apiUrl('/agenda'), { params });
  }

  buscar(id: string): Observable<AgendamentoDto> {
    return this.http.get<AgendamentoDto>(apiUrl(`/agenda/${id}`));
  }

  criar(body: {
    orcamentoId: string;
    dataInicio: string;
    descricaoServico: string;
    dataFimPrevisao?: string;
    equipeOuInstalador?: string;
    clienteTelefone?: string;
    clienteCpfCnpj?: string;
  }): Observable<AgendamentoDto> {
    return this.http.post<AgendamentoDto>(apiUrl('/agenda'), body);
  }

  atualizar(
    id: string,
    body: {
      dataInicio?: string;
      dataFimPrevisao?: string | null;
      descricaoServico?: string;
      situacao?: SituacaoAgendamento;
      equipeOuInstalador?: string;
      clienteNome?: string;
      clienteTelefone?: string;
      clienteCpfCnpj?: string;
      enderecoObra?: string;
      calculoMateriaisId?: string;
    },
  ): Observable<AgendamentoDto> {
    return this.http.patch<AgendamentoDto>(apiUrl(`/agenda/${id}`), body);
  }

  excluir(id: string) {
    return this.http.delete<void>(apiUrl(`/agenda/${id}`));
  }
}
