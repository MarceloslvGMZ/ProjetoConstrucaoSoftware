import { Component, input, output } from '@angular/core';
import { Button } from '../button/button';

export type AlertTone = 'info' | 'positive' | 'attention';

@Component({
  selector: 'app-alert',
  standalone: true,
  imports: [Button],
  templateUrl: './alert.html',
  styleUrl: './alert.css',
})
export class Alert {
  readonly tone = input<AlertTone>('info');
  readonly title = input<string | undefined>(undefined);
  readonly dismissible = input(false);
  readonly dismissed = output<void>();
}
