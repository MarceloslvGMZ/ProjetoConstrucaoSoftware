import {
  AfterViewInit,
  Component,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { SessaoService } from '../../core/auth/sessao.service';
import { IndicadoresApi } from '../../features/visao-geral/indicadores.api';
import { Header } from '../header/header';
import { NAV_ITEMS, tituloPorUrl } from '../nav-items';
import { Sidebar } from '../sidebar/sidebar';

const BREAKPOINT_MOBILE = 900;

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, Sidebar, Header],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css',
})
export class AppShell implements OnInit, AfterViewInit {
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly indicadoresApi = inject(IndicadoresApi);

  /** Drawer mobile aberto. */
  readonly menuAberto = signal(false);
  /** Sidebar desktop recolhida (só ícones). */
  readonly sidebarRecolhido = signal(false);
  /** Evita animar o layout no primeiro paint / reload. */
  readonly layoutPronto = signal(false);
  readonly badgeEstoqueBaixo = signal<number | null>(null);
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
        icon: 'overview',
      }
    );
  });

  readonly itensVisiveis = computed(() =>
    NAV_ITEMS.filter(
      (item) => !item.funcoes || this.sessaoService.possuiFuncao(...item.funcoes),
    ),
  );

  ngOnInit(): void {
    this.indicadoresApi.obter().subscribe({
      next: (res) => this.badgeEstoqueBaixo.set(res.produtosEstoqueBaixo),
      error: () => this.badgeEstoqueBaixo.set(null),
    });
  }

  ngAfterViewInit(): void {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => this.layoutPronto.set(true));
    });
  }

  @HostListener('window:resize')
  onResize(): void {
    if (!this.ehMobile() && this.menuAberto()) {
      this.menuAberto.set(false);
    }
  }

  alternarMenu(): void {
    if (this.ehMobile()) {
      this.menuAberto.update((aberto) => !aberto);
      return;
    }
    this.sidebarRecolhido.update((recolhido) => !recolhido);
  }

  fecharMenu(): void {
    this.menuAberto.set(false);
  }

  aoNavegar(): void {
    if (this.ehMobile()) {
      this.menuAberto.set(false);
    }
  }

  sair(): void {
    this.sessaoService.encerrarSessao();
    void this.router.navigate(['/login']);
  }

  private ehMobile(): boolean {
    return typeof window !== 'undefined' && window.innerWidth <= BREAKPOINT_MOBILE;
  }
}
