import { Component } from '@angular/core';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-visao-geral-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    <app-placeholder-page
      title="Visão geral"
      description="Indicadores e atalhos. Implementação na Fase 11."
    />
  `,
})
export class VisaoGeralPage {}
