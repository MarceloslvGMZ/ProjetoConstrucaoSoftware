import { Component } from '@angular/core';
import { PlaceholderPage } from '../../shared/ui/placeholder-page/placeholder-page';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [PlaceholderPage],
  template: `
    <app-placeholder-page
      title="Login"
      description="Acesso administrativo. Autenticação real na Fase 3."
    />
  `,
})
export class LoginPage {}
