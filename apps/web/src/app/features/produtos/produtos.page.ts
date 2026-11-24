import { Component } from '@angular/core';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-produtos-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    <app-placeholder-page
      title="Produtos"
      description="Catálogo de produtos. Implementação na Fase 6."
    />
  `,
})
export class ProdutosPage {}
