export type FuncaoUsuario = 'Administrador' | 'Vendas' | 'Instalacao';

export type SituacaoUsuario = 'Ativo' | 'Inativo';

export interface LoginRequest {
  email: string;
  senha: string;
  lembrarAcesso?: boolean;
}

export interface LoginResponse {
  accessToken: string;
  id: string;
  nome: string;
  email: string;
  funcao: FuncaoUsuario;
  situacao: SituacaoUsuario;
}

export interface SessaoUsuario {
  accessToken: string;
  id: string;
  nome: string;
  email: string;
  funcao: FuncaoUsuario;
  situacao: SituacaoUsuario;
}
