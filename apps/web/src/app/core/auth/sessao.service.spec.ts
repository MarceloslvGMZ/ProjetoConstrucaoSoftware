import { SessaoService } from './sessao.service';
import { LoginResponse } from './auth.models';

describe('SessaoService', () => {
  const resposta: LoginResponse = {
    accessToken: 'token-teste',
    id: '1',
    nome: 'Admin Teste',
    email: 'admin@forros.com',
    funcao: 'Administrador',
    situacao: 'Ativo',
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('deve persistir em localStorage quando lembrar acesso', () => {
    const service = new SessaoService();
    service.iniciarSessao(resposta, true);

    expect(service.autenticado()).toBe(true);
    expect(localStorage.getItem('art-decor.sessao')).toBeTruthy();
    expect(sessionStorage.getItem('art-decor.sessao')).toBeNull();
  });

  it('deve persistir em sessionStorage sem lembrar acesso', () => {
    const service = new SessaoService();
    service.iniciarSessao(resposta, false);

    expect(sessionStorage.getItem('art-decor.sessao')).toBeTruthy();
    expect(localStorage.getItem('art-decor.sessao')).toBeNull();
  });

  it('deve encerrar a sessão e limpar armazenamento', () => {
    const service = new SessaoService();
    service.iniciarSessao(resposta, true);
    service.encerrarSessao();

    expect(service.autenticado()).toBe(false);
    expect(localStorage.getItem('art-decor.sessao')).toBeNull();
  });

  it('deve verificar função do usuário', () => {
    const service = new SessaoService();
    service.iniciarSessao(resposta, false);

    expect(service.possuiFuncao('Administrador')).toBe(true);
    expect(service.possuiFuncao('Vendas')).toBe(false);
  });
});
