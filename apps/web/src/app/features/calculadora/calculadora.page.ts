import { Component } from '@angular/core';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-calculadora-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    <app-placeholder-page
      title="Calculadora"
      description="Cálculo de materiais. Implementação na Fase 8."
    />
  `,
})
export class CalculadoraPage {}
