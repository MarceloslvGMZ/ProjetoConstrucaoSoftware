import { HttpParams } from '@angular/common/http';

export const PAGINA_TAMANHO_PADRAO = 10;

export interface PaginacaoMetaDto {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function aplicarParamsPaginacao(
  params: HttpParams,
  paginacao?: { page?: number; limit?: number },
): HttpParams {
  let atualizado = params;
  if (paginacao?.page !== undefined && paginacao.page !== null) {
    atualizado = atualizado.set('page', String(paginacao.page));
  }
  if (paginacao?.limit !== undefined && paginacao.limit !== null) {
    atualizado = atualizado.set('limit', String(paginacao.limit));
  }
  return atualizado;
}

export function resolverPaginaAposListagem(
  paginaAtual: number,
  qtdItens: number,
  meta: Pick<PaginacaoMetaDto, 'total' | 'totalPages'>,
): number | null {
  if (qtdItens > 0 || paginaAtual <= 1 || meta.total <= 0) {
    return null;
  }
  const paginaSegura = Math.max(1, meta.totalPages || 1);
  return paginaSegura < paginaAtual ? paginaSegura : null;
}
