import { Component, input, output } from '@angular/core';
import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [Dialog, Button],
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.css',
})
export class ConfirmDialog {
  readonly open = input(false);
  readonly title = input('Confirmar ação');
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirmar');
  readonly cancelLabel = input('Cancelar');
  readonly destructive = input(false);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  confirmar(): void {
    this.confirmed.emit();
  }

  cancelar(): void {
    this.cancelled.emit();
  }
}
