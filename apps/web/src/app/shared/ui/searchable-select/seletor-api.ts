import { HttpParams } from '@angular/common/http';

export const SELETOR_LIMITE_PADRAO = 20;

export interface SeletorRespostaDto<T> {
  itens: T[];
  total: number;
  limit: number;
}

export interface SeletorQuery {
  busca?: string;
  limit?: number;
}

/** Aplica parametros padronizados de busca e limite para endpoints seletores. */
export function aplicarParamsSeletor(
  params: HttpParams,
  query?: SeletorQuery,
): HttpParams {
  let atualizado = params;
  const busca = query?.busca?.trim();
  if (busca) {
    atualizado = atualizado.set('busca', busca);
  }
  const limit = query?.limit ?? SELETOR_LIMITE_PADRAO;
  atualizado = atualizado.set('limit', String(limit));
  return atualizado;
}
