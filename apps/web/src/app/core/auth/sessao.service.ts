import { Injectable, computed, signal } from '@angular/core';
import { FuncaoUsuario, LoginResponse, SessaoUsuario } from './auth.models';

const STORAGE_KEY = 'art-decor.sessao';

@Injectable({ providedIn: 'root' })
export class SessaoService {
  private readonly sessaoSignal = signal<SessaoUsuario | null>(this.lerArmazenamento());

  readonly sessao = this.sessaoSignal.asReadonly();
  readonly autenticado = computed(() => this.sessaoSignal() !== null);
  readonly nome = computed(() => this.sessaoSignal()?.nome ?? '');
  readonly funcao = computed(() => this.sessaoSignal()?.funcao ?? null);
  readonly accessToken = computed(() => this.sessaoSignal()?.accessToken ?? null);

  iniciarSessao(resposta: LoginResponse, lembrarAcesso: boolean): void {
    const sessao: SessaoUsuario = {
      accessToken: resposta.accessToken,
      id: resposta.id,
      nome: resposta.nome,
      email: resposta.email,
      funcao: resposta.funcao,
      situacao: resposta.situacao,
    };

    this.limparArmazenamento();
    const storage = lembrarAcesso ? localStorage : sessionStorage;
    storage.setItem(STORAGE_KEY, JSON.stringify(sessao));
    this.sessaoSignal.set(sessao);
  }

  encerrarSessao(): void {
    this.limparArmazenamento();
    this.sessaoSignal.set(null);
  }

  possuiFuncao(...funcoes: FuncaoUsuario[]): boolean {
    const atual = this.sessaoSignal()?.funcao;
    return !!atual && funcoes.includes(atual);
  }

  private lerArmazenamento(): SessaoUsuario | null {
    const bruto =
      localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY);
    if (!bruto) {
      return null;
    }

    try {
      const parsed = JSON.parse(bruto) as SessaoUsuario;
      if (
        !parsed?.accessToken ||
        !parsed.id ||
        !parsed.nome ||
        !parsed.email ||
        !parsed.funcao
      ) {
        this.limparArmazenamento();
        return null;
      }
      return parsed;
    } catch {
      this.limparArmazenamento();
      return null;
    }
  }

  private limparArmazenamento(): void {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  }
}
