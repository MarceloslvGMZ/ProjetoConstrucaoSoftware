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

export type SituacaoOrcamento =
  | 'Rascunho'
  | 'Emitido'
  | 'Aprovado'
  | 'Reprovado'
  | 'Cancelado';

export interface ClienteOrcamentoDto {
  nome: string;
  telefone?: string;
  enderecoObra: string;
  cpfCnpj?: string;
}

export interface ItemOrcamentoDto {
  descricao: string;
  quantidade: number;
  unidade: string;
  valorUnitario?: number;
  valorTotal?: number;
}

export interface OrcamentoDto {
  id: string;
  numero: number;
  calculoMateriaisId: string;
  cliente: ClienteOrcamentoDto;
  tipoServico: string;
  descricaoObra: string;
  itens: ItemOrcamentoDto[];
  valorMateriais: number;
  valorMaoDeObra: number;
  valorDesconto: number;
  valorTotal: number;
  validadeDias: number;
  dataValidade: string | null;
  situacao: SituacaoOrcamento;
  possuiAgendamento: boolean;
  dataEmissao: string | null;
  criadoPorNome: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface OrcamentosListaDto extends PaginacaoMetaDto {
  orcamentos: OrcamentoDto[];
}

@Injectable({ providedIn: 'root' })
export class OrcamentosApi {
  private readonly http = inject(HttpClient);

  listar(f: {
    numero?: number;
    cliente?: string;
    periodoInicial?: string;
    periodoFinal?: string;
    situacao?: SituacaoOrcamento;
    page?: number;
    limit?: number;
  }): Observable<OrcamentosListaDto> {
    let params = new HttpParams();
    if (f.numero !== undefined && f.numero !== null)
      params = params.set('numero', String(f.numero));
    if (f.cliente?.trim()) params = params.set('cliente', f.cliente.trim());
    if (f.periodoInicial) params = params.set('periodoInicial', f.periodoInicial);
    if (f.periodoFinal) params = params.set('periodoFinal', f.periodoFinal);
    if (f.situacao) params = params.set('situacao', f.situacao);
    params = aplicarParamsPaginacao(params, f);
    return this.http.get<OrcamentosListaDto>(apiUrl('/orcamentos'), { params });
  }

  aprovados(
    opts: SeletorQuery = {},
  ): Observable<SeletorRespostaDto<OrcamentoDto>> {
    const params = aplicarParamsSeletor(new HttpParams(), opts);
    return this.http.get<SeletorRespostaDto<OrcamentoDto>>(
      apiUrl('/orcamentos/aprovados-para-agendamento'),
      { params },
    );
  }

  buscar(id: string): Observable<OrcamentoDto> {
    return this.http.get<OrcamentoDto>(apiUrl(`/orcamentos/${id}`));
  }

  criar(body: {
    calculoMateriaisId: string;
    cliente: ClienteOrcamentoDto;
    valorMaoDeObra: number;
    valorDesconto?: number;
    validadeDias?: number;
    emitirImediatamente?: boolean;
  }): Observable<OrcamentoDto> {
    return this.http.post<OrcamentoDto>(apiUrl('/orcamentos'), body);
  }

  atualizar(
    id: string,
    body: {
      calculoMateriaisId?: string;
      cliente?: ClienteOrcamentoDto;
      valorMaoDeObra?: number;
      valorDesconto?: number;
      validadeDias?: number;
      situacao?: SituacaoOrcamento;
    },
  ): Observable<OrcamentoDto> {
    return this.http.patch<OrcamentoDto>(apiUrl(`/orcamentos/${id}`), body);
  }

  emitir(id: string) {
    return this.http.post<OrcamentoDto>(apiUrl(`/orcamentos/${id}/emitir`), {});
  }
  aprovar(id: string) {
    return this.http.post<OrcamentoDto>(apiUrl(`/orcamentos/${id}/aprovar`), {});
  }
  reprovar(id: string, motivo?: string) {
    return this.http.post<OrcamentoDto>(apiUrl(`/orcamentos/${id}/reprovar`), {
      motivo,
    });
  }
  cancelar(id: string) {
    return this.http.post<OrcamentoDto>(apiUrl(`/orcamentos/${id}/cancelar`), {});
  }
  excluir(id: string) {
    return this.http.delete<void>(apiUrl(`/orcamentos/${id}`));
  }
}
