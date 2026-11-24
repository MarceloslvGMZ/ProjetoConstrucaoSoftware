import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { mensagemErroApi } from '../../core/auth/api-error';
import { formatCurrency } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { FormField } from '../../shared/ui/form-field/form-field';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import { Panel } from '../../shared/ui/panel/panel';
import { CalculoDto, CalculosApi, OpcoesCalculadoraDto } from './calculos.api';

@Component({
  selector: 'app-calculadora-page',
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
  templateUrl: './calculadora.page.html',
  styleUrl: './calculadora.page.css',
})
export class CalculadoraPage implements OnInit {
  private readonly api = inject(CalculosApi);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly money = formatCurrency;
  readonly modo = signal<'manual' | 'texto'>('manual');
  readonly opcoes = signal<OpcoesCalculadoraDto | null>(null);
  readonly resultado = signal<CalculoDto | null>(null);
  readonly calculando = signal(false);
  readonly erro = signal<string | null>(null);

  readonly formManual = this.fb.nonNullable.group({
    larguraM: [0, [Validators.required, Validators.min(0.01)]],
    comprimentoM: [0, [Validators.required, Validators.min(0.01)]],
    tipoAcabamento: ['', Validators.required],
    margemPerdaPercentual: [10, [Validators.required, Validators.min(0)]],
    nomeAmbiente: [''],
  });

  readonly formTexto = this.fb.nonNullable.group({
    textoLivre: ['', Validators.required],
    tipoAcabamento: [''],
    margemPerdaPercentual: [10],
  });

  readonly areaLocal = computed(() => {
    const l = Number(this.formManual.controls.larguraM.value);
    const c = Number(this.formManual.controls.comprimentoM.value);
    if (!l || !c || l <= 0 || c <= 0) return null;
    return Number((l * c).toFixed(4));
  });

  ngOnInit(): void {
    this.api.opcoes().subscribe({
      next: (op) => {
        this.opcoes.set(op);
        const acab = op.tiposAcabamento[0] ?? '';
        const margem = op.margensPerdaPercentual.includes(10)
          ? 10
          : (op.margensPerdaPercentual[0] ?? 10);
        this.formManual.patchValue({ tipoAcabamento: acab, margemPerdaPercentual: margem });
        this.formTexto.patchValue({ tipoAcabamento: acab, margemPerdaPercentual: margem });
      },
      error: (err) => this.erro.set(mensagemErroApi(err)),
    });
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
    this.api
      .interpretar({
        textoLivre: v.textoLivre.trim(),
        tipoAcabamento: v.tipoAcabamento || undefined,
        margemPerdaPercentual: Number(v.margemPerdaPercentual),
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

  recalcular(): void {
    const atual = this.resultado();
    if (!atual || this.calculando()) return;
    const tipo =
      this.modo() === 'manual'
        ? this.formManual.controls.tipoAcabamento.value
        : this.formTexto.controls.tipoAcabamento.value;
    const margem =
      this.modo() === 'manual'
        ? this.formManual.controls.margemPerdaPercentual.value
        : this.formTexto.controls.margemPerdaPercentual.value;
    this.calculando.set(true);
    this.api
      .recalcular(atual.id, {
        tipoAcabamento: tipo || undefined,
        margemPerdaPercentual: Number(margem),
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
