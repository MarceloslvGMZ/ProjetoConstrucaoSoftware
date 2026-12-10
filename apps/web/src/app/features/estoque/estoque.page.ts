import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Observable, Subscription, map } from 'rxjs';
import { mensagemErroApi } from '../../core/auth/api-error';
import { formatDate, statusTone } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { Dialog } from '../../shared/ui/dialog/dialog';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { FormField } from '../../shared/ui/form-field/form-field';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import {
  PAGINA_TAMANHO_PADRAO,
  resolverPaginaAposListagem,
} from '../../shared/ui/pagination/paginacao-api';
import { Pagination } from '../../shared/ui/pagination/pagination';
import {
  SearchableSelect,
  SearchableSelectOption,
  SearchableSelectResult,
} from '../../shared/ui/searchable-select/searchable-select';
import { SELETOR_LIMITE_PADRAO } from '../../shared/ui/searchable-select/seletor-api';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { ProdutoDto, ProdutosApi } from '../produtos/produtos.api';
import {
  EstoqueApi,
  LoteEstoqueDto,
  MovimentacaoDto,
  OpcaoProdutoEstoqueDto,
  SaldoEstoqueDto,
} from './estoque.api';

type MovTipo = 'entrada' | 'saida' | 'ajuste' | 'historico' | null;
type ModalComLote = 'entrada' | 'saida' | 'ajuste';

export const LOTE_NAO_SELECIONADO = '__SELECIONE__';

@Component({
  selector: 'app-estoque-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    PageHeader,
    Button,
    Alert,
    LoadingState,
    EmptyState,
    StatusBadge,
    Dialog,
    FormField,
    Pagination,
    SearchableSelect,
  ],
  templateUrl: './estoque.page.html',
  styleUrl: './estoque.page.css',
})
export class EstoquePage implements OnInit, OnDestroy {
  private readonly api = inject(EstoqueApi);
  private readonly produtosApi = inject(ProdutosApi);
  private readonly fb = inject(FormBuilder);
  private readonly subs = new Subscription();
  private ignorarMudancaForm = false;

  readonly loteNaoSelecionado = LOTE_NAO_SELECIONADO;
  readonly tone = statusTone;
  readonly fmtDate = formatDate;

  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly erroForm = signal<string | null>(null);
  readonly itens = signal<SaldoEstoqueDto[]>([]);
  readonly total = signal(0);
  readonly pagina = signal(1);
  readonly tamanhoPagina = PAGINA_TAMANHO_PADRAO;
  readonly totalBaixo = signal(0);
  readonly nome = signal('');
  readonly soBaixo = signal(false);
  readonly produtoSelecionadoOpcao = signal<SearchableSelectOption | null>(null);
  readonly lotesProdutoSelecionado = signal<LoteEstoqueDto[]>([]);
  readonly unidadeProdutoSelecionado = signal('');

  readonly dialog = signal<MovTipo>(null);
  readonly selecionado = signal<SaldoEstoqueDto | null>(null);
  readonly movs = signal<MovimentacaoDto[]>([]);
  readonly histPagina = signal(1);
  readonly histTotal = signal(0);
  readonly movimentacaoOrigemId = signal<string | null>(null);

  readonly formEntrada = this.fb.nonNullable.group({
    produtoId: ['', Validators.required],
    lote: [''],
    quantidade: [1, [Validators.required, Validators.min(0.0001)]],
    motivo: ['Reposicao', Validators.required],
    data: [new Date().toISOString().slice(0, 10)],
    observacao: [''],
  });

  readonly formSaida = this.fb.nonNullable.group({
    produtoId: ['', Validators.required],
    lote: [''],
    quantidade: [1, [Validators.required, Validators.min(0.0001)]],
    motivo: ['Uso', Validators.required],
    data: [new Date().toISOString().slice(0, 10)],
    observacao: [''],
  });

  readonly formAjuste = this.fb.nonNullable.group({
    produtoId: ['', Validators.required],
    tipoAjuste: ['Acrescentar', Validators.required],
    lote: [''],
    quantidade: [1, [Validators.required, Validators.min(0.0001)]],
    justificativa: ['', Validators.required],
    data: [new Date().toISOString().slice(0, 10)],
    observacao: [''],
  });

  readonly histFiltro = this.fb.nonNullable.group({
    produtoId: [''],
    tipo: [''],
    lote: [''],
    periodoInicial: [''],
    periodoFinal: [''],
  });

  private readonly produtoSaidaId = toSignal(
    this.formSaida.controls.produtoId.valueChanges,
    { initialValue: '' },
  );
  private readonly loteSaidaValor = toSignal(
    this.formSaida.controls.lote.valueChanges,
    { initialValue: '' },
  );
  private readonly qtdSaidaValor = toSignal(
    this.formSaida.controls.quantidade.valueChanges,
    { initialValue: 1 },
  );
  private readonly produtoAjusteId = toSignal(
    this.formAjuste.controls.produtoId.valueChanges,
    { initialValue: '' },
  );
  readonly tipoAjusteValor = toSignal(
    this.formAjuste.controls.tipoAjuste.valueChanges,
    { initialValue: 'Acrescentar' },
  );
  private readonly loteAjusteValor = toSignal(
    this.formAjuste.controls.lote.valueChanges,
    { initialValue: '' },
  );
  private readonly qtdAjusteValor = toSignal(
    this.formAjuste.controls.quantidade.valueChanges,
    { initialValue: 1 },
  );

  readonly lotesNomeados = computed(() =>
    this.lotesProdutoSelecionado().filter((item) => Boolean(item.lote)),
  );

  readonly saldoSaida = computed(() =>
    this.calcularSaldoLote(this.produtoSaidaId(), this.loteSaidaValor()),
  );

  readonly saldoAjusteReducao = computed(() =>
    this.calcularSaldoLote(this.produtoAjusteId(), this.loteAjusteValor()),
  );

  readonly saidaBloqueada = computed(
    () =>
      this.lotesProdutoSelecionado().length === 0 ||
      this.loteSaidaValor() === LOTE_NAO_SELECIONADO ||
      Number(this.qtdSaidaValor()) > this.saldoSaida(),
  );

  readonly ajusteReducaoBloqueado = computed(
    () =>
      this.tipoAjusteValor() === 'Reduzir' &&
      (this.lotesProdutoSelecionado().length === 0 ||
        this.loteAjusteValor() === LOTE_NAO_SELECIONADO ||
        Number(this.qtdAjusteValor()) > this.saldoAjusteReducao()),
  );

  ngOnInit(): void {
    this.subs.add(
      this.formEntrada.controls.produtoId.valueChanges.subscribe((id) => {
        if (this.ignorarMudancaForm) return;
        this.formEntrada.controls.lote.setValue('');
        this.carregarLotesProduto(id, 'entrada');
      }),
    );

    this.subs.add(
      this.formSaida.controls.produtoId.valueChanges.subscribe((id) => {
        if (this.ignorarMudancaForm) return;
        this.formSaida.controls.lote.setValue('');
        this.carregarLotesProduto(id, 'saida');
      }),
    );

    this.subs.add(
      this.formAjuste.controls.produtoId.valueChanges.subscribe((id) => {
        if (this.ignorarMudancaForm) return;
        this.movimentacaoOrigemId.set(null);
        this.formAjuste.controls.lote.setValue('');
        this.carregarLotesProduto(id, 'ajuste');
      }),
    );

    this.subs.add(
      this.formAjuste.controls.tipoAjuste.valueChanges.subscribe((tipo) => {
        if (this.ignorarMudancaForm) return;
        this.ajustarLoteParaTipoAjuste(tipo);
      }),
    );

    this.carregar();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.api
      .listar({
        nome: this.nome().trim() || undefined,
        estoqueBaixo: this.soBaixo() || undefined,
        page: this.pagina(),
        limit: this.tamanhoPagina,
      })
      .subscribe({
        next: (res) => {
          const paginaRecuada = resolverPaginaAposListagem(
            this.pagina(),
            res.itens.length,
            res,
          );
          if (paginaRecuada !== null) {
            this.pagina.set(paginaRecuada);
            this.carregar();
            return;
          }
          if (res.total === 0) {
            this.pagina.set(1);
          }
          this.itens.set(res.itens);
          this.total.set(res.total);
          this.totalBaixo.set(res.totalEstoqueBaixo);
          this.carregando.set(false);
        },
        error: (err) => {
          this.carregando.set(false);
          this.erro.set(mensagemErroApi(err));
        },
      });
  }

  readonly carregarProdutosAtivos = (
    termo: string,
  ): Observable<SearchableSelectResult<ProdutoDto>> =>
    this.produtosApi
      .listarAtivos({ busca: termo, limit: SELETOR_LIMITE_PADRAO })
      .pipe(
        map((res) => ({
          items: res.itens.map((p) => ({
            value: p.id,
            label: `${p.nome} (${p.codigo})`,
            data: p,
          })),
          total: res.total,
        })),
      );

  readonly carregarOpcoesProdutosSeletor = (
    termo: string,
  ): Observable<SearchableSelectResult<OpcaoProdutoEstoqueDto>> =>
    this.api
      .listarOpcoesProdutos({ busca: termo, limit: SELETOR_LIMITE_PADRAO })
      .pipe(
        map((res) => ({
          items: res.itens.map((p) => ({
            value: p.produtoId,
            label: `${p.nome} (${p.codigo})${p.situacao === 'Inativo' ? ' · Inativo' : ''}`,
            data: p,
          })),
          total: res.total,
        })),
      );

  buscar(): void {
    this.pagina.set(1);
    this.carregar();
  }

  filtrarBaixo(): void {
    this.soBaixo.set(true);
    this.pagina.set(1);
    this.carregar();
  }

  limparFiltros(): void {
    this.nome.set('');
    this.soBaixo.set(false);
    this.pagina.set(1);
    this.carregar();
  }

  irParaPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.carregar();
  }

  lotesComSaldo(item: SaldoEstoqueDto): LoteEstoqueDto[] {
    return (item.lotes ?? []).filter((l) => l.quantidadeAtual > 0);
  }

  rotuloLote(lote: LoteEstoqueDto): string {
    const nomeLote = lote.lote?.trim() || 'Sem lote';
    const unidade = this.unidadeProdutoSelecionado();
    const sufixoUnidade = unidade ? ` ${unidade}` : '';
    return `${nomeLote} — ${lote.quantidadeAtual}${sufixoUnidade}`;
  }

  saldoAposTexto(mov: MovimentacaoDto): string {
    if (
      mov.saldoLotePosterior !== null &&
      mov.saldoLotePosterior !== undefined
    ) {
      return `${mov.saldoLotePosterior} (total: ${mov.saldoPosterior})`;
    }
    return String(mov.saldoPosterior);
  }

  fecharDialog(): void {
    this.dialog.set(null);
    this.movimentacaoOrigemId.set(null);
    this.produtoSelecionadoOpcao.set(null);
  }

  abrir(tipo: MovTipo, item?: SaldoEstoqueDto): void {
    this.selecionado.set(item ?? null);
    this.erroForm.set(null);
    this.movimentacaoOrigemId.set(null);
    this.lotesProdutoSelecionado.set([]);
    this.unidadeProdutoSelecionado.set('');
    this.produtoSelecionadoOpcao.set(
      item
        ? {
            value: item.produtoId,
            label: `${item.nome} (${item.codigo})${item.situacao === 'Inativo' ? ' · Inativo' : ''}`,
          }
        : null,
    );
    this.dialog.set(tipo);
    const id = item?.produtoId ?? '';
    const hoje = new Date().toISOString().slice(0, 10);

    this.ignorarMudancaForm = true;
    try {
      if (tipo === 'entrada') {
        this.formEntrada.reset({
          produtoId: id,
          lote: '',
          quantidade: 1,
          motivo: 'Reposicao',
          data: hoje,
          observacao: '',
        });
      }
      if (tipo === 'saida') {
        this.formSaida.reset({
          produtoId: id,
          lote: '',
          quantidade: 1,
          motivo: 'Uso',
          data: hoje,
          observacao: '',
        });
      }
      if (tipo === 'ajuste') {
        this.formAjuste.reset({
          produtoId: id,
          tipoAjuste: 'Acrescentar',
          lote: '',
          quantidade: 1,
          justificativa: '',
          data: hoje,
          observacao: '',
        });
      }
      if (tipo === 'historico') {
        this.histPagina.set(1);
        this.histTotal.set(0);
        this.histFiltro.reset({
          produtoId: id,
          tipo: '',
          lote: '',
          periodoInicial: '',
          periodoFinal: '',
        });
      }
    } finally {
      this.ignorarMudancaForm = false;
    }

    if (tipo === 'entrada' || tipo === 'saida' || tipo === 'ajuste') {
      this.carregarLotesProduto(id, tipo);
    }
    if (tipo === 'historico') {
      this.carregarHistorico();
    }
  }

  filtrarHistorico(): void {
    this.histPagina.set(1);
    this.carregarHistorico();
  }

  limparHistorico(): void {
    this.produtoSelecionadoOpcao.set(null);
    this.histFiltro.reset({
      produtoId: '',
      tipo: '',
      lote: '',
      periodoInicial: '',
      periodoFinal: '',
    });
    this.histPagina.set(1);
    this.carregarHistorico();
  }

  irParaPaginaHistorico(pagina: number): void {
    this.histPagina.set(pagina);
    this.carregarHistorico();
  }

  carregarHistorico(): void {
    this.erroForm.set(null);
    const f = this.histFiltro.getRawValue();
    this.api
      .movimentacoes({
        produtoId: f.produtoId || undefined,
        tipo: f.tipo || undefined,
        lote: f.lote.trim() || undefined,
        periodoInicial: f.periodoInicial || undefined,
        periodoFinal: f.periodoFinal || undefined,
        page: this.histPagina(),
        limit: this.tamanhoPagina,
      })
      .subscribe({
        next: (res) => {
          const paginaRecuada = resolverPaginaAposListagem(
            this.histPagina(),
            res.movimentacoes.length,
            res,
          );
          if (paginaRecuada !== null) {
            this.histPagina.set(paginaRecuada);
            this.carregarHistorico();
            return;
          }
          if (res.total === 0) {
            this.histPagina.set(1);
          }
          this.movs.set(res.movimentacoes);
          this.histTotal.set(res.total);
        },
        error: (err) => this.erroForm.set(mensagemErroApi(err)),
      });
  }

  salvarEntrada(): void {
    this.formEntrada.markAllAsTouched();
    if (this.formEntrada.invalid || this.salvando()) return;
    const v = this.formEntrada.getRawValue();
    this.salvando.set(true);
    this.erroForm.set(null);
    this.api
      .entrada({
        produtoId: v.produtoId,
        lote: v.lote.trim() || undefined,
        quantidade: Number(v.quantidade),
        motivo: v.motivo,
        data: v.data || undefined,
        observacao: v.observacao.trim() || undefined,
      })
      .subscribe({
        next: () => this.ok(),
        error: (err) => this.fail(err),
      });
  }

  salvarSaida(): void {
    this.formSaida.markAllAsTouched();
    if (this.formSaida.invalid || this.salvando()) return;
    const v = this.formSaida.getRawValue();
    if (this.lotesProdutoSelecionado().length === 0) {
      this.erroForm.set('Não há saldo disponível em lote para saída.');
      return;
    }
    if (v.lote === LOTE_NAO_SELECIONADO) {
      this.erroForm.set('Selecione o lote para registrar a saída.');
      return;
    }
    if (Number(v.quantidade) > this.saldoSaida()) {
      this.erroForm.set('Quantidade superior ao saldo disponível no lote.');
      return;
    }
    this.salvando.set(true);
    this.erroForm.set(null);
    this.api
      .saida({
        produtoId: v.produtoId,
        lote: v.lote.trim() || undefined,
        quantidade: Number(v.quantidade),
        motivo: v.motivo,
        data: v.data || undefined,
        observacao: v.observacao.trim() || undefined,
      })
      .subscribe({
        next: () => this.ok(),
        error: (err) => this.fail(err),
      });
  }

  salvarAjuste(): void {
    this.formAjuste.markAllAsTouched();
    if (this.formAjuste.invalid || this.salvando()) return;
    const v = this.formAjuste.getRawValue();
    if (v.tipoAjuste === 'Reduzir') {
      if (this.lotesProdutoSelecionado().length === 0) {
        this.erroForm.set('Não há saldo disponível em lote para redução.');
        return;
      }
      if (v.lote === LOTE_NAO_SELECIONADO) {
        this.erroForm.set('Selecione o lote para reduzir o estoque.');
        return;
      }
      if (Number(v.quantidade) > this.saldoAjusteReducao()) {
        this.erroForm.set('Quantidade superior ao saldo disponível no lote.');
        return;
      }
    }
    const origemId = this.movimentacaoOrigemId() || undefined;
    const loteTrimmed =
      v.lote === LOTE_NAO_SELECIONADO ? undefined : v.lote.trim();
    const loteEnvio = origemId ? loteTrimmed : loteTrimmed || undefined;
    this.salvando.set(true);
    this.erroForm.set(null);
    this.api
      .ajuste({
        produtoId: v.produtoId,
        tipoAjuste: v.tipoAjuste,
        lote: loteEnvio,
        movimentacaoOrigemId: origemId,
        quantidade: Number(v.quantidade),
        justificativa: v.justificativa.trim(),
        data: v.data || undefined,
        observacao: v.observacao.trim() || undefined,
      })
      .subscribe({
        next: () => this.ok(),
        error: (err) => this.fail(err),
      });
  }

  ajustarDeHistorico(mov: MovimentacaoDto): void {
    this.erroForm.set(null);
    this.selecionado.set(null);
    this.movimentacaoOrigemId.set(mov.id);
    this.lotesProdutoSelecionado.set([]);
    this.unidadeProdutoSelecionado.set(mov.unidadeMedida ?? '');
    this.produtoSelecionadoOpcao.set({
      value: mov.produtoId,
      label: `${mov.produtoNome} (${mov.produtoCodigo})`,
    });
    this.dialog.set('ajuste');

    const loteInicial = mov.lote ?? '';
    this.ignorarMudancaForm = true;
    try {
      this.formAjuste.reset({
        produtoId: mov.produtoId,
        tipoAjuste: 'Acrescentar',
        lote: loteInicial,
        quantidade: 1,
        justificativa: '',
        data: new Date().toISOString().slice(0, 10),
        observacao: '',
      });
    } finally {
      this.ignorarMudancaForm = false;
    }

    this.carregarLotesProduto(mov.produtoId, 'ajuste', loteInicial);
  }

  private carregarLotesProduto(
    produtoId: string,
    modo: ModalComLote,
    lotePreservado?: string,
  ): void {
    this.lotesProdutoSelecionado.set([]);
    this.unidadeProdutoSelecionado.set('');
    if (!produtoId) {
      return;
    }
    this.api.buscarSaldo(produtoId).subscribe({
      next: (saldo) => {
        if (this.dialog() !== modo || this.produtoIdDoModo(modo) !== produtoId) {
          return;
        }
        const lotes = (saldo.lotes ?? []).filter((l) => l.quantidadeAtual > 0);
        this.lotesProdutoSelecionado.set(lotes);
        this.unidadeProdutoSelecionado.set(saldo.unidadeMedida ?? '');

        if (modo === 'saida') {
          this.formSaida.controls.lote.setValue(
            this.resolverValorInicialLoteSelect(lotes),
          );
        } else if (
          modo === 'ajuste' &&
          this.formAjuste.controls.tipoAjuste.value === 'Reduzir'
        ) {
          this.formAjuste.controls.lote.setValue(
            this.resolverValorInicialLoteSelect(lotes, lotePreservado),
          );
        }
      },
      error: (err) => {
        if (this.dialog() !== modo || this.produtoIdDoModo(modo) !== produtoId) {
          return;
        }
        this.lotesProdutoSelecionado.set([]);
        this.erroForm.set(mensagemErroApi(err));
      },
    });
  }

  private produtoIdDoModo(modo: ModalComLote): string {
    switch (modo) {
      case 'entrada':
        return this.formEntrada.controls.produtoId.value;
      case 'saida':
        return this.formSaida.controls.produtoId.value;
      case 'ajuste':
        return this.formAjuste.controls.produtoId.value;
    }
  }

  private resolverValorInicialLoteSelect(
    lotes: LoteEstoqueDto[],
    lotePreferido?: string,
  ): string {
    if (lotes.length === 0) {
      return '';
    }
    if (lotes.length === 1) {
      return lotes[0].lote ?? '';
    }
    if (lotePreferido !== undefined) {
      const pref = lotePreferido.trim();
      if (lotes.some((l) => (l.lote ?? '') === pref)) {
        return pref;
      }
    }
    return LOTE_NAO_SELECIONADO;
  }

  private ajustarLoteParaTipoAjuste(tipoAjuste: string): void {
    const atual = this.formAjuste.controls.lote.value;
    if (tipoAjuste === 'Acrescentar') {
      if (atual === LOTE_NAO_SELECIONADO) {
        this.formAjuste.controls.lote.setValue('');
      }
      return;
    }
    const lotes = this.lotesProdutoSelecionado();
    const lotePreferido =
      atual !== LOTE_NAO_SELECIONADO &&
      (atual || (atual === '' && this.movimentacaoOrigemId() !== null))
        ? atual
        : undefined;
    this.formAjuste.controls.lote.setValue(
      this.resolverValorInicialLoteSelect(lotes, lotePreferido),
    );
  }

  private calcularSaldoLote(produtoId: string, loteValor: string): number {
    if (!produtoId || loteValor === LOTE_NAO_SELECIONADO) {
      return 0;
    }
    const loteNormalizado = loteValor.trim() || null;
    const encontrado = this.lotesProdutoSelecionado().find(
      (item) => (item.lote ?? null) === loteNormalizado,
    );
    return encontrado?.quantidadeAtual ?? 0;
  }

  private ok(): void {
    this.salvando.set(false);
    this.fecharDialog();
    this.carregar();
  }

  private fail(err: unknown): void {
    this.salvando.set(false);
    this.erroForm.set(mensagemErroApi(err));
  }
}
