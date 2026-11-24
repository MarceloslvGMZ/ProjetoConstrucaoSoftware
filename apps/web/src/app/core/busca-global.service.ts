import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  map,
  of,
  switchMap,
} from 'rxjs';
import { SessaoService } from './auth/sessao.service';
import { NAV_ITEMS } from '../layout/nav-items';
import { OrcamentosApi } from '../features/orcamentos/orcamentos.api';
import { ProdutosApi } from '../features/produtos/produtos.api';
import { UsuariosApi } from '../features/usuarios/usuarios.api';

export interface ResultadoBuscaGlobal {
  tipo: 'funcionalidade' | 'produto' | 'orcamento' | 'usuario';
  titulo: string;
  detalhe: string;
  rota: string | string[];
}

@Injectable({ providedIn: 'root' })
export class BuscaGlobalService {
  private readonly produtosApi = inject(ProdutosApi);
  private readonly orcamentosApi = inject(OrcamentosApi);
  private readonly usuariosApi = inject(UsuariosApi);
  private readonly sessao = inject(SessaoService);

  pesquisar(termo$: Observable<string>): Observable<ResultadoBuscaGlobal[]> {
    return termo$.pipe(
      map((t) => t.trim()),
      debounceTime(280),
      distinctUntilChanged(),
      switchMap((termo) => {
        if (termo.length < 2) {
          return of([]);
        }
        return this.consultar(termo);
      }),
    );
  }

  private consultar(termo: string): Observable<ResultadoBuscaGlobal[]> {
    const q = termo.toLowerCase();
    const funcionalidades = NAV_ITEMS.filter(
      (item) =>
        (!item.funcoes || this.sessao.possuiFuncao(...item.funcoes)) &&
        (item.label.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.description?.toLowerCase().includes(q) ||
          item.path.replace('/', '').includes(q)),
    ).map(
      (item): ResultadoBuscaGlobal => ({
        tipo: 'funcionalidade',
        titulo: item.label,
        detalhe: item.description ?? 'Área do sistema',
        rota: item.path,
      }),
    );

    const numero = Number(termo);
    const buscaOrcamento = Number.isFinite(numero) && numero > 0
      ? this.orcamentosApi.listar({ numero })
      : this.orcamentosApi.listar({ cliente: termo });

    const pedidos: Observable<ResultadoBuscaGlobal[]>[] = [
      of(funcionalidades),
      this.produtosApi.listar({ busca: termo }).pipe(
        map((res) =>
          (res.produtos ?? []).slice(0, 6).map(
            (p): ResultadoBuscaGlobal => ({
              tipo: 'produto',
              titulo: p.nome,
              detalhe: `${p.codigo} · ${p.categoria}`,
              rota: ['/produtos'],
            }),
          ),
        ),
        catchError(() => of([])),
      ),
      buscaOrcamento.pipe(
        map((res) =>
          (res.orcamentos ?? []).slice(0, 6).map(
            (o): ResultadoBuscaGlobal => ({
              tipo: 'orcamento',
              titulo: o.cliente.nome,
              detalhe: `#ORC-${o.numero} · ${o.situacao}`,
              rota: ['/orcamentos', o.id],
            }),
          ),
        ),
        catchError(() => of([])),
      ),
    ];

    if (this.sessao.possuiFuncao('Administrador')) {
      pedidos.push(
        this.usuariosApi.listar(termo).pipe(
          map((res) =>
            (res.usuarios ?? []).slice(0, 4).map(
              (u): ResultadoBuscaGlobal => ({
                tipo: 'usuario',
                titulo: u.nome,
                detalhe: `${u.email} · ${u.funcao}`,
                rota: '/usuarios',
              }),
            ),
          ),
          catchError(() => of([])),
        ),
      );
    }

    return forkJoin(pedidos).pipe(
      map((grupos) => grupos.flat().slice(0, 12)),
    );
  }
}
