import { Component } from '@angular/core';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-agenda-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    <app-placeholder-page
      title="Agenda"
      description="Compromissos e serviços. Implementação na Fase 10."
    />
  `,
})
export class AgendaPage {}
