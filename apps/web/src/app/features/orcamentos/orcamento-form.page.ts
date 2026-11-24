import { Component, input } from '@angular/core';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-orcamento-form-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    <app-placeholder-page
      [title]="pageTitle()"
      description="Formulário de orçamento. Implementação na Fase 9."
    />
  `,
})
export class OrcamentoFormPage {
  readonly id = input<string | undefined>();

  pageTitle(): string {
    return this.id() ? `Orçamento ${this.id()}` : 'Novo orçamento';
  }
}
