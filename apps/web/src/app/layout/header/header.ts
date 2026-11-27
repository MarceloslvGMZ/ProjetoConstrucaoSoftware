import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, Subscription } from 'rxjs';
import {
  BuscaGlobalService,
  ResultadoBuscaGlobal,
} from '../../core/busca-global.service';
import { Button } from '../../shared/ui/button/button';
import { UserAvatar } from '../user-avatar/user-avatar';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [UserAvatar, Button],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header implements OnDestroy {
  private readonly buscaApi = inject(BuscaGlobalService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly termo$ = new Subject<string>();
  private sub?: Subscription;

  readonly breadcrumb = input.required<string>();
  readonly userName = input.required<string>();
  /** Desktop: sidebar expandida. */
  readonly menuExpanded = input(true);
  /** Mobile: drawer aberto. */
  readonly menuOpenMobile = input(false);
  readonly menuToggle = output<void>();

  rotuloMenu(): string {
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      return this.menuOpenMobile()
        ? 'Fechar menu de navegação'
        : 'Abrir menu de navegação';
    }
    return this.menuExpanded()
      ? 'Recolher menu lateral'
      : 'Expandir menu lateral';
  }

  readonly termo = signal('');
  readonly aberta = signal(false);
  readonly carregando = signal(false);
  readonly resultados = signal<ResultadoBuscaGlobal[]>([]);

  constructor() {
    this.sub = this.buscaApi.pesquisar(this.termo$).subscribe({
      next: (lista) => {
        this.resultados.set(lista);
        this.carregando.set(false);
        this.aberta.set(this.termo().trim().length >= 2);
      },
      error: () => {
        this.resultados.set([]);
        this.carregando.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.termo$.complete();
  }

  onBusca(valor: string): void {
    this.termo.set(valor);
    if (valor.trim().length < 2) {
      this.resultados.set([]);
      this.carregando.set(false);
      this.aberta.set(false);
      this.termo$.next(valor);
      return;
    }
    this.carregando.set(true);
    this.aberta.set(true);
    this.termo$.next(valor);
  }

  abrirPainel(): void {
    if (this.termo().trim().length >= 2) {
      this.aberta.set(true);
    }
  }

  fecharPainel(): void {
    this.aberta.set(false);
  }

  limpar(): void {
    this.termo.set('');
    this.resultados.set([]);
    this.aberta.set(false);
    this.carregando.set(false);
    this.termo$.next('');
  }

  selecionar(item: ResultadoBuscaGlobal): void {
    this.fecharPainel();
    this.limpar();
    if (item.tipo === 'produto') {
      void this.router.navigate(['/produtos'], {
        queryParams: { busca: item.titulo },
      });
      return;
    }
    if (item.tipo === 'usuario') {
      void this.router.navigate(['/usuarios'], {
        queryParams: { filtro: item.titulo },
      });
      return;
    }
    void this.router.navigate(
      Array.isArray(item.rota) ? item.rota : [item.rota],
    );
  }

  rotuloTipo(tipo: ResultadoBuscaGlobal['tipo']): string {
    switch (tipo) {
      case 'funcionalidade':
        return 'Funcionalidade';
      case 'produto':
        return 'Produto';
      case 'orcamento':
        return 'Orçamento';
      case 'usuario':
        return 'Usuário';
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.fecharPainel();
    }
  }
}
