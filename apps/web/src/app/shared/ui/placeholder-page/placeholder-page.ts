import { Component, input, signal } from '@angular/core';
import { PageHeader } from '../../../layout/page-header/page-header';
import { Alert } from '../alert/alert';
import { Button } from '../button/button';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { EmptyState } from '../empty-state/empty-state';
import { Panel } from '../panel/panel';
import { StatusBadge } from '../status-badge/status-badge';

@Component({
  selector: 'app-placeholder-page',
  standalone: true,
  imports: [
    PageHeader,
    Panel,
    Alert,
    Button,
    StatusBadge,
    EmptyState,
    ConfirmDialog,
  ],
  templateUrl: './placeholder-page.html',
  styleUrl: './placeholder-page.css',
})
export class PlaceholderPage {
  readonly title = input.required<string>();
  readonly description = input(
    'Tela em construção. A implementação completa entra nas fases seguintes do plano.',
  );

  readonly confirmOpen = signal(false);

  abrirConfirmacao(): void {
    this.confirmOpen.set(true);
  }

  fecharConfirmacao(): void {
    this.confirmOpen.set(false);
  }
}
