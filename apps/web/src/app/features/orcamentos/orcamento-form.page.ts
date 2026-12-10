import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, map } from 'rxjs';
import { mensagemErroApi } from '../../core/auth/api-error';
import { formatCurrency, formatDate } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { FormField } from '../../shared/ui/form-field/form-field';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import { Panel } from '../../shared/ui/panel/panel';
import {
  SearchableSelect,
  SearchableSelectOption,
  SearchableSelectResult,
} from '../../shared/ui/searchable-select/searchable-select';
import { SELETOR_LIMITE_PADRAO } from '../../shared/ui/searchable-select/seletor-api';
import { CalculoDto, CalculosApi } from '../calculadora/calculos.api';
import {
  cpfCnpjOpcionalValidator,
  formatarCpfCnpj,
  formatarTelefone,
  lerRetornoCalculo,
  limparRetornoCalculo,
  salvarRetornoCalculo,
  telefoneBrValidator,
} from './orcamento-validadores';
import {
  OrcamentoDto,
  OrcamentosApi,
  SituacaoOrcamento,
} from './orcamentos.api';

@Component({
  selector: 'app-orcamento-form-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    PageHeader,
    Button,
    FormField,
    Panel,
    Alert,
    LoadingState,
    SearchableSelect,
  ],
  templateUrl: './orcamento-form.page.html',
  styleUrl: './orcamento-form.page.css',
})
export class OrcamentoFormPage implements OnInit {
  readonly id = input<string | undefined>();

  private readonly api = inject(OrcamentosApi);
  private readonly calculosApi = inject(CalculosApi);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly money = formatCurrency;
  readonly situacoes: SituacaoOrcamento[] = [
    'Rascunho',
    'Emitido',
    'Aprovado',
    'Reprovado',
    'Cancelado',
  ];

  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly calculoSelecionado = signal<CalculoDto | null>(null);
  readonly calculoSelecionadoOpcao = computed<
    SearchableSelectOption<CalculoDto> | null
  >(() => {
    const c = this.calculoSelecionado();
    return c ? { value: c.id, label: this.rotuloCalculo(c), data: c } : null;
  });
  readonly orcamento = signal<OrcamentoDto | null>(null);

  readonly carregarCalculos = (
    termo: string,
  ): Observable<SearchableSelectResult<CalculoDto>> =>
    this.calculosApi
      .listar({ busca: termo, limit: SELETOR_LIMITE_PADRAO })
      .pipe(
        map((res) => ({
          items: res.itens.map((c) => ({
            value: c.id,
            label: this.rotuloCalculo(c),
            data: c,
          })),
          total: res.total,
        })),
      );

  readonly form = this.fb.nonNullable.group({
    calculoMateriaisId: ['', Validators.required],
    nome: ['', Validators.required],
    telefone: ['', [telefoneBrValidator]],
    enderecoObra: ['', Validators.required],
    cpfCnpj: ['', [cpfCnpjOpcionalValidator]],
    valorMaoDeObra: [0, [Validators.required, Validators.min(0)]],
    valorDesconto: [0, [Validators.min(0)]],
    validadeDias: [15, [Validators.min(1)]],
    situacao: ['Emitido' as SituacaoOrcamento, Validators.required],
    emitirImediatamente: [true],
  });

  ngOnInit(): void {
    const id = this.id();
    const calculoId = this.route.snapshot.queryParamMap.get('calculoId');

    // Intercepta retorno da página de calcular materiais sem modificar a calculadora
    if (!id && calculoId) {
      const retorno = lerRetornoCalculo();
      if (retorno?.origem === 'agendamento' && retorno.agendamentoId) {
        void this.router.navigate(['/agenda'], {
          queryParams: { agendamentoId: retorno.agendamentoId, calculoId },
          replaceUrl: true,
        });
        return;
      }
      if (retorno?.origem === 'orcamento' && retorno.orcamentoId) {
        void this.router.navigate(['/orcamentos', retorno.orcamentoId], {
          queryParams: { calculoId },
          replaceUrl: true,
        });
        return;
      }
    }

    if (id) {
      this.carregarExistente(id, calculoId ?? undefined);
      return;
    }

    if (calculoId) {
      const retorno = lerRetornoCalculo();
      if (retorno?.origem === 'orcamento' && !retorno.orcamentoId) {
        this.aplicarRascunho(retorno.rascunhoForm);
        limparRetornoCalculo();
      }
      this.form.controls.calculoMateriaisId.setValue(calculoId);
      this.onCalculoChange(calculoId, true);
    }
  }

  rotuloCalculo(c: CalculoDto): string {
    const nome = c.nome?.trim();
    if (nome) {
      return `${nome} · ${c.tipoAcabamento} · ${c.areaTotalM2} m² · ${this.money(c.valorEstimadoTotal)}`;
    }
    return `${c.tipoAcabamento} · ${c.areaTotalM2} m² · ${this.money(c.valorEstimadoTotal)} · ${formatDate(c.dataCalculo)}`;
  }

  onCalculoSelecionado(opt: SearchableSelectOption<CalculoDto> | null): void {
    this.onCalculoChange(opt?.value ?? '', true);
  }

  onCalculoChange(id: string, atualizarMaoDeObra = true): void {
    if (!id) {
      this.calculoSelecionado.set(null);
      return;
    }
    this.calculosApi.buscar(id).subscribe({
      next: (c) => {
        this.calculoSelecionado.set(c);
        if (atualizarMaoDeObra) {
          this.form.controls.valorMaoDeObra.setValue(c.valorInstalacaoEstimada);
        }
      },
      error: (err) => this.erro.set(mensagemErroApi(err)),
    });
  }

  carregarExistente(id: string, novoCalculoId?: string): void {
    this.carregando.set(true);
    this.erro.set(null);

    if (novoCalculoId) {
      const retorno = lerRetornoCalculo();
      const rascunho =
        retorno?.origem === 'orcamento' && retorno.orcamentoId === id
          ? retorno.rascunhoForm
          : undefined;
      limparRetornoCalculo();

      this.api.atualizar(id, { calculoMateriaisId: novoCalculoId }).subscribe({
        next: (o) => {
          this.preencherFormularioExistente(o);
          this.aplicarRascunho(rascunho, true);
          this.form.controls.calculoMateriaisId.setValue(o.calculoMateriaisId);
          this.onCalculoChange(o.calculoMateriaisId, false);
          this.carregando.set(false);
          void this.router.navigate(['/orcamentos', id], { replaceUrl: true });
        },
        error: (err) => {
          this.erro.set(mensagemErroApi(err));
          this.buscarExistente(id);
        },
      });
      return;
    }

    this.buscarExistente(id);
  }

  private buscarExistente(id: string): void {
    this.api.buscar(id).subscribe({
      next: (o) => {
        this.preencherFormularioExistente(o);
        this.onCalculoChange(o.calculoMateriaisId, false);
        this.carregando.set(false);
      },
      error: (err) => {
        this.carregando.set(false);
        this.erro.set(mensagemErroApi(err));
      },
    });
  }

  private preencherFormularioExistente(o: OrcamentoDto): void {
    this.orcamento.set(o);
    this.form.reset({
      calculoMateriaisId: o.calculoMateriaisId,
      nome: o.cliente.nome,
      telefone: o.cliente.telefone ? formatarTelefone(o.cliente.telefone) : '',
      enderecoObra: o.cliente.enderecoObra,
      cpfCnpj: o.cliente.cpfCnpj ? formatarCpfCnpj(o.cliente.cpfCnpj) : '',
      valorMaoDeObra: o.valorMaoDeObra,
      valorDesconto: o.valorDesconto,
      validadeDias: o.validadeDias,
      situacao: o.situacao,
      emitirImediatamente: false,
    });
    this.form.controls.calculoMateriaisId.enable();
  }

  private aplicarRascunho(
    rascunho?: Record<string, unknown>,
    preservarCalculo = false,
  ): void {
    if (!rascunho) return;
    const patch: Record<string, unknown> = { ...rascunho };
    if (preservarCalculo) {
      delete patch['calculoMateriaisId'];
    }
    this.form.patchValue(patch);
  }

  aoDigitarTelefone(event: Event): void {
    const input = event.target as HTMLInputElement;
    const formatado = formatarTelefone(input.value);
    this.form.controls.telefone.setValue(formatado, { emitEvent: false });
    input.value = formatado;
  }

  aoDigitarCpfCnpj(event: Event): void {
    const input = event.target as HTMLInputElement;
    const formatado = formatarCpfCnpj(input.value);
    this.form.controls.cpfCnpj.setValue(formatado, { emitEvent: false });
    input.value = formatado;
  }

  alterarCalculoMateriais(): void {
    const calculoId =
      this.form.controls.calculoMateriaisId.value ||
      this.orcamento()?.calculoMateriaisId ||
      undefined;
    salvarRetornoCalculo({
      origem: 'orcamento',
      orcamentoId: this.orcamento()?.id,
      rascunhoForm: this.form.getRawValue(),
      criadoEm: Date.now(),
    });
    void this.router.navigate(['/calculadora'], {
      queryParams: calculoId ? { calculoId } : undefined,
    });
  }

  erroCampo(
    campo:
      | 'calculoMateriaisId'
      | 'nome'
      | 'telefone'
      | 'enderecoObra'
      | 'cpfCnpj'
      | 'valorMaoDeObra'
      | 'valorDesconto'
      | 'validadeDias',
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
    if (ctrl.hasError('min')) {
      return campo === 'validadeDias'
        ? 'Validade mínima de 1 dia.'
        : 'Valor não pode ser negativo.';
    }
    return undefined;
  }

  salvar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.salvando()) return;
    const v = this.form.getRawValue();
    this.salvando.set(true);
    this.erro.set(null);

    const existente = this.orcamento();
    if (!existente) {
      this.api
        .criar({
          calculoMateriaisId: v.calculoMateriaisId,
          cliente: {
            nome: v.nome.trim(),
            telefone: v.telefone.trim() || undefined,
            enderecoObra: v.enderecoObra.trim(),
            cpfCnpj: v.cpfCnpj.trim() || undefined,
          },
          valorMaoDeObra: Number(v.valorMaoDeObra),
          valorDesconto: Number(v.valorDesconto) || undefined,
          validadeDias: Number(v.validadeDias) || undefined,
          emitirImediatamente: v.emitirImediatamente,
        })
        .subscribe({
          next: () => {
            limparRetornoCalculo();
            this.salvando.set(false);
            void this.router.navigate(['/orcamentos']);
          },
          error: (err) => {
            this.salvando.set(false);
            this.erro.set(mensagemErroApi(err));
          },
        });
      return;
    }

    this.api
      .atualizar(existente.id, {
        calculoMateriaisId: v.calculoMateriaisId,
        cliente: {
          nome: v.nome.trim(),
          telefone: v.telefone.trim(),
          enderecoObra: v.enderecoObra.trim(),
          cpfCnpj: v.cpfCnpj.trim(),
        },
        valorMaoDeObra: Number(v.valorMaoDeObra),
        valorDesconto: Number(v.valorDesconto),
        validadeDias: Number(v.validadeDias),
        situacao: v.situacao,
      })
      .subscribe({
        next: () => {
          limparRetornoCalculo();
          this.salvando.set(false);
          void this.router.navigate(['/orcamentos']);
        },
        error: (err) => {
          this.salvando.set(false);
          this.erro.set(mensagemErroApi(err));
        },
      });
  }

  cancelarEdicao(): void {
    limparRetornoCalculo();
    void this.router.navigate(['/orcamentos']);
  }

  voltar(): void {
    limparRetornoCalculo();
    void this.router.navigate(['/orcamentos']);
  }
}
