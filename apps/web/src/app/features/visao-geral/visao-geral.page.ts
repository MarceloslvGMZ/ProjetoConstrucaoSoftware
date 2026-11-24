import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Alert } from '../../shared/ui/alert/alert';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';
import { StatCard } from '../../shared/ui/stat-card/stat-card';

@Component({
  selector: 'app-visao-geral-page',
  standalone: true,
  imports: [PlaceholderPage, Alert, StatCard],
  templateUrl: './visao-geral.page.html',
  styleUrl: './visao-geral.page.css',
})
export class VisaoGeralPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  avisoPermissao = false;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      if (params.get('aviso') === 'permissao') {
        this.avisoPermissao = true;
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
