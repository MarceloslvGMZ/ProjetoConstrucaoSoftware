import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-visao-geral-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    @if (avisoPermissao) {
      <div class="aviso" role="status">
        Seu perfil não tem permissão para acessar essa área.
      </div>
    }
    <app-placeholder-page
      title="Visão geral"
      description="Indicadores e atalhos. Implementação na Fase 11."
    />
  `,
  styles: `
    .aviso {
      margin: 1.5rem 1.5rem 0;
      padding: 0.85rem 1rem;
      border-radius: var(--radius-control);
      background: var(--color-attention-soft);
      border: 1px solid var(--color-attention);
      color: var(--color-text);
    }
  `,
})
export class VisaoGeralPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  avisoPermissao = false;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.avisoPermissao = params.get('aviso') === 'permissao';
      if (this.avisoPermissao) {
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { aviso: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
    });
  }
}
