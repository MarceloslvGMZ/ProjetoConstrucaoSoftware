import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  defer,
  map,
  merge,
  switchMap,
  takeUntil,
  tap,
  timer,
} from 'rxjs';

export interface SearchableSelectOption<T = unknown> {
  value: string;
  label: string;
  sublabel?: string;
  data?: T;
}

export interface SearchableSelectResult<T = unknown> {
  items: SearchableSelectOption<T>[];
  total: number;
}

interface EstiloPainel {
  top: string;
  bottom: string;
  left: string;
  width: string;
  maxHeight: string;
}

type ComandoBusca =
  | { tipo: 'buscar'; termo: string }
  | { tipo: 'cancelar' };

@Component({
  selector: 'app-searchable-select',
  standalone: true,
  templateUrl: './searchable-select.html',
  styleUrl: './searchable-select.css',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SearchableSelect),
      multi: true,
    },
  ],
})
export class SearchableSelect<T = unknown>
  implements ControlValueAccessor, OnDestroy
{
  private static nextId = 0;

  readonly inputId = input<string>('');
  readonly placeholder = input<string>('Selecione');
  readonly searchPlaceholder = input<string>('Buscar…');
  readonly allowClear = input<boolean>(false);
  readonly clearLabel = input<string>('Limpar');
  readonly selectedOption = input<SearchableSelectOption<T> | null>(null);
  readonly loadOptions =
    input.required<(termo: string) => Observable<SearchableSelectResult<T>>>();
  readonly debounceMs = input<number>(250);
  readonly emptyText = input<string>('Nenhum item disponível');
  readonly noResultsText = input<string>('Nenhum resultado encontrado');

  readonly selectionChange = output<SearchableSelectOption<T> | null>();

  readonly listboxId = `searchable-select-listbox-${++SearchableSelect.nextId}`;
  readonly idOpcaoLimpar = `${this.listboxId}-opt-clear`;

  readonly aberto = signal(false);
  readonly termo = signal('');
  readonly carregando = signal(false);
  readonly aguardandoDebounce = signal(false);
  readonly erro = signal<string | null>(null);
  readonly opcoes = signal<SearchableSelectOption<T>[]>([]);
  readonly total = signal(0);
  readonly indiceAtivo = signal(-1);
  readonly valorAtual = signal('');
  readonly desabilitado = signal(false);
  readonly abrindoAcima = signal(false);
  readonly opcaoLocalSelecionada = signal<SearchableSelectOption<T> | null>(
    null,
  );
  readonly estiloPainel = signal<EstiloPainel>({
    top: '0px',
    bottom: '',
    left: '0px',
    width: '260px',
    maxHeight: '300px',
  });

  readonly opcaoResolvida = computed<SearchableSelectOption<T> | null>(() => {
    const valor = this.valorAtual();
    if (!valor) {
      return null;
    }
    const local = this.opcaoLocalSelecionada();
    if (local && local.value === valor) {
      return local;
    }
    const externo = this.selectedOption();
    if (externo && externo.value === valor) {
      return externo;
    }
    return this.opcoes().find((item) => item.value === valor) ?? null;
  });

  readonly temRotuloResolvido = computed(() => this.opcaoResolvida() !== null);
  readonly rotuloExibido = computed(
    () => this.opcaoResolvida()?.label ?? this.placeholder(),
  );

  readonly offsetOpcoes = computed(() => (this.allowClear() ? 1 : 0));
  readonly totalNavegaveis = computed(
    () => this.offsetOpcoes() + this.opcoes().length,
  );

  readonly activeDescendantId = computed(() => {
    if (
      !this.aberto() ||
      this.aguardandoDebounce() ||
      this.carregando() ||
      this.erro()
    ) {
      return null;
    }
    return this.idPorIndiceNavegavel(this.indiceAtivo());
  });

  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private readonly triggerRef =
    viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly painelRef = viewChild<ElementRef<HTMLElement>>('painel');
  private readonly searchInputRef =
    viewChild<ElementRef<HTMLInputElement>>('searchInput');

  private readonly buscaDigitada$ = new Subject<string>();
  private readonly disparoImediato$ = new Subject<string>();
  private readonly cancelarBusca$ = new Subject<void>();

  private onChange: (val: string) => void = () => {};
  private onTouched: () => void = () => {};
  private listenersAtivos = false;

  private readonly onDocumentClick = (event: MouseEvent): void => {
    if (!this.aberto()) {
      return;
    }
    const path =
      typeof event.composedPath === 'function' ? event.composedPath() : [];
    const hostEl = this.hostRef.nativeElement;
    const painelEl = this.painelRef()?.nativeElement;
    if (path.includes(hostEl) || (painelEl && path.includes(painelEl))) {
      return;
    }
    const target = event.target;
    if (
      target instanceof Node &&
      (hostEl.contains(target) || (painelEl && painelEl.contains(target)))
    ) {
      return;
    }
    this.fechar(false);
  };

  private readonly onDocumentKeyDown = (event: KeyboardEvent): void => {
    if (!this.aberto() || event.key !== 'Escape') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.fechar(true);
  };

  private readonly onWindowResize = (): void => {
    if (!this.aberto()) {
      return;
    }
    this.fechar(false);
  };

  private readonly onWindowScroll = (event: Event): void => {
    if (!this.aberto()) {
      return;
    }
    const painelEl = this.painelRef()?.nativeElement;
    const target = event.target;
    if (
      painelEl &&
      target instanceof Node &&
      (painelEl === target || painelEl.contains(target))
    ) {
      return;
    }
    this.fechar(false);
  };

  constructor() {
    effect(() => {
      const aberto = this.aberto();
      const input = this.searchInputRef()?.nativeElement;
      if (aberto && input) {
        input.focus({ preventScroll: true });
      }
    });

    const buscaComDebounce$ = this.buscaDigitada$.pipe(
      switchMap((termo) =>
        timer(this.debounceMs()).pipe(
          takeUntil(merge(this.cancelarBusca$, this.disparoImediato$)),
          map((): ComandoBusca => ({ tipo: 'buscar', termo })),
        ),
      ),
    );

    merge(
      this.disparoImediato$.pipe(
        map((termo): ComandoBusca => ({ tipo: 'buscar', termo })),
      ),
      buscaComDebounce$,
      this.cancelarBusca$.pipe(map((): ComandoBusca => ({ tipo: 'cancelar' }))),
    )
      .pipe(
        switchMap((cmd) => {
          if (cmd.tipo === 'cancelar') {
            this.aguardandoDebounce.set(false);
            this.carregando.set(false);
            return EMPTY;
          }
          this.aguardandoDebounce.set(false);
          this.carregando.set(true);
          this.erro.set(null);
          return defer(() => this.loadOptions()(cmd.termo)).pipe(
            tap((res) => {
              const itens = res.items ?? [];
              this.opcoes.set(itens);
              this.total.set(res.total ?? itens.length);
              this.carregando.set(false);
              this.erro.set(null);
              this.indiceAtivo.set(this.calcularIndiceInicial(itens));
              this.atualizarPosicao();
            }),
            catchError(() => {
              this.opcoes.set([]);
              this.total.set(0);
              this.carregando.set(false);
              this.erro.set('Não foi possível carregar as opções.');
              this.indiceAtivo.set(-1);
              this.atualizarPosicao();
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  ngOnDestroy(): void {
    this.removerListenersGlobais();
  }

  writeValue(val: string | null | undefined): void {
    const normalizado = val ?? '';
    this.valorAtual.set(normalizado);
    const local = this.opcaoLocalSelecionada();
    if (!normalizado || (local && local.value !== normalizado)) {
      this.opcaoLocalSelecionada.set(null);
    }
  }

  registerOnChange(fn: (val: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.desabilitado.set(isDisabled);
    if (isDisabled && this.aberto()) {
      this.fechar(false);
    }
  }

  idOpcao(indice: number): string {
    return `${this.listboxId}-opt-${indice}`;
  }

  alternarAbertura(): void {
    if (this.desabilitado()) {
      return;
    }
    if (this.aberto()) {
      this.fechar(true);
    } else {
      this.abrir();
    }
  }

  aoSairTrigger(): void {
    if (!this.aberto()) {
      this.onTouched();
    }
  }

  aoDigitar(event: Event): void {
    const valor = (event.target as HTMLInputElement).value;
    this.termo.set(valor);
    this.erro.set(null);
    this.indiceAtivo.set(-1);
    this.aguardandoDebounce.set(true);
    this.buscaDigitada$.next(valor);
  }

  tentarNovamente(): void {
    if (!this.aberto()) {
      return;
    }
    this.aguardandoDebounce.set(false);
    this.searchInputRef()?.nativeElement.focus({ preventScroll: true });
    this.disparoImediato$.next(this.termo());
  }

  selecionar(opcao: SearchableSelectOption<T>): void {
    this.opcaoLocalSelecionada.set(opcao);
    this.valorAtual.set(opcao.value);
    this.onChange(opcao.value);
    this.selectionChange.emit(opcao);
    this.fechar(true);
  }

  limparSelecao(): void {
    this.opcaoLocalSelecionada.set(null);
    this.valorAtual.set('');
    this.onChange('');
    this.selectionChange.emit(null);
    this.fechar(true);
  }

  aoTeclarTrigger(event: KeyboardEvent): void {
    if (this.desabilitado()) {
      return;
    }
    if (!this.aberto() && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      this.abrir();
      return;
    }
    if (this.aberto()) {
      this.tratarTeclaAberta(event);
    }
  }

  aoTeclarPainel(event: KeyboardEvent): void {
    if (!this.aberto()) {
      return;
    }
    this.tratarTeclaAberta(event);
  }

  private abrir(): void {
    if (this.desabilitado() || this.aberto()) {
      return;
    }
    this.termo.set('');
    this.erro.set(null);
    this.indiceAtivo.set(-1);
    this.aguardandoDebounce.set(false);
    this.atualizarPosicao();
    this.aberto.set(true);
    this.anexarListenersGlobais();
    this.disparoImediato$.next('');
  }

  private fechar(devolverFoco: boolean): void {
    if (!this.aberto()) {
      return;
    }
    this.cancelarBusca$.next();
    this.aguardandoDebounce.set(false);
    this.aberto.set(false);
    this.indiceAtivo.set(-1);
    this.removerListenersGlobais();
    this.onTouched();
    if (devolverFoco) {
      this.triggerRef()?.nativeElement.focus({ preventScroll: true });
    }
  }

  private tratarTeclaAberta(event: KeyboardEvent): void {
    const listaBloqueada =
      this.aguardandoDebounce() || this.carregando() || Boolean(this.erro());
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!listaBloqueada) {
          this.moverDestaque(1);
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!listaBloqueada) {
          this.moverDestaque(-1);
        }
        break;
      case 'Enter':
        this.confirmarDestaque(event, listaBloqueada);
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.fechar(true);
        break;
      case 'Tab':
        this.tratarTab(event);
        break;
      default:
        break;
    }
  }

  private moverDestaque(delta: number): void {
    const total = this.totalNavegaveis();
    if (total === 0) {
      return;
    }
    const atual = this.indiceAtivo();
    let proximo: number;
    if (atual < 0) {
      proximo = delta > 0 ? 0 : total - 1;
    } else {
      proximo = (atual + delta + total) % total;
    }
    this.indiceAtivo.set(proximo);
    const id = this.idPorIndiceNavegavel(proximo);
    if (id) {
      document.getElementById(id)?.scrollIntoView?.({ block: 'nearest' });
    }
  }

  private confirmarDestaque(
    event: KeyboardEvent,
    listaBloqueada: boolean,
  ): void {
    const alvo = event.target as HTMLElement | null;
    if (listaBloqueada) {
      if (alvo?.tagName === 'INPUT') {
        event.preventDefault();
      }
      return;
    }
    const idx = this.indiceAtivo();
    if (this.allowClear() && idx === 0) {
      event.preventDefault();
      this.limparSelecao();
      return;
    }
    const lista = this.opcoes();
    const idxLista = idx - this.offsetOpcoes();
    if (idxLista >= 0 && idxLista < lista.length) {
      event.preventDefault();
      this.selecionar(lista[idxLista]);
      return;
    }
    if (alvo?.tagName === 'INPUT') {
      event.preventDefault();
    }
  }

  private tratarTab(event: KeyboardEvent): void {
    const focaveis = this.focaveisPainel();
    if (!focaveis.length) {
      this.fechar(true);
      return;
    }
    const alvo =
      (event.target as HTMLElement | null) ??
      (document.activeElement as HTMLElement | null);
    const indice = alvo ? focaveis.indexOf(alvo) : -1;
    if (indice === -1) {
      this.fechar(true);
      return;
    }
    const proximo = event.shiftKey ? indice - 1 : indice + 1;
    if (proximo < 0) {
      event.preventDefault();
      this.fechar(true);
      return;
    }
    if (proximo >= focaveis.length) {
      this.fechar(true);
    }
  }

  private focaveisPainel(): HTMLElement[] {
    const painelEl = this.painelRef()?.nativeElement;
    if (!painelEl) {
      return [];
    }
    const selector =
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(painelEl.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => !el.hasAttribute('disabled') && el.tabIndex !== -1,
    );
  }

  private calcularIndiceInicial(itens: SearchableSelectOption<T>[]): number {
    const atual = this.valorAtual();
    if (!atual) {
      return -1;
    }
    const idx = itens.findIndex((item) => item.value === atual);
    return idx >= 0 ? idx + this.offsetOpcoes() : -1;
  }

  private idPorIndiceNavegavel(indice: number): string | null {
    if (indice < 0 || indice >= this.totalNavegaveis()) {
      return null;
    }
    if (this.allowClear() && indice === 0) {
      return this.idOpcaoLimpar;
    }
    return this.idOpcao(indice - this.offsetOpcoes());
  }

  private atualizarPosicao(): void {
    const triggerEl = this.triggerRef()?.nativeElement;
    if (!triggerEl) {
      return;
    }
    const rect = triggerEl.getBoundingClientRect();
    const margemViewport = 12;
    const gap = 4;
    const espacoAbaixo = Math.max(
      0,
      window.innerHeight - rect.bottom - margemViewport,
    );
    const espacoAcima = Math.max(0, rect.top - margemViewport);
    const abrirAcima = espacoAbaixo < 240 && espacoAcima > espacoAbaixo;
    const espacoDisponivel = abrirAcima ? espacoAcima : espacoAbaixo;
    const maxHeight = Math.max(140, Math.min(340, espacoDisponivel));

    const larguraMaxima = Math.max(180, window.innerWidth - 16);
    const larguraBase = rect.width > 0 ? rect.width : 260;
    const largura = Math.min(larguraBase, larguraMaxima);
    const left = Math.max(
      0,
      Math.min(rect.left, window.innerWidth - largura - 8),
    );

    this.abrindoAcima.set(abrirAcima);
    this.estiloPainel.set({
      top: abrirAcima ? '' : `${Math.round(rect.bottom + gap)}px`,
      bottom: abrirAcima
        ? `${Math.round(window.innerHeight - rect.top + gap)}px`
        : '',
      left: `${Math.round(left)}px`,
      width: `${Math.round(largura)}px`,
      maxHeight: `${Math.round(maxHeight)}px`,
    });
  }

  private anexarListenersGlobais(): void {
    if (this.listenersAtivos) {
      return;
    }
    this.listenersAtivos = true;
    document.addEventListener('click', this.onDocumentClick);
    document.addEventListener('keydown', this.onDocumentKeyDown, true);
    window.addEventListener('resize', this.onWindowResize);
    window.addEventListener('scroll', this.onWindowScroll, true);
  }

  private removerListenersGlobais(): void {
    if (!this.listenersAtivos) {
      return;
    }
    this.listenersAtivos = false;
    document.removeEventListener('click', this.onDocumentClick);
    document.removeEventListener('keydown', this.onDocumentKeyDown, true);
    window.removeEventListener('resize', this.onWindowResize);
    window.removeEventListener('scroll', this.onWindowScroll, true);
  }
}
