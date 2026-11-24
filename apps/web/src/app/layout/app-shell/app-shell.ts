import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FuncaoUsuario } from '../../core/auth/auth.models';
import { SessaoService } from '../../core/auth/sessao.service';

interface NavItem {
  label: string;
  path: string;
  funcoes?: FuncaoUsuario[];
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css',
})
export class AppShell {
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);

  readonly sessao = this.sessaoService.sessao;

  private readonly itens: NavItem[] = [
    { label: 'Visão geral', path: '/visao-geral' },
    { label: 'Usuários', path: '/usuarios', funcoes: ['Administrador'] },
    { label: 'Produtos', path: '/produtos' },
    { label: 'Estoque', path: '/estoque' },
    {
      label: 'Calculadora',
      path: '/calculadora',
      funcoes: ['Administrador', 'Vendas'],
    },
    { label: 'Orçamentos', path: '/orcamentos' },
    { label: 'Agenda', path: '/agenda' },
  ];

  itensVisiveis(): NavItem[] {
    return this.itens.filter(
      (item) => !item.funcoes || this.sessaoService.possuiFuncao(...item.funcoes),
    );
  }

  iniciais(): string {
    const nome = this.sessao()?.nome?.trim() ?? '';
    if (!nome) {
      return '?';
    }
    const partes = nome.split(/\s+/).filter(Boolean);
    if (partes.length === 1) {
      return partes[0].slice(0, 2).toUpperCase();
    }
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  }

  sair(): void {
    this.sessaoService.encerrarSessao();
    void this.router.navigate(['/login']);
  }
}
