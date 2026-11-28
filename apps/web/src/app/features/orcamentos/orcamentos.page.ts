import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, Subscription, catchError, debounceTime, of, switchMap } from 'rxjs';
import { mensagemErroApi } from '../../core/auth/api-error';
import { formatCurrency, formatDate, statusTone } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog/confirm-dialog';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { OrcamentoDto, OrcamentosApi, SituacaoOrcamento } from './orcamentos.api';

@Component({
  selector: 'app-orcamentos-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    PageHeader,
    Button,
    Alert,
    LoadingState,
    EmptyState,
    StatusBadge,
    ConfirmDialog,
  ],
  templateUrl: './orcamentos.page.html',
  styleUrl: './orcamentos.page.css',
})
export class OrcamentosPage implements OnInit, OnDestroy {
  private readonly api = inject(OrcamentosApi);
  private readonly router = inject(Router);
  private readonly filtroTexto$ = new Subject<void>();
  private readonly busca$ = new Subject<void>();
  private readonly subs = new Subscription();

  readonly money = formatCurrency;
  readonly date = formatDate;
  readonly tone = statusTone;
  readonly situacoes: SituacaoOrcamento[] = [
    'Rascunho',
    'Emitido',
    'Aprovado',
    'Reprovado',
    'Cancelado',
  ];

  readonly carregando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly lista = signal<OrcamentoDto[]>([]);
  readonly total = signal(0);

  numero = '';
  cliente = '';
  periodoInicial = '';
  periodoFinal = '';
  situacao: SituacaoOrcamento | '' = '';

  readonly excluirId = signal<string | null>(null);

  ngOnInit(): void {
    this.subs.add(
      this.filtroTexto$.pipe(debounceTime(300)).subscribe(() => {
        this.busca$.next();
      }),
    );

    this.subs.add(
      this.busca$
        .pipe(
          switchMap(() => {
            this.carregando.set(true);
            this.erro.set(null);
            const num =
              this.numero !== '' && this.numero !== null && this.numero !== undefined
                ? Number(this.numero)
                : undefined;
            return this.api
              .listar({
                numero: num !== undefined && !Number.isNaN(num) ? num : undefined,
                cliente: this.cliente || undefined,
                periodoInicial: this.periodoInicial || undefined,
                periodoFinal: this.periodoFinal || undefined,
                situacao: this.situacao || undefined,
              })
              .pipe(
                catchError((err) => {
                  this.erro.set(mensagemErroApi(err));
                  return of(null);
                }),
              );
          }),
        )
        .subscribe((res) => {
          this.carregando.set(false);
          if (res) {
            this.lista.set(res.orcamentos);
            this.total.set(res.total);
          }
        }),
    );

    this.carregar();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  carregar(): void {
    this.busca$.next();
  }

  aoAlterarFiltroTexto(): void {
    this.filtroTexto$.next();
  }

  limpar(): void {
    this.numero = '';
    this.cliente = '';
    this.periodoInicial = '';
    this.periodoFinal = '';
    this.situacao = '';
    this.carregar();
  }

  podeExcluir(o: OrcamentoDto): boolean {
    return !o.possuiAgendamento;
  }

  editar(id: string): void {
    void this.router.navigate(['/orcamentos', id]);
  }

  pedirExcluir(o: OrcamentoDto): void {
    if (!this.podeExcluir(o)) {
      return;
    }
    this.excluirId.set(o.id);
  }

  confirmarExcluir(): void {
    const id = this.excluirId();
    if (!id) return;
    this.api.excluir(id).subscribe({
      next: () => {
        this.excluirId.set(null);
        this.carregar();
      },
      error: (err) => {
        this.excluirId.set(null);
        this.erro.set(mensagemErroApi(err));
      },
    });
  }
}
