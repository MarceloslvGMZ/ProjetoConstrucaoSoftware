import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FuncaoUsuario } from './auth.models';
import { SessaoService } from './sessao.service';

export function rolesGuard(...funcoes: FuncaoUsuario[]): CanActivateFn {
  return () => {
    const sessao = inject(SessaoService);
    const router = inject(Router);

    if (sessao.possuiFuncao(...funcoes)) {
      return true;
    }

    return router.createUrlTree(['/visao-geral'], {
      queryParams: { aviso: 'permissao' },
    });
  };
}
