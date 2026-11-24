import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { mensagemErroApi } from '../../core/auth/api-error';
import { formatCurrency, formatDateTime, statusTone } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog/confirm-dialog';
import { Dialog } from '../../shared/ui/dialog/dialog';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { FormField } from '../../shared/ui/form-field/form-field';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { OrcamentoDto, OrcamentosApi } from '../orcamentos/orcamentos.api';
import {
  AgendaApi,
  AgendamentoDto,
  SituacaoAgendamento,
} from './agenda.api';

@Component({
  selector: 'app-agenda-page',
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
    ConfirmDialog,
  ],
  templateUrl: './agenda.page.html',
  styleUrl: './agenda.page.css',
})
export class AgendaPage implements OnInit {
  private readonly api = inject(AgendaApi);
  private readonly orcamentosApi = inject(OrcamentosApi);
  private readonly fb = inject(FormBuilder);

  readonly money = formatCurrency;
  readonly dt = formatDateTime;
  readonly tone = statusTone;

  hora(value: string): string {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  readonly situacoes: SituacaoAgendamento[] = [
    'Agendado',
    'Em Andamento',
    'Concluido',
    'Cancelado',
  ];

  readonly referencia = signal(new Date());
  readonly diaSelecionado = signal<string | null>(null);
  readonly lista = signal<AgendamentoDto[]>([]);
  readonly aprovados = signal<OrcamentoDto[]>([]);
  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly erroForm = signal<string | null>(null);
  readonly dialogAberto = signal(false);
  readonly editando = signal<AgendamentoDto | null>(null);
  readonly excluirId = signal<string | null>(null);
  readonly orcamentoEscolhido = signal<OrcamentoDto | null>(null);

  readonly mesLabel = computed(() =>
    this.referencia().toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    }),
  );

  readonly form = this.fb.nonNullable.group({
    orcamentoId: ['', Validators.required],
    dataInicio: ['', Validators.required],
    descricaoServico: ['', Validators.required],
    situacao: ['Agendado' as SituacaoAgendamento],
  });

  ngOnInit(): void {
    this.carregar();
    this.orcamentosApi.aprovados().subscribe({
      next: (lista) => this.aprovados.set(lista),
    });
  }

  intervaloMes(): { inicio: string; fim: string } {
    const d = this.referencia();
    const inicio = new Date(d.getFullYear(), d.getMonth(), 1);
    const fim = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return {
      inicio: inicio.toISOString().slice(0, 10),
      fim: fim.toISOString().slice(0, 10),
    };
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    const { inicio, fim } = this.intervaloMes();
    this.api
      .listar({
        data: this.diaSelecionado() || undefined,
        dataInicio: this.diaSelecionado() ? undefined : inicio,
        dataFim: this.diaSelecionado() ? undefined : fim,
      })
      .subscribe({
        next: (res) => {
          this.lista.set(res.agendamentos);
          this.carregando.set(false);
        },
        error: (err) => {
          this.carregando.set(false);
          this.erro.set(mensagemErroApi(err));
        },
      });
  }

  mesAnterior(): void {
    const d = this.referencia();
    this.referencia.set(new Date(d.getFullYear(), d.getMonth() - 1, 1));
    this.diaSelecionado.set(null);
    this.carregar();
  }

  mesProximo(): void {
    const d = this.referencia();
    this.referencia.set(new Date(d.getFullYear(), d.getMonth() + 1, 1));
    this.diaSelecionado.set(null);
    this.carregar();
  }

  selecionarDia(dia: string): void {
    this.diaSelecionado.set(dia || null);
    this.carregar();
  }

  abrirNovo(): void {
    this.editando.set(null);
    this.orcamentoEscolhido.set(null);
    this.erroForm.set(null);
    this.form.reset({
      orcamentoId: '',
      dataInicio: '',
      descricaoServico: '',
      situacao: 'Agendado',
    });
    this.form.controls.orcamentoId.enable();
    this.dialogAberto.set(true);
  }

  abrirEditar(a: AgendamentoDto): void {
    this.editando.set(a);
    this.erroForm.set(null);
    const local = a.dataInicio.slice(0, 16);
    this.form.reset({
      orcamentoId: a.orcamentoId,
      dataInicio: local,
      descricaoServico: a.descricaoServico,
      situacao: a.situacao,
    });
    this.form.controls.orcamentoId.disable();
    this.dialogAberto.set(true);
  }

  onOrcamentoChange(id: string): void {
    const o = this.aprovados().find((x) => x.id === id) ?? null;
    this.orcamentoEscolhido.set(o);
    if (o) {
      this.form.controls.descricaoServico.setValue(
        o.descricaoObra?.trim() || o.tipoServico,
      );
    }
  }

  salvar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.salvando()) return;
    const v = this.form.getRawValue();
    const iso = new Date(v.dataInicio).toISOString();
    this.salvando.set(true);
    this.erroForm.set(null);

    const edit = this.editando();
    if (!edit) {
      this.api
        .criar({
          orcamentoId: v.orcamentoId,
          dataInicio: iso,
          descricaoServico: v.descricaoServico.trim(),
        })
        .subscribe({
          next: () => {
            this.salvando.set(false);
            this.dialogAberto.set(false);
            this.carregar();
            this.orcamentosApi.aprovados().subscribe({
              next: (lista) => this.aprovados.set(lista),
            });
          },
          error: (err) => {
            this.salvando.set(false);
            this.erroForm.set(mensagemErroApi(err));
          },
        });
      return;
    }

    this.api
      .atualizar(edit.id, {
        dataInicio: iso,
        descricaoServico: v.descricaoServico.trim(),
        situacao: v.situacao,
      })
      .subscribe({
        next: () => {
          this.salvando.set(false);
          this.dialogAberto.set(false);
          this.carregar();
        },
        error: (err) => {
          this.salvando.set(false);
          this.erroForm.set(mensagemErroApi(err));
        },
      });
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
