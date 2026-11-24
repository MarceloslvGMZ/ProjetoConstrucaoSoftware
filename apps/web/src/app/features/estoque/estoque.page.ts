import { Component } from '@angular/core';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-estoque-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    <app-placeholder-page
      title="Estoque"
      description="Saldos e movimentações. Implementação na Fase 7."
    />
  `,
})
export class EstoquePage {}
