import { Component, OnInit, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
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
  ],
  templateUrl: './usuarios.page.html',
  styleUrl: './usuarios.page.css',
})
export class UsuariosPage implements OnInit {
  private readonly api = inject(UsuariosApi);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);

  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erroLista = signal<string | null>(null);
  readonly erroForm = signal<string | null>(null);
  readonly usuarios = signal<UsuarioDto[]>([]);
  readonly total = signal(0);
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
    this.carregar();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erroLista.set(null);
    this.api.listar(this.filtro()).subscribe({
      next: (res) => {
        this.usuarios.set(res.usuarios);
        this.total.set(res.total);
        this.carregando.set(false);
      },
      error: (err) => {
        this.carregando.set(false);
        this.erroLista.set(mensagemErroApi(err));
      },
    });
  }

  onBusca(valor: string): void {
    this.filtro.set(valor);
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
