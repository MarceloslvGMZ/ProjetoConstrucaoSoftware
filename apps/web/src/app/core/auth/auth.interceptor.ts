import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SessaoService } from './sessao.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const sessao = inject(SessaoService);
  const router = inject(Router);
  const token = sessao.accessToken();

  const requisicao = token
    ? req.clone({
        setHeaders: { Authorization: `Bearer ${token}` },
      })
    : req;

  return next(requisicao).pipe(
    catchError((erro: unknown) => {
      if (erro instanceof HttpErrorResponse && erro.status === 401) {
        const url = erro.url ?? '';
        const ehLogin = url.includes('/auth/login');
        if (!ehLogin && sessao.autenticado()) {
          sessao.encerrarSessao();
          void router.navigate(['/login'], {
            queryParams: { motivo: 'sessao' },
          });
        }
      }
      return throwError(() => erro);
    }),
  );
};
