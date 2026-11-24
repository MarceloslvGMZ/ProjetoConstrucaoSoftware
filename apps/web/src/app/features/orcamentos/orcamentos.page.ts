import { Component } from '@angular/core';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-orcamentos-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    <app-placeholder-page
      title="Orçamentos"
      description="Listagem e gestão de propostas. Implementação na Fase 9."
    />
  `,
})
export class OrcamentosPage {}
