import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { SessaoService } from '../../core/auth/sessao.service';
import { Header } from '../header/header';
import { NAV_ITEMS, tituloPorUrl } from '../nav-items';
import { Sidebar } from '../sidebar/sidebar';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, Sidebar, Header],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css',
})
export class AppShell {
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);

  readonly menuAberto = signal(false);
  readonly sessao = this.sessaoService.sessao;

  private readonly urlAtual = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  readonly secao = computed(() => {
    return (
      tituloPorUrl(this.urlAtual()) ?? {
        label: 'Art Decor',
        path: '/',
        title: 'Administrativo',
      }
    );
  });

  readonly itensVisiveis = computed(() =>
    NAV_ITEMS.filter(
      (item) => !item.funcoes || this.sessaoService.possuiFuncao(...item.funcoes),
    ),
  );

  abrirMenu(): void {
    this.menuAberto.set(true);
  }

  fecharMenu(): void {
    this.menuAberto.set(false);
  }

  sair(): void {
    this.sessaoService.encerrarSessao();
    void this.router.navigate(['/login']);
  }
}
