import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  Subject,
  Subscription,
  catchError,
  debounceTime,
  of,
  switchMap,
} from 'rxjs';
import { mensagemErroApi } from '../../core/auth/api-error';
import { FuncaoUsuario, SituacaoUsuario } from '../../core/auth/auth.models';
import { statusTone } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { UserAvatar } from '../../layout/user-avatar/user-avatar';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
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
import { UsuarioDto, UsuariosApi } from './usuarios.api';

@Component({
  selector: 'app-usuarios-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    PageHeader,
    Button,
    UserAvatar,
    StatusBadge,
    LoadingState,
    EmptyState,
    Alert,
    Dialog,
    FormField,
    Pagination,
  ],
  templateUrl: './usuarios.page.html',
  styleUrl: './usuarios.page.css',
})
export class UsuariosPage implements OnInit, OnDestroy {
  private readonly api = inject(UsuariosApi);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly filtroTexto$ = new Subject<void>();
  private readonly busca$ = new Subject<void>();
  private readonly subs = new Subscription();

  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erroLista = signal<string | null>(null);
  readonly erroForm = signal<string | null>(null);
  readonly usuarios = signal<UsuarioDto[]>([]);
  readonly total = signal(0);
  readonly pagina = signal(1);
  readonly tamanhoPagina = PAGINA_TAMANHO_PADRAO;
  readonly filtro = signal('');
  readonly dialogAberto = signal(false);
  readonly editando = signal<UsuarioDto | null>(null);

  readonly funcoes: FuncaoUsuario[] = ['Administrador', 'Vendas', 'Instalacao'];
  readonly situacoes: SituacaoUsuario[] = ['Ativo', 'Inativo'];
  readonly tone = statusTone;

  readonly form = this.fb.nonNullable.group({
    nome: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    senha: [''],
    funcao: ['Vendas' as FuncaoUsuario, Validators.required],
    situacao: ['Ativo' as SituacaoUsuario, Validators.required],
  });

  ngOnInit(): void {
    const filtroInicial = this.route.snapshot.queryParamMap.get('filtro');
    if (filtroInicial?.trim()) {
      this.filtro.set(filtroInicial.trim());
    }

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
            this.erroLista.set(null);
            return this.api
              .listar({
                filtro: this.filtro() || undefined,
                page: this.pagina(),
                limit: this.tamanhoPagina,
              })
              .pipe(
                catchError((err) => {
                  this.erroLista.set(mensagemErroApi(err));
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
            res.usuarios.length,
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
          this.usuarios.set(res.usuarios);
          this.total.set(res.total);
          this.carregando.set(false);
        }),
    );

    this.carregar();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  carregar(): void {
    this.busca$.next();
  }

  onBusca(valor: string): void {
    this.filtro.set(valor);
    this.filtroTexto$.next();
  }

  irParaPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.carregar();
  }

  abrirCriar(): void {
    this.editando.set(null);
    this.erroForm.set(null);
    this.form.reset({
      nome: '',
      email: '',
      senha: '',
      funcao: 'Vendas',
      situacao: 'Ativo',
    });
    this.form.controls.nome.enable();
    this.form.controls.email.enable();
    this.form.controls.senha.setValidators([
      Validators.required,
      Validators.minLength(6),
    ]);
    this.form.controls.senha.updateValueAndValidity();
    this.dialogAberto.set(true);
  }

  abrirEditar(usuario: UsuarioDto): void {
    this.editando.set(usuario);
    this.erroForm.set(null);
    this.form.reset({
      nome: usuario.nome,
      email: usuario.email,
      senha: '',
      funcao: usuario.funcao,
      situacao: usuario.situacao,
    });
    this.form.controls.nome.disable();
    this.form.controls.email.disable();
    this.form.controls.senha.clearValidators();
    this.form.controls.senha.setValidators([Validators.minLength(6)]);
    this.form.controls.senha.updateValueAndValidity();
    this.dialogAberto.set(true);
  }

  fecharDialog(): void {
    if (this.salvando()) {
      return;
    }
    this.dialogAberto.set(false);
  }

  salvar(): void {
    this.erroForm.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.salvando()) {
      return;
    }

    const raw = this.form.getRawValue();
    this.salvando.set(true);
    const editando = this.editando();

    if (!editando) {
      this.api
        .criar({
          nome: raw.nome,
          email: raw.email,
          senha: raw.senha,
          funcao: raw.funcao,
        })
        .subscribe({
          next: () => this.sucessoSalvar(),
          error: (err) => this.falhaSalvar(err),
        });
      return;
    }

    const payload: {
      nome: string;
      funcao: FuncaoUsuario;
      situacao: SituacaoUsuario;
      novaSenha?: string;
    } = {
      nome: editando.nome,
      funcao: raw.funcao,
      situacao: raw.situacao,
    };
    if (raw.senha.trim()) {
      payload.novaSenha = raw.senha.trim();
    }

    this.api.atualizar(editando.id, payload).subscribe({
      next: () => this.sucessoSalvar(),
      error: (err) => this.falhaSalvar(err),
    });
  }

  private sucessoSalvar(): void {
    this.salvando.set(false);
    this.dialogAberto.set(false);
    this.carregar();
  }

  private falhaSalvar(err: unknown): void {
    this.salvando.set(false);
    this.erroForm.set(mensagemErroApi(err));
  }

  semResultados(): boolean {
    return !this.carregando() && !!this.filtro().trim() && this.total() === 0;
  }

  semRegistros(): boolean {
    return !this.carregando() && !this.filtro().trim() && this.total() === 0;
  }
}
