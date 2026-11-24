import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { mensagemErroApi } from '../../core/auth/api-error';
import { formatDate, statusTone } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { Dialog } from '../../shared/ui/dialog/dialog';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { FormField } from '../../shared/ui/form-field/form-field';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { ProdutoDto, ProdutosApi } from '../produtos/produtos.api';
import {
  EstoqueApi,
  MovimentacaoDto,
  SaldoEstoqueDto,
} from './estoque.api';

type MovTipo = 'entrada' | 'saida' | 'ajuste' | 'historico' | null;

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
  ],
  templateUrl: './estoque.page.html',
  styleUrl: './estoque.page.css',
})
export class EstoquePage implements OnInit {
  private readonly api = inject(EstoqueApi);
  private readonly produtosApi = inject(ProdutosApi);
  private readonly fb = inject(FormBuilder);

  readonly tone = statusTone;
  readonly fmtDate = formatDate;

  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly erroForm = signal<string | null>(null);
  readonly itens = signal<SaldoEstoqueDto[]>([]);
  readonly totalBaixo = signal(0);
  readonly nome = signal('');
  readonly soBaixo = signal(false);
  readonly ativos = signal<ProdutoDto[]>([]);

  readonly dialog = signal<MovTipo>(null);
  readonly selecionado = signal<SaldoEstoqueDto | null>(null);
  readonly movs = signal<MovimentacaoDto[]>([]);

  readonly formEntrada = this.fb.nonNullable.group({
    produtoId: ['', Validators.required],
    quantidade: [1, [Validators.required, Validators.min(0.0001)]],
    motivo: ['Reposicao', Validators.required],
    data: [new Date().toISOString().slice(0, 10)],
    observacao: [''],
  });

  readonly formSaida = this.fb.nonNullable.group({
    produtoId: ['', Validators.required],
    quantidade: [1, [Validators.required, Validators.min(0.0001)]],
    motivo: ['Uso', Validators.required],
    data: [new Date().toISOString().slice(0, 10)],
    observacao: [''],
  });

  readonly formAjuste = this.fb.nonNullable.group({
    produtoId: ['', Validators.required],
    tipoAjuste: ['Acrescentar', Validators.required],
    quantidade: [1, [Validators.required, Validators.min(0.0001)]],
    justificativa: ['', Validators.required],
    data: [new Date().toISOString().slice(0, 10)],
    observacao: [''],
  });

  readonly histFiltro = this.fb.nonNullable.group({
    produtoId: [''],
    tipo: [''],
    periodoInicial: [''],
    periodoFinal: [''],
  });

  readonly saldoSaida = computed(() => {
    const id = this.formSaida.controls.produtoId.value;
    return this.itens().find((i) => i.produtoId === id)?.quantidadeAtual ?? 0;
  });

  ngOnInit(): void {
    this.carregar();
    this.produtosApi.listarAtivos().subscribe({
      next: (lista) => this.ativos.set(lista),
    });
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.api
      .listar({ nome: this.nome() || undefined, estoqueBaixo: this.soBaixo() })
      .subscribe({
        next: (res) => {
          this.itens.set(res.itens);
          this.totalBaixo.set(res.totalEstoqueBaixo);
          this.carregando.set(false);
        },
        error: (err) => {
          this.carregando.set(false);
          this.erro.set(mensagemErroApi(err));
        },
      });
  }

  filtrarBaixo(): void {
    this.soBaixo.set(true);
    this.carregar();
  }

  abrir(tipo: MovTipo, item?: SaldoEstoqueDto): void {
    this.selecionado.set(item ?? null);
    this.erroForm.set(null);
    this.dialog.set(tipo);
    const id = item?.produtoId ?? '';
    if (tipo === 'entrada') {
      this.formEntrada.reset({
        produtoId: id,
        quantidade: 1,
        motivo: 'Reposicao',
        data: new Date().toISOString().slice(0, 10),
        observacao: '',
      });
    }
    if (tipo === 'saida') {
      this.formSaida.reset({
        produtoId: id,
        quantidade: 1,
        motivo: 'Uso',
        data: new Date().toISOString().slice(0, 10),
        observacao: '',
      });
    }
    if (tipo === 'ajuste') {
      this.formAjuste.reset({
        produtoId: id,
        tipoAjuste: 'Acrescentar',
        quantidade: 1,
        justificativa: '',
        data: new Date().toISOString().slice(0, 10),
        observacao: '',
      });
    }
    if (tipo === 'historico') {
      this.histFiltro.reset({
        produtoId: id,
        tipo: '',
        periodoInicial: '',
        periodoFinal: '',
      });
      this.carregarHistorico();
    }
  }

  carregarHistorico(): void {
    const f = this.histFiltro.getRawValue();
    this.api
      .movimentacoes({
        produtoId: f.produtoId || undefined,
        tipo: f.tipo || undefined,
        periodoInicial: f.periodoInicial || undefined,
        periodoFinal: f.periodoFinal || undefined,
      })
      .subscribe({
        next: (res) => this.movs.set(res.movimentacoes),
        error: (err) => this.erroForm.set(mensagemErroApi(err)),
      });
  }

  salvarEntrada(): void {
    this.formEntrada.markAllAsTouched();
    if (this.formEntrada.invalid || this.salvando()) return;
    const v = this.formEntrada.getRawValue();
    this.salvando.set(true);
    this.api
      .entrada({
        produtoId: v.produtoId,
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
    if (Number(v.quantidade) > this.saldoSaida()) {
      this.erroForm.set('Quantidade superior ao saldo disponível.');
      return;
    }
    this.salvando.set(true);
    this.api
      .saida({
        produtoId: v.produtoId,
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
    this.salvando.set(true);
    this.api
      .ajuste({
        produtoId: v.produtoId,
        tipoAjuste: v.tipoAjuste,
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
    this.dialog.set('ajuste');
    this.formAjuste.reset({
      produtoId: mov.produtoId,
      tipoAjuste: 'Acrescentar',
      quantidade: 1,
      justificativa: '',
      data: new Date().toISOString().slice(0, 10),
      observacao: '',
    });
  }

  private ok(): void {
    this.salvando.set(false);
    this.dialog.set(null);
    this.carregar();
  }

  private fail(err: unknown): void {
    this.salvando.set(false);
    this.erroForm.set(mensagemErroApi(err));
  }
}
