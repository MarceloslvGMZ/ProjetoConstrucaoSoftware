import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'visao-geral' },
  {
    path: 'login',
    loadComponent: () =>
      import('./features/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'visao-geral',
    loadComponent: () =>
      import('./features/visao-geral/visao-geral.page').then((m) => m.VisaoGeralPage),
  },
  {
    path: 'usuarios',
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
    loadComponent: () =>
      import('./features/calculadora/calculadora.page').then((m) => m.CalculadoraPage),
  },
  {
    path: 'orcamentos',
    loadComponent: () =>
      import('./features/orcamentos/orcamentos.page').then((m) => m.OrcamentosPage),
  },
  {
    path: 'orcamentos/novo',
    loadComponent: () =>
      import('./features/orcamentos/orcamento-form.page').then((m) => m.OrcamentoFormPage),
  },
  {
    path: 'orcamentos/:id',
    loadComponent: () =>
      import('./features/orcamentos/orcamento-form.page').then((m) => m.OrcamentoFormPage),
  },
  {
    path: 'agenda',
    loadComponent: () =>
      import('./features/agenda/agenda.page').then((m) => m.AgendaPage),
  },
  { path: '**', redirectTo: 'visao-geral' },
];
