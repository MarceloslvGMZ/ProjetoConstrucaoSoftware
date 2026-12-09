import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../core/api-base-url';
import { FuncaoUsuario, SituacaoUsuario } from '../../core/auth/auth.models';
import {
  PaginacaoMetaDto,
  aplicarParamsPaginacao,
} from '../../shared/ui/pagination/paginacao-api';

export interface UsuarioDto {
  id: string;
  nome: string;
  email: string;
  funcao: FuncaoUsuario;
  situacao: SituacaoUsuario;
  criadoEm: string;
  atualizadoEm: string;
}

export interface UsuariosListaDto extends PaginacaoMetaDto {
  usuarios: UsuarioDto[];
}

export interface CreateUsuarioPayload {
  nome: string;
  email: string;
  senha: string;
  funcao: FuncaoUsuario;
}

export interface UpdateUsuarioPayload {
  nome: string;
  novaSenha?: string;
  funcao: FuncaoUsuario;
  situacao: SituacaoUsuario;
}

@Injectable({ providedIn: 'root' })
export class UsuariosApi {
  private readonly http = inject(HttpClient);

  listar(
    filtroOuOpts?: string | { filtro?: string; page?: number; limit?: number },
  ): Observable<UsuariosListaDto> {
    const opts =
      typeof filtroOuOpts === 'string'
        ? { filtro: filtroOuOpts }
        : (filtroOuOpts ?? {});
    let params = new HttpParams();
    if (opts.filtro?.trim()) {
      params = params.set('filtro', opts.filtro.trim());
    }
    params = aplicarParamsPaginacao(params, opts);
    return this.http.get<UsuariosListaDto>(apiUrl('/usuarios'), { params });
  }

  criar(payload: CreateUsuarioPayload): Observable<UsuarioDto> {
    return this.http.post<UsuarioDto>(apiUrl('/usuarios'), payload);
  }

  atualizar(id: string, payload: UpdateUsuarioPayload): Observable<UsuarioDto> {
    return this.http.patch<UsuarioDto>(apiUrl(`/usuarios/${id}`), payload);
  }
}
