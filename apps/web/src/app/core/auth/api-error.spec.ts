import { HttpErrorResponse } from '@angular/common/http';
import { mensagemErroApi } from './api-error';

describe('mensagemErroApi', () => {
  it('deve ler message string do Nest', () => {
    const erro = new HttpErrorResponse({
      status: 401,
      error: { message: 'E-mail ou Senha inválidos' },
    });
    expect(mensagemErroApi(erro)).toBe('E-mail ou Senha inválidos');
  });

  it('deve juntar message array do Nest', () => {
    const erro = new HttpErrorResponse({
      status: 400,
      error: { message: ['E-mail é obrigatório', 'Senha é obrigatória'] },
    });
    expect(mensagemErroApi(erro)).toBe(
      'E-mail é obrigatório Senha é obrigatória',
    );
  });
});
