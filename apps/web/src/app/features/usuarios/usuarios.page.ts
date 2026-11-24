import { Component } from '@angular/core';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-usuarios-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    <app-placeholder-page
      title="Usuários"
      description="Listagem e cadastro de acessos. Implementação na Fase 5."
    />
  `,
})
export class UsuariosPage {}
