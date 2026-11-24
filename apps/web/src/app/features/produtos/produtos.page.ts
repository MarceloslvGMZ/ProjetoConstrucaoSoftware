import { Component, OnInit, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { mensagemErroApi } from '../../core/auth/api-error';
import { formatCurrency, statusTone } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog/confirm-dialog';
import { Dialog } from '../../shared/ui/dialog/dialog';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { FormField } from '../../shared/ui/form-field/form-field';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import {
  ProdutoDto,
  ProdutosApi,
  SituacaoProduto,
} from './produtos.api';

@Component({
  selector: 'app-produtos-page',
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
    ConfirmDialog,
    FormField,
  ],
  templateUrl: './produtos.page.html',
  styleUrl: './produtos.page.css',
})
export class ProdutosPage implements OnInit {
  private readonly api = inject(ProdutosApi);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);

  readonly categorias = ['Forros', 'Perfis', 'Acessórios', 'Fixação'];
  readonly situacoes: SituacaoProduto[] = ['Ativo', 'Inativo'];
  readonly money = formatCurrency;
  readonly tone = statusTone;

  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erroLista = signal<string | null>(null);
  readonly erroForm = signal<string | null>(null);
  readonly produtos = signal<ProdutoDto[]>([]);
  readonly total = signal(0);

  readonly busca = signal('');
  readonly categoria = signal('');
  readonly situacao = signal<SituacaoProduto | ''>('');

  readonly formAberto = signal(false);
  readonly detalheAberto = signal(false);
  readonly confirmExcluirAberto = signal(false);
  readonly editando = signal<ProdutoDto | null>(null);
  readonly detalhe = signal<ProdutoDto | null>(null);
  readonly excluindo = signal<ProdutoDto | null>(null);

  readonly form = this.fb.nonNullable.group({
    codigo: ['', Validators.required],
    nome: ['', Validators.required],
    categoria: ['Forros', Validators.required],
    unidadeMedida: ['un', Validators.required],
    valorUnitario: [0, [Validators.required, Validators.min(0)]],
    coeficienteConsumo: [null as number | null],
    descricao: [''],
    situacao: ['Ativo' as SituacaoProduto, Validators.required],
  });

  ngOnInit(): void {
    const buscaInicial = this.route.snapshot.queryParamMap.get('busca');
    if (buscaInicial?.trim()) {
      this.busca.set(buscaInicial.trim());
    }
    this.carregar();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erroLista.set(null);
    this.api
      .listar({
        busca: this.busca() || undefined,
        categoria: this.categoria() || undefined,
        situacao: this.situacao() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.produtos.set(res.produtos);
          this.total.set(res.total);
          this.carregando.set(false);
        },
        error: (err) => {
          this.carregando.set(false);
          this.erroLista.set(mensagemErroApi(err));
        },
      });
  }

  limparFiltros(): void {
    this.busca.set('');
    this.categoria.set('');
    this.situacao.set('');
    this.carregar();
  }

  abrirCriar(): void {
    this.editando.set(null);
    this.erroForm.set(null);
    this.form.reset({
      codigo: '',
      nome: '',
      categoria: 'Forros',
      unidadeMedida: 'un',
      valorUnitario: 0,
      coeficienteConsumo: null,
      descricao: '',
      situacao: 'Ativo',
    });
    this.form.controls.codigo.enable();
    this.formAberto.set(true);
  }

  abrirEditar(produto: ProdutoDto): void {
    this.editando.set(produto);
    this.erroForm.set(null);
    this.form.reset({
      codigo: produto.codigo,
      nome: produto.nome,
      categoria: produto.categoria,
      unidadeMedida: produto.unidadeMedida,
      valorUnitario: produto.valorUnitario,
      coeficienteConsumo: produto.coeficienteConsumo,
      descricao: produto.descricao ?? '',
      situacao: produto.situacao,
    });
    this.form.controls.codigo.disable();
    this.formAberto.set(true);
    this.detalheAberto.set(false);
  }

  abrirDetalhe(produto: ProdutoDto): void {
    this.detalhe.set(produto);
    this.detalheAberto.set(true);
  }

  pedirExclusao(produto: ProdutoDto): void {
    this.excluindo.set(produto);
    this.confirmExcluirAberto.set(true);
  }

  confirmarExclusao(): void {
    const produto = this.excluindo();
    if (!produto) return;
    this.api.excluir(produto.id).subscribe({
      next: () => {
        this.confirmExcluirAberto.set(false);
        this.excluindo.set(null);
        this.carregar();
      },
      error: (err) => {
        this.confirmExcluirAberto.set(false);
        this.erroLista.set(mensagemErroApi(err));
      },
    });
  }

  salvar(): void {
    this.erroForm.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.salvando()) return;

    const raw = this.form.getRawValue();
    this.salvando.set(true);
    const editando = this.editando();

    if (!editando) {
      this.api
        .criar({
          codigo: raw.codigo.trim(),
          nome: raw.nome.trim(),
          categoria: raw.categoria,
          unidadeMedida: raw.unidadeMedida.trim(),
          valorUnitario: Number(raw.valorUnitario),
          coeficienteConsumo:
            raw.coeficienteConsumo === null || raw.coeficienteConsumo === ('' as never)
              ? undefined
              : Number(raw.coeficienteConsumo),
          descricao: raw.descricao.trim() || undefined,
        })
        .subscribe({
          next: () => this.okSalvar(),
          error: (err) => this.failSalvar(err),
        });
      return;
    }

    this.api
      .atualizar(editando.id, {
        nome: raw.nome.trim(),
        categoria: raw.categoria,
        unidadeMedida: raw.unidadeMedida.trim(),
        valorUnitario: Number(raw.valorUnitario),
        coeficienteConsumo:
          raw.coeficienteConsumo === null || (raw.coeficienteConsumo as unknown) === ''
            ? null
            : Number(raw.coeficienteConsumo),
        descricao: raw.descricao.trim() || null,
        situacao: raw.situacao,
      })
      .subscribe({
        next: () => this.okSalvar(),
        error: (err) => this.failSalvar(err),
      });
  }

  private okSalvar(): void {
    this.salvando.set(false);
    this.formAberto.set(false);
    this.carregar();
  }

  private failSalvar(err: unknown): void {
    this.salvando.set(false);
    this.erroForm.set(mensagemErroApi(err));
  }

  temFiltro(): boolean {
    return !!(this.busca().trim() || this.categoria() || this.situacao());
  }
}
