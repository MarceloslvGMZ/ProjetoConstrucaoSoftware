import { Component, OnInit, inject, input, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { mensagemErroApi } from '../../core/auth/api-error';
import { formatCurrency } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { FormField } from '../../shared/ui/form-field/form-field';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import { Panel } from '../../shared/ui/panel/panel';
import { CalculoDto, CalculosApi } from '../calculadora/calculos.api';
import { OrcamentoDto, OrcamentosApi } from './orcamentos.api';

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
  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly calculos = signal<CalculoDto[]>([]);
  readonly calculoSelecionado = signal<CalculoDto | null>(null);
  readonly orcamento = signal<OrcamentoDto | null>(null);

  readonly form = this.fb.nonNullable.group({
    calculoMateriaisId: ['', Validators.required],
    nome: ['', Validators.required],
    telefone: ['', Validators.required],
    enderecoObra: ['', Validators.required],
    cpfCnpj: [''],
    valorMaoDeObra: [0, [Validators.required, Validators.min(0)]],
    valorDesconto: [0, [Validators.min(0)]],
    validadeDias: [15, [Validators.min(1)]],
    emitirImediatamente: [true],
  });

  ngOnInit(): void {
    const id = this.id();
    this.calculosApi.listar().subscribe({
      next: (lista) => this.calculos.set(lista),
    });

    if (id) {
      this.carregarExistente(id);
      return;
    }

    const calculoId = this.route.snapshot.queryParamMap.get('calculoId');
    if (calculoId) {
      this.form.controls.calculoMateriaisId.setValue(calculoId);
      this.onCalculoChange(calculoId);
    }
  }

  onCalculoChange(id: string): void {
    if (!id) {
      this.calculoSelecionado.set(null);
      return;
    }
    this.calculosApi.buscar(id).subscribe({
      next: (c) => {
        this.calculoSelecionado.set(c);
        this.form.controls.valorMaoDeObra.setValue(c.valorInstalacaoEstimada);
      },
      error: (err) => this.erro.set(mensagemErroApi(err)),
    });
  }

  carregarExistente(id: string): void {
    this.carregando.set(true);
    this.api.buscar(id).subscribe({
      next: (o) => {
        this.orcamento.set(o);
        this.form.reset({
          calculoMateriaisId: o.calculoMateriaisId,
          nome: o.cliente.nome,
          telefone: o.cliente.telefone,
          enderecoObra: o.cliente.enderecoObra,
          cpfCnpj: o.cliente.cpfCnpj ?? '',
          valorMaoDeObra: o.valorMaoDeObra,
          valorDesconto: o.valorDesconto,
          validadeDias: o.validadeDias,
          emitirImediatamente: false,
        });
        this.form.controls.calculoMateriaisId.disable();
        this.onCalculoChange(o.calculoMateriaisId);
        this.carregando.set(false);
      },
      error: (err) => {
        this.carregando.set(false);
        this.erro.set(mensagemErroApi(err));
      },
    });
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
            telefone: v.telefone.trim(),
            enderecoObra: v.enderecoObra.trim(),
            cpfCnpj: v.cpfCnpj.trim() || undefined,
          },
          valorMaoDeObra: Number(v.valorMaoDeObra),
          valorDesconto: Number(v.valorDesconto) || undefined,
          validadeDias: Number(v.validadeDias) || undefined,
          emitirImediatamente: v.emitirImediatamente,
        })
        .subscribe({
          next: (o) => {
            this.salvando.set(false);
            void this.router.navigate(['/orcamentos', o.id]);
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
        cliente: {
          nome: v.nome.trim(),
          telefone: v.telefone.trim(),
          enderecoObra: v.enderecoObra.trim(),
          cpfCnpj: v.cpfCnpj.trim() || undefined,
        },
        valorMaoDeObra: Number(v.valorMaoDeObra),
        valorDesconto: Number(v.valorDesconto),
        validadeDias: Number(v.validadeDias),
      })
      .subscribe({
        next: (o) => {
          this.orcamento.set(o);
          this.salvando.set(false);
        },
        error: (err) => {
          this.salvando.set(false);
          this.erro.set(mensagemErroApi(err));
        },
      });
  }

  acao(tipo: 'emitir' | 'aprovar' | 'reprovar' | 'cancelar'): void {
    const o = this.orcamento();
    if (!o) return;
    this.salvando.set(true);
    const req =
      tipo === 'emitir'
        ? this.api.emitir(o.id)
        : tipo === 'aprovar'
          ? this.api.aprovar(o.id)
          : tipo === 'reprovar'
            ? this.api.reprovar(o.id)
            : this.api.cancelar(o.id);
    req.subscribe({
      next: (atualizado) => {
        this.orcamento.set(atualizado);
        this.salvando.set(false);
      },
      error: (err) => {
        this.salvando.set(false);
        this.erro.set(mensagemErroApi(err));
      },
    });
  }

  voltar(): void {
    void this.router.navigate(['/orcamentos']);
  }
}
