import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { guestGuard } from './core/auth/guest.guard';
import { rolesGuard } from './core/auth/roles.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/app-shell/app-shell').then((m) => m.AppShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'visao-geral' },
      {
        path: 'visao-geral',
        loadComponent: () =>
          import('./features/visao-geral/visao-geral.page').then(
            (m) => m.VisaoGeralPage,
          ),
      },
      {
        path: 'usuarios',
        canActivate: [rolesGuard('Administrador')],
        loadComponent: () =>
          import('./features/usuarios/usuarios.page').then((m) => m.UsuariosPage),
      },
      {
        path: 'produtos',
        loadComponent: () =>
          import('./features/produtos/produtos.page').then((m) => m.ProdutosPage),
      },
      {
        path: 'estoque',
        loadComponent: () =>
          import('./features/estoque/estoque.page').then((m) => m.EstoquePage),
      },
      {
        path: 'calculadora',
        canActivate: [rolesGuard('Administrador', 'Vendas')],
        loadComponent: () =>
          import('./features/calculadora/calculadora.page').then(
            (m) => m.CalculadoraPage,
          ),
      },
      {
        path: 'orcamentos',
        loadComponent: () =>
          import('./features/orcamentos/orcamentos.page').then(
            (m) => m.OrcamentosPage,
          ),
      },
      {
        path: 'orcamentos/novo',
        loadComponent: () =>
          import('./features/orcamentos/orcamento-form.page').then(
            (m) => m.OrcamentoFormPage,
          ),
      },
      {
        path: 'orcamentos/:id',
        loadComponent: () =>
          import('./features/orcamentos/orcamento-form.page').then(
            (m) => m.OrcamentoFormPage,
          ),
      },
      {
        path: 'agenda',
        loadComponent: () =>
          import('./features/agenda/agenda.page').then((m) => m.AgendaPage),
      },
    ],
  },
  { path: '**', redirectTo: 'visao-geral' },
];
