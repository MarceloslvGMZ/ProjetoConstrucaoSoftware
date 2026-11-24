import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
export class OrcamentosPage implements OnInit {
  private readonly api = inject(OrcamentosApi);
  private readonly router = inject(Router);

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
    this.carregar();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.api
      .listar({
        numero: this.numero ? Number(this.numero) : undefined,
        cliente: this.cliente || undefined,
        periodoInicial: this.periodoInicial || undefined,
        periodoFinal: this.periodoFinal || undefined,
        situacao: this.situacao || undefined,
      })
      .subscribe({
        next: (res) => {
          this.lista.set(res.orcamentos);
          this.total.set(res.total);
          this.carregando.set(false);
        },
        error: (err) => {
          this.carregando.set(false);
          this.erro.set(mensagemErroApi(err));
        },
      });
  }

  limpar(): void {
    this.numero = '';
    this.cliente = '';
    this.periodoInicial = '';
    this.periodoFinal = '';
    this.situacao = '';
    this.carregar();
  }

  editar(id: string): void {
    void this.router.navigate(['/orcamentos', id]);
  }

  pedirExcluir(id: string): void {
    this.excluirId.set(id);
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
