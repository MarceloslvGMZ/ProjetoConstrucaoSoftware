import { Component, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { AuthApi } from '../../core/auth/auth-api';
import { mensagemErroApi } from '../../core/auth/api-error';
import { SessaoService } from '../../core/auth/sessao.service';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { FormField } from '../../shared/ui/form-field/form-field';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, FormField, Button, Alert],
  templateUrl: './login.page.html',
  styleUrl: './login.page.css',
})
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly authApi = inject(AuthApi);
  private readonly sessao = inject(SessaoService);
  private readonly router = inject(Router);

  readonly enviando = signal(false);
  readonly erroFormulario = signal<string | null>(null);
  readonly senhaVisivel = signal(false);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', [Validators.required]],
    lembrarAcesso: [false],
  });

  emailErro(): string | undefined {
    const control = this.form.controls.email;
    if (!control.touched) {
      return undefined;
    }
    if (control.hasError('required')) {
      return 'Informe o e-mail.';
    }
    if (control.hasError('email')) {
      return 'Informe um e-mail válido.';
    }
    return undefined;
  }

  senhaErro(): string | undefined {
    const control = this.form.controls.senha;
    if (!control.touched) {
      return undefined;
    }
    if (control.hasError('required')) {
      return 'Informe a senha.';
    }
    return undefined;
  }

  alternarSenha(): void {
    this.senhaVisivel.update((v) => !v);
  }

  enviar(): void {
    this.erroFormulario.set(null);
    this.form.markAllAsTouched();

    if (this.form.invalid || this.enviando()) {
      return;
    }

    const { email, senha, lembrarAcesso } = this.form.getRawValue();
    this.enviando.set(true);

    this.authApi.login({ email, senha, lembrarAcesso }).subscribe({
      next: (resposta) => {
        this.sessao.iniciarSessao(resposta, lembrarAcesso);
        this.enviando.set(false);
        void this.router.navigateByUrl('/visao-geral');
      },
      error: (erro: unknown) => {
        this.enviando.set(false);
        this.erroFormulario.set(
          mensagemErroApi(erro, 'E-mail ou Senha inválidos'),
        );
      },
    });
  }
}
