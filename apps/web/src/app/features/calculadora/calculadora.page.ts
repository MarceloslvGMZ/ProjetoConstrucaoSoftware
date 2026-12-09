import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription, merge } from 'rxjs';
import { mensagemErroApi } from '../../core/auth/api-error';
import { formatCurrency, formatQuantidadeUnidade } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { FormField } from '../../shared/ui/form-field/form-field';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import { CalculoDto, CalculosApi, OpcoesCalculadoraDto } from './calculos.api';

@Component({
  selector: 'app-calculadora-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    PageHeader,
    Button,
    FormField,
    Alert,
    LoadingState,
  ],
  templateUrl: './calculadora.page.html',
  styleUrl: './calculadora.page.css',
})
export class CalculadoraPage implements OnInit, OnDestroy {
  private readonly api = inject(CalculosApi);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private areaSub?: Subscription;

  readonly money = formatCurrency;
  readonly qtdUn = formatQuantidadeUnidade;
  readonly modo = signal<'manual' | 'texto'>('manual');
  readonly opcoes = signal<OpcoesCalculadoraDto | null>(null);
  readonly resultado = signal<CalculoDto | null>(null);
  readonly calculando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly avisoAcabamento = signal<string | null>(null);
  readonly areaLocal = signal<number | null>(null);

  readonly formManual = this.fb.nonNullable.group({
    nome: ['', Validators.maxLength(120)],
    larguraM: [null as number | null, [Validators.required, Validators.min(0.01)]],
    comprimentoM: [
      null as number | null,
      [Validators.required, Validators.min(0.01)],
    ],
    tipoAcabamento: ['', Validators.required],
    margemPerdaPercentual: [10, [Validators.required, Validators.min(0)]],
    nomeAmbiente: [''],
  });

  readonly formTexto = this.fb.nonNullable.group({
    nome: ['', Validators.maxLength(120)],
    textoLivre: ['', Validators.required],
    tipoAcabamento: [''],
    margemPerdaPercentual: [10],
  });

  ngOnInit(): void {
    this.atualizarAreaLocal();
    this.areaSub = merge(
      this.formManual.controls.larguraM.valueChanges,
      this.formManual.controls.comprimentoM.valueChanges,
    ).subscribe(() => this.atualizarAreaLocal());
    this.areaSub.add(
      this.formTexto.controls.tipoAcabamento.valueChanges.subscribe(() => {
        this.avisoAcabamento.set(null);
      }),
    );

    this.api.opcoes().subscribe({
      next: (op) => {
        this.opcoes.set(op);
        const acab = op.tiposAcabamento[0] ?? '';
        const margem = op.margensPerdaPercentual.includes(10)
          ? 10
          : (op.margensPerdaPercentual[0] ?? 10);
        const branco =
          op.tiposAcabamento.find((tipo) => tipo.toLowerCase().includes('branco')) ?? acab;
        this.formManual.patchValue({ tipoAcabamento: acab, margemPerdaPercentual: margem });
        this.formTexto.patchValue({
          tipoAcabamento: branco,
          margemPerdaPercentual: margem,
        });
      },
      error: (err) => this.erro.set(mensagemErroApi(err)),
    });
  }

  ngOnDestroy(): void {
    this.areaSub?.unsubscribe();
  }

  private atualizarAreaLocal(): void {
    const l = Number(this.formManual.controls.larguraM.value);
    const c = Number(this.formManual.controls.comprimentoM.value);
    if (!Number.isFinite(l) || !Number.isFinite(c) || l <= 0 || c <= 0) {
      this.areaLocal.set(null);
      return;
    }
    this.areaLocal.set(Number((l * c).toFixed(2)));
  }

  areaFormatada(): string {
    const area = this.areaLocal();
    if (area === null) {
      return '0,00 m²';
    }
    return `${area.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} m²`;
  }

  calcularManual(): void {
    this.formManual.markAllAsTouched();
    if (this.formManual.invalid || this.calculando()) return;
    const v = this.formManual.getRawValue();
    this.calculando.set(true);
    this.erro.set(null);
    this.api
      .manual({
        larguraM: Number(v.larguraM),
        comprimentoM: Number(v.comprimentoM),
        tipoAcabamento: v.tipoAcabamento,
        margemPerdaPercentual: Number(v.margemPerdaPercentual),
        nomeAmbiente: v.nomeAmbiente.trim() || undefined,
        nome: v.nome.trim() || undefined,
      })
      .subscribe({
        next: (r) => {
          this.resultado.set(r);
          this.calculando.set(false);
        },
        error: (err) => {
          this.calculando.set(false);
          this.erro.set(mensagemErroApi(err));
        },
      });
  }

  interpretar(): void {
    this.formTexto.markAllAsTouched();
    if (this.formTexto.invalid || this.calculando()) return;
    const v = this.formTexto.getRawValue();
    this.calculando.set(true);
    this.erro.set(null);
    this.avisoAcabamento.set(null);
    this.api
      .interpretar({
        textoLivre: v.textoLivre.trim(),
        tipoAcabamento: v.tipoAcabamento || undefined,
        margemPerdaPercentual: Number(v.margemPerdaPercentual),
        nome: v.nome.trim() || undefined,
      })
      .subscribe({
        next: (r) => {
          this.resultado.set(r);
          this.formTexto.controls.tipoAcabamento.setValue(r.tipoAcabamento, {
            emitEvent: false,
          });
          this.avisoAcabamento.set(r.avisoAcabamento ?? null);
          this.calculando.set(false);
        },
        error: (err) => {
          this.calculando.set(false);
          this.erro.set(mensagemErroApi(err));
        },
      });
  }

  recalcular(): void {
    const atual = this.resultado();
    if (!atual || this.calculando()) return;
    const formAtivo =
      this.modo() === 'manual' ? this.formManual : this.formTexto;
    if (formAtivo.controls.nome.invalid) {
      formAtivo.controls.nome.markAsTouched();
      return;
    }
    const tipo = formAtivo.controls.tipoAcabamento.value;
    const margem = formAtivo.controls.margemPerdaPercentual.value;
    const nomeAtual = formAtivo.controls.nome.value;
    this.calculando.set(true);
    this.api
      .recalcular(atual.id, {
        tipoAcabamento: tipo || undefined,
        margemPerdaPercentual: Number(margem),
        nome: nomeAtual.trim(),
      })
      .subscribe({
        next: (r) => {
          this.resultado.set(r);
          this.calculando.set(false);
        },
        error: (err) => {
          this.calculando.set(false);
          this.erro.set(mensagemErroApi(err));
        },
      });
  }

  gerarOrcamento(): void {
    const r = this.resultado();
    if (!r) return;
    void this.router.navigate(['/orcamentos/novo'], {
      queryParams: { calculoId: r.id },
    });
  }
}
