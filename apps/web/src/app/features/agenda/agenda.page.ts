import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  FormBuilder,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  Observable,
  Subject,
  Subscription,
  catchError,
  debounceTime,
  map,
  of,
  switchMap,
} from 'rxjs';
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
import {
  cpfCnpjOpcionalValidator,
  formatarCpfCnpj,
  formatarTelefone,
  lerRetornoCalculo,
  limparRetornoCalculo,
  salvarRetornoCalculo,
  telefoneBrValidator,
} from '../orcamentos/orcamento-validadores';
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
    FormsModule,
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
    Pagination,
    SearchableSelect,
  ],
  templateUrl: './agenda.page.html',
  styleUrl: './agenda.page.css',
})
export class AgendaPage implements OnInit, OnDestroy {
  private readonly api = inject(AgendaApi);
  private readonly orcamentosApi = inject(OrcamentosApi);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly filtroTexto$ = new Subject<void>();
  private readonly busca$ = new Subject<void>();
  private readonly subs = new Subscription();

  readonly money = formatCurrency;
  readonly dt = formatDateTime;
  readonly tone = statusTone;

  readonly situacoes: SituacaoAgendamento[] = [
    'Agendado',
    'Em Andamento',
    'Concluido',
    'Cancelado',
  ];

  readonly referencia = signal(new Date());
  readonly diaSelecionado = signal<string | null>(null);
  filtroCliente = '';
  filtroSituacao: SituacaoAgendamento | '' = '';

  readonly lista = signal<AgendamentoDto[]>([]);
  readonly total = signal(0);
  readonly pagina = signal(1);
  readonly tamanhoPagina = PAGINA_TAMANHO_PADRAO;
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
    clienteNome: [''],
    clienteTelefone: ['', [telefoneBrValidator]],
    clienteCpfCnpj: ['', [cpfCnpjOpcionalValidator]],
    enderecoObra: [''],
    dataInicio: ['', Validators.required],
    dataFimPrevisao: [''],
    equipeOuInstalador: [''],
    descricaoServico: ['', Validators.required],
    situacao: ['Agendado' as SituacaoAgendamento],
  });

  ngOnInit(): void {
    this.subs.add(
      this.filtroTexto$.pipe(debounceTime(300)).subscribe(() => {
        this.pagina.set(1);
        this.busca$.next();
      }),
    );

    this.subs.add(
      this.busca$
        .pipe(
          switchMap(() => {
            this.carregando.set(true);
            this.erro.set(null);
            const dia = this.diaSelecionado();
            const intervalo = dia ? this.intervaloDia(dia) : this.intervaloMes();
            return this.api
              .listar({
                dataInicio: intervalo.inicio,
                dataFim: intervalo.fim,
                cliente: this.filtroCliente || undefined,
                situacao: this.filtroSituacao || undefined,
                page: this.pagina(),
                limit: this.tamanhoPagina,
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
          if (!res) {
            this.carregando.set(false);
            return;
          }
          const paginaRecuada = resolverPaginaAposListagem(
            this.pagina(),
            res.agendamentos.length,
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
          this.lista.set(res.agendamentos);
          this.total.set(res.total);
          this.carregando.set(false);
        }),
    );

    this.carregar();
    this.processarRetornoCalculadora();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  hora(value: string): string {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  diaCurto(value: string): string {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  intervaloMes(): { inicio: string; fim: string } {
    const d = this.referencia();
    const inicio = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
    const fim = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
    return {
      inicio: inicio.toISOString(),
      fim: fim.toISOString(),
    };
  }

  private intervaloDia(diaIso: string): { inicio: string; fim: string } {
    const [y, m, d] = diaIso.split('-').map(Number);
    const inicio = new Date(y, m - 1, d, 0, 0, 0, 0);
    const fim = new Date(y, m - 1, d, 23, 59, 59, 999);
    return {
      inicio: inicio.toISOString(),
      fim: fim.toISOString(),
    };
  }

  private toLocalDateTimeInput(value: string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  carregar(): void {
    this.busca$.next();
  }

  aplicarFiltros(): void {
    this.pagina.set(1);
    this.carregar();
  }

  aoAlterarFiltroTexto(): void {
    this.filtroTexto$.next();
  }

  readonly carregarOrcamentosAprovados = (
    termo: string,
  ): Observable<SearchableSelectResult<OrcamentoDto>> =>
    this.orcamentosApi
      .aprovados({ busca: termo, limit: SELETOR_LIMITE_PADRAO })
      .pipe(
        map((res) => ({
          items: res.itens.map((o) => ({
            value: o.id,
            label: `#${o.numero} — ${o.cliente.nome} (${this.money(o.valorTotal)})`,
            sublabel: o.tipoServico,
            data: o,
          })),
          total: res.total,
        })),
      );

  limparFiltros(): void {
    this.diaSelecionado.set(null);
    this.filtroCliente = '';
    this.filtroSituacao = '';
    this.pagina.set(1);
    this.carregar();
  }

  mesAnterior(): void {
    const d = this.referencia();
    this.referencia.set(new Date(d.getFullYear(), d.getMonth() - 1, 1));
    this.diaSelecionado.set(null);
    this.pagina.set(1);
    this.carregar();
  }

  mesProximo(): void {
    const d = this.referencia();
    this.referencia.set(new Date(d.getFullYear(), d.getMonth() + 1, 1));
    this.diaSelecionado.set(null);
    this.pagina.set(1);
    this.carregar();
  }

  selecionarDia(dia: string): void {
    this.diaSelecionado.set(dia || null);
    this.pagina.set(1);
    this.carregar();
  }

  irParaPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.carregar();
  }

  abrirNovo(): void {
    this.editando.set(null);
    this.orcamentoEscolhido.set(null);
    this.erroForm.set(null);
    this.form.controls.clienteNome.clearValidators();
    this.form.controls.enderecoObra.clearValidators();
    this.form.controls.clienteTelefone.setValidators([
      Validators.required,
      telefoneBrValidator,
    ]);
    this.form.reset({
      orcamentoId: '',
      clienteNome: '',
      clienteTelefone: '',
      clienteCpfCnpj: '',
      enderecoObra: '',
      dataInicio: '',
      dataFimPrevisao: '',
      equipeOuInstalador: '',
      descricaoServico: '',
      situacao: 'Agendado',
    });
    this.form.controls.orcamentoId.enable();
    this.form.updateValueAndValidity();
    this.dialogAberto.set(true);
  }

  abrirEditar(a: AgendamentoDto): void {
    this.editando.set(a);
    this.orcamentoEscolhido.set(null);
    this.erroForm.set(null);
    this.form.controls.clienteNome.setValidators([Validators.required]);
    this.form.controls.enderecoObra.setValidators([Validators.required]);
    this.form.controls.clienteTelefone.setValidators([
      Validators.required,
      telefoneBrValidator,
    ]);
    this.form.reset({
      orcamentoId: a.orcamentoId,
      clienteNome: a.clienteNome,
      clienteTelefone: formatarTelefone(a.clienteTelefone),
      clienteCpfCnpj: a.clienteCpfCnpj ? formatarCpfCnpj(a.clienteCpfCnpj) : '',
      enderecoObra: a.enderecoObra,
      dataInicio: this.toLocalDateTimeInput(a.dataInicio),
      dataFimPrevisao: this.toLocalDateTimeInput(a.dataFimPrevisao),
      equipeOuInstalador: a.equipeOuInstalador ?? '',
      descricaoServico: a.descricaoServico,
      situacao: a.situacao,
    });
    this.form.controls.orcamentoId.disable();
    this.form.updateValueAndValidity();
    this.dialogAberto.set(true);
  }

  onOrcamentoSelecionado(
    opt: SearchableSelectOption<OrcamentoDto> | null,
  ): void {
    const o = opt?.data ?? null;
    this.orcamentoEscolhido.set(o);
    if (o) {
      this.form.patchValue({
        descricaoServico: o.descricaoObra?.trim() || o.tipoServico,
        clienteTelefone: o.cliente.telefone
          ? formatarTelefone(o.cliente.telefone)
          : '',
        clienteCpfCnpj: o.cliente.cpfCnpj
          ? formatarCpfCnpj(o.cliente.cpfCnpj)
          : '',
      });
    }
  }

  aoDigitarTelefone(event: Event): void {
    const input = event.target as HTMLInputElement;
    const formatado = formatarTelefone(input.value);
    this.form.controls.clienteTelefone.setValue(formatado, {
      emitEvent: false,
    });
    input.value = formatado;
  }

  aoDigitarCpfCnpj(event: Event): void {
    const input = event.target as HTMLInputElement;
    const formatado = formatarCpfCnpj(input.value);
    this.form.controls.clienteCpfCnpj.setValue(formatado, {
      emitEvent: false,
    });
    input.value = formatado;
  }

  erroCampo(
    campo:
      | 'orcamentoId'
      | 'clienteNome'
      | 'clienteTelefone'
      | 'clienteCpfCnpj'
      | 'enderecoObra'
      | 'dataInicio'
      | 'descricaoServico',
  ): string | undefined {
    const ctrl = this.form.controls[campo];
    if (!ctrl.touched && !ctrl.dirty) return undefined;
    if (ctrl.hasError('required')) return 'Campo obrigatório.';
    if (ctrl.hasError('telefoneInvalido')) {
      return 'Informe um telefone válido com DDD, ex.: (11) 98765-4321.';
    }
    if (ctrl.hasError('cpfCnpjInvalido')) {
      return 'Informe um CPF (000.000.000-00) ou CNPJ válido.';
    }
    return undefined;
  }

  alterarCalculoMateriais(): void {
    const edit = this.editando();
    if (!edit) return;
    salvarRetornoCalculo({
      origem: 'agendamento',
      agendamentoId: edit.id,
      orcamentoId: edit.orcamentoId,
      rascunhoForm: this.form.getRawValue(),
      criadoEm: Date.now(),
    });
    this.orcamentosApi.buscar(edit.orcamentoId).subscribe({
      next: (o) => {
        void this.router.navigate(['/calculadora'], {
          queryParams: o.calculoMateriaisId
            ? { calculoId: o.calculoMateriaisId }
            : undefined,
        });
      },
      error: () => {
        void this.router.navigate(['/calculadora']);
      },
    });
  }

  private processarRetornoCalculadora(): void {
    const agendamentoId =
      this.route.snapshot.queryParamMap.get('agendamentoId');
    const calculoId = this.route.snapshot.queryParamMap.get('calculoId');
    if (!agendamentoId || !calculoId) {
      return;
    }

    const retorno = lerRetornoCalculo();
    const rascunho =
      retorno?.origem === 'agendamento' &&
      retorno.agendamentoId === agendamentoId
        ? retorno.rascunhoForm
        : undefined;
    limparRetornoCalculo();

    this.salvando.set(true);
    this.api.atualizar(agendamentoId, { calculoMateriaisId: calculoId }).subscribe({
      next: (atualizado) => {
        this.salvando.set(false);
        this.abrirEditar(atualizado);
        if (rascunho) {
          this.form.patchValue(rascunho);
        }
        this.alinharCalendarioPara(atualizado.dataInicio);
        this.carregar();
        void this.router.navigate(['/agenda'], { replaceUrl: true });
      },
      error: (err) => {
        this.salvando.set(false);
        this.erro.set(mensagemErroApi(err));
        void this.router.navigate(['/agenda'], { replaceUrl: true });
      },
    });
  }

  private alinharCalendarioPara(dataIso: string): void {
    const anterior = this.referencia();
    const data = new Date(dataIso);
    const mudouMes =
      !Number.isNaN(data.getTime()) &&
      (anterior.getFullYear() !== data.getFullYear() ||
        anterior.getMonth() !== data.getMonth());
    if (!Number.isNaN(data.getTime())) {
      this.referencia.set(new Date(data.getFullYear(), data.getMonth(), 1));
    }
    if (mudouMes || this.diaSelecionado() !== null) {
      this.pagina.set(1);
    }
    this.diaSelecionado.set(null);
  }

  cancelarEdicao(): void {
    limparRetornoCalculo();
    this.erroForm.set(null);
    this.dialogAberto.set(false);
    void this.router.navigate(['/agenda'], { replaceUrl: true });
  }

  salvar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.salvando()) return;
    const v = this.form.getRawValue();
    const dataInicioDate = new Date(v.dataInicio);
    if (Number.isNaN(dataInicioDate.getTime())) {
      this.erroForm.set('Data de início inválida.');
      return;
    }
    const iso = dataInicioDate.toISOString();
    const fimIso = v.dataFimPrevisao
      ? new Date(v.dataFimPrevisao).toISOString()
      : undefined;

    this.salvando.set(true);
    this.erroForm.set(null);

    const edit = this.editando();
    if (!edit) {
      this.api
        .criar({
          orcamentoId: v.orcamentoId,
          dataInicio: iso,
          dataFimPrevisao: fimIso,
          descricaoServico: v.descricaoServico.trim(),
          equipeOuInstalador: v.equipeOuInstalador.trim() || undefined,
          clienteTelefone: v.clienteTelefone.trim() || undefined,
          clienteCpfCnpj: v.clienteCpfCnpj.trim() || undefined,
        })
        .subscribe({
          next: (criado) => {
            limparRetornoCalculo();
            this.salvando.set(false);
            this.dialogAberto.set(false);
            this.filtroCliente = '';
            this.filtroSituacao = '';
            this.pagina.set(1);
            this.alinharCalendarioPara(criado.dataInicio);
            this.carregar();
            void this.router.navigate(['/agenda'], { replaceUrl: true });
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
        clienteNome: v.clienteNome.trim(),
        clienteTelefone: v.clienteTelefone.trim(),
        clienteCpfCnpj: v.clienteCpfCnpj.trim(),
        enderecoObra: v.enderecoObra.trim(),
        dataInicio: iso,
        dataFimPrevisao: fimIso ?? null,
        equipeOuInstalador: v.equipeOuInstalador.trim(),
        descricaoServico: v.descricaoServico.trim(),
        situacao: v.situacao,
      })
      .subscribe({
        next: (atualizado) => {
          limparRetornoCalculo();
          this.salvando.set(false);
          this.dialogAberto.set(false);
          this.alinharCalendarioPara(atualizado.dataInicio);
          this.carregar();
          void this.router.navigate(['/agenda'], { replaceUrl: true });
        },
        error: (err) => {
          this.salvando.set(false);
          this.erroForm.set(mensagemErroApi(err));
        },
      });
  }

  podeExcluir(a: AgendamentoDto): boolean {
    return a.situacao !== 'Em Andamento' && a.situacao !== 'Concluido';
  }

  pedirExcluir(a: AgendamentoDto): void {
    if (!this.podeExcluir(a)) {
      return;
    }
    this.excluirId.set(a.id);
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
