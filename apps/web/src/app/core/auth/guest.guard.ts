import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessaoService } from './sessao.service';

/** Impede visitante autenticado de reabrir o login. */
export const guestGuard: CanActivateFn = () => {
  const sessao = inject(SessaoService);
  const router = inject(Router);

  if (!sessao.autenticado()) {
    return true;
  }

  return router.createUrlTree(['/visao-geral']);
};
