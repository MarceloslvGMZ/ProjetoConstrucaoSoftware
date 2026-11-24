import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { mensagemErroApi } from '../../core/auth/api-error';
import { SessaoService } from '../../core/auth/sessao.service';
import { formatCurrency, formatDate, statusTone } from '../../core/format';
import { PageHeader } from '../../layout/page-header/page-header';
import { Alert } from '../../shared/ui/alert/alert';
import { Button } from '../../shared/ui/button/button';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { LoadingState } from '../../shared/ui/loading-state/loading-state';
import { StatCard } from '../../shared/ui/stat-card/stat-card';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { IndicadoresApi, IndicadoresDto } from './indicadores.api';

@Component({
  selector: 'app-visao-geral-page',
  standalone: true,
  imports: [
    RouterLink,
    PageHeader,
    Alert,
    Button,
    StatCard,
    LoadingState,
    EmptyState,
    StatusBadge,
  ],
  templateUrl: './visao-geral.page.html',
  styleUrl: './visao-geral.page.css',
})
export class VisaoGeralPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(IndicadoresApi);
  private readonly sessao = inject(SessaoService);

  readonly money = formatCurrency;
  readonly date = formatDate;
  readonly tone = statusTone;

  readonly avisoPermissao = signal(false);
  readonly carregando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly dados = signal<IndicadoresDto | null>(null);

  readonly saudacao = computed(() => {
    const nome = this.sessao.nome();
    const hora = new Date().getHours();
    const periodo =
      hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
    return nome ? `${periodo}, ${nome}` : periodo;
  });

  readonly dataHoje = computed(() =>
    new Date().toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
  );

  readonly periodoLabel = computed(() => {
    const d = this.dados();
    if (!d) return 'Mês atual';
    const ini = new Date(d.periodoInicio);
    return ini.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      if (params.get('aviso') === 'permissao') {
        this.avisoPermissao.set(true);
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { aviso: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
    });
  }

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.api.obter().subscribe({
      next: (res) => {
        this.dados.set(res);
        this.carregando.set(false);
      },
      error: (err) => {
        this.carregando.set(false);
        this.dados.set(null);
        this.erro.set(mensagemErroApi(err));
      },
    });
  }
}
