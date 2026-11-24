import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../core/api-base-url';
import { FuncaoUsuario, SituacaoUsuario } from '../../core/auth/auth.models';

export interface UsuarioDto {
  id: string;
  nome: string;
  email: string;
  funcao: FuncaoUsuario;
  situacao: SituacaoUsuario;
  criadoEm: string;
  atualizadoEm: string;
}

export interface UsuariosListaDto {
  total: number;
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

  listar(filtro?: string): Observable<UsuariosListaDto> {
    let params = new HttpParams();
    if (filtro?.trim()) {
      params = params.set('filtro', filtro.trim());
    }
    return this.http.get<UsuariosListaDto>(apiUrl('/usuarios'), { params });
  }

  criar(payload: CreateUsuarioPayload): Observable<UsuarioDto> {
    return this.http.post<UsuarioDto>(apiUrl('/usuarios'), payload);
  }

  atualizar(id: string, payload: UpdateUsuarioPayload): Observable<UsuarioDto> {
    return this.http.patch<UsuarioDto>(apiUrl(`/usuarios/${id}`), payload);
  }
}
