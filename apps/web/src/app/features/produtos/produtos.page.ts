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
import {
  PAGINA_TAMANHO_PADRAO,
  resolverPaginaAposListagem,
} from '../../shared/ui/pagination/paginacao-api';
import { Pagination } from '../../shared/ui/pagination/pagination';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import {
  PapelCalculoProduto,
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
    Pagination,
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
  readonly papeis: { valor: PapelCalculoProduto; rotulo: string }[] = [
    { valor: 'REGUA', rotulo: 'Régua / forro principal' },
    { valor: 'CANTONEIRA', rotulo: 'Perfil cantoneira' },
    { valor: 'EMENDA', rotulo: 'Emenda H' },
    { valor: 'KIT_FIXACAO', rotulo: 'Kit de fixação' },
  ];
  readonly money = formatCurrency;
  readonly tone = statusTone;

  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erroLista = signal<string | null>(null);
  readonly erroForm = signal<string | null>(null);
  readonly produtos = signal<ProdutoDto[]>([]);
  readonly total = signal(0);
  readonly pagina = signal(1);
  readonly tamanhoPagina = PAGINA_TAMANHO_PADRAO;

  readonly busca = signal('');
  readonly categoria = signal('');
  readonly situacao = signal<SituacaoProduto | ''>('');

  readonly formAberto = signal(false);
  readonly detalheAberto = signal(false);
  readonly confirmExcluirAberto = signal(false);
  readonly editando = signal<ProdutoDto | null>(null);
  readonly detalhe = signal<ProdutoDto | null>(null);
  readonly excluindo = signal<ProdutoDto | null>(null);
  readonly envioTentado = signal(false);

  readonly form = this.fb.nonNullable.group({
    codigo: ['', Validators.required],
    nome: ['', Validators.required],
    categoria: ['Forros', Validators.required],
    unidadeMedida: ['un', Validators.required],
    valorUnitario: [0, [Validators.required, Validators.min(0)]],
    limiteMinimoEstoque: [30, [Validators.required, Validators.min(0)]],
    coeficienteConsumo: [null as number | null],
    papelCalculo: ['' as PapelCalculoProduto | ''],
    tipoAcabamento: [''],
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
        page: this.pagina(),
        limit: this.tamanhoPagina,
      })
      .subscribe({
        next: (res) => {
          const paginaRecuada = resolverPaginaAposListagem(
            this.pagina(),
            res.produtos.length,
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

  aplicarFiltros(): void {
    this.pagina.set(1);
    this.carregar();
  }

  limparFiltros(): void {
    this.busca.set('');
    this.categoria.set('');
    this.situacao.set('');
    this.pagina.set(1);
    this.carregar();
  }

  irParaPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.carregar();
  }

  abrirCriar(): void {
    this.editando.set(null);
    this.erroForm.set(null);
    this.envioTentado.set(false);
    this.form.reset({
      codigo: '',
      nome: '',
      categoria: 'Forros',
      unidadeMedida: 'un',
      valorUnitario: 0,
      limiteMinimoEstoque: 30,
      coeficienteConsumo: null,
      papelCalculo: '',
      tipoAcabamento: '',
      descricao: '',
      situacao: 'Ativo',
    });
    this.form.controls.codigo.enable();
    this.formAberto.set(true);
  }

  abrirEditar(produto: ProdutoDto): void {
    this.editando.set(produto);
    this.erroForm.set(null);
    this.envioTentado.set(false);
    this.form.reset({
      codigo: produto.codigo,
      nome: produto.nome,
      categoria: produto.categoria,
      unidadeMedida: produto.unidadeMedida,
      valorUnitario: produto.valorUnitario,
      limiteMinimoEstoque: produto.limiteMinimoEstoque ?? 30,
      coeficienteConsumo: produto.coeficienteConsumo,
      papelCalculo: produto.papelCalculo ?? '',
      tipoAcabamento: produto.tipoAcabamento ?? '',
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
    this.envioTentado.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.salvando()) return;

    const erroCalculo = this.erroCalculoLocal();
    if (erroCalculo) {
      this.erroForm.set(erroCalculo);
      return;
    }

    const raw = this.form.getRawValue();
    const calculo = this.payloadCalculo();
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
          limiteMinimoEstoque: Number(raw.limiteMinimoEstoque),
          coeficienteConsumo: calculo.coeficienteConsumo,
          papelCalculo: calculo.papelCalculo,
          tipoAcabamento: calculo.tipoAcabamento,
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
        limiteMinimoEstoque: Number(raw.limiteMinimoEstoque),
        coeficienteConsumo: calculo.coeficienteConsumo,
        papelCalculo: calculo.papelCalculo,
        tipoAcabamento: calculo.tipoAcabamento,
        descricao: raw.descricao.trim() || null,
        situacao: raw.situacao,
      })
      .subscribe({
        next: () => this.okSalvar(),
        error: (err) => this.failSalvar(err),
      });
  }

  rotuloPapel(papel: string | null): string {
    return this.papeis.find((item) => item.valor === papel)?.rotulo ?? 'Não entra na calculadora';
  }

  categoriasDoForm(): string[] {
    const atual = this.form.controls.categoria.value;
    if (atual && !this.categorias.includes(atual)) {
      return [atual, ...this.categorias];
    }
    return this.categorias;
  }

  ajudaCoeficiente(): string {
    switch (this.form.controls.papelCalculo.value) {
      case 'CANTONEIRA':
        return 'Unidades por metro de perímetro. Barra de 6 m ≈ 0,167.';
      case 'REGUA':
      case 'EMENDA':
      case 'KIT_FIXACAO':
        return 'Unidades por m². Régua de 20 cm × 6 m ≈ 0,85 barra/m².';
      default:
        return 'Opcional quando o produto não entra na calculadora.';
    }
  }

  ajudaTipoAcabamento(): string {
    if (this.form.controls.papelCalculo.value === 'REGUA') {
      return 'Obrigatório na régua. Este texto vira a opção de forro na calculadora.';
    }
    return 'Deixe vazio para o acessório valer em qualquer acabamento.';
  }

  erroLimiteMinimo(): string | undefined {
    const ctrl = this.form.controls.limiteMinimoEstoque;
    if (!this.envioTentado() && !ctrl.touched) {
      return undefined;
    }
    if (ctrl.hasError('required')) {
      return 'Informe o limite mínimo de estoque.';
    }
    if (ctrl.hasError('min')) {
      return 'O limite mínimo não pode ser negativo.';
    }
    return undefined;
  }

  erroCoeficiente(): string | undefined {
    if (!this.envioTentado() && !this.form.controls.coeficienteConsumo.touched) {
      return undefined;
    }
    const { coeficienteConsumo, papelCalculo } = this.payloadCalculo();
    if (coeficienteConsumo !== null && coeficienteConsumo < 0) {
      return 'O coeficiente não pode ser negativo.';
    }
    if (papelCalculo && coeficienteConsumo === null) {
      return 'Informe o coeficiente para o produto entrar na calculadora.';
    }
    return undefined;
  }

  erroTipoAcabamento(): string | undefined {
    if (!this.envioTentado() && !this.form.controls.tipoAcabamento.touched) {
      return undefined;
    }
    const { papelCalculo, tipoAcabamento } = this.payloadCalculo();
    if (papelCalculo === 'REGUA' && !tipoAcabamento) {
      return 'Informe o tipo de acabamento. Esse texto aparece na calculadora.';
    }
    return undefined;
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

  private payloadCalculo(): {
    coeficienteConsumo: number | null;
    papelCalculo: PapelCalculoProduto | null;
    tipoAcabamento: string | null;
  } {
    const papel = this.form.controls.papelCalculo.value;
    const tipo = this.form.controls.tipoAcabamento.value.trim();
    return {
      coeficienteConsumo: this.coeficienteInformado(),
      papelCalculo: papel || null,
      tipoAcabamento: tipo || null,
    };
  }

  private coeficienteInformado(): number | null {
    const raw = this.form.controls.coeficienteConsumo.value;
    if (raw === null || (raw as unknown) === '') return null;
    const valor = Number(raw);
    return Number.isFinite(valor) ? valor : null;
  }

  private erroCalculoLocal(): string | null {
    return this.erroCoeficiente() ?? this.erroTipoAcabamento() ?? null;
  }
}
