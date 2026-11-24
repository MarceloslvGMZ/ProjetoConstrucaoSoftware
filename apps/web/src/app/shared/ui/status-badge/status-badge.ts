import { Component, computed, input } from '@angular/core';

export type StatusTone = 'neutral' | 'positive' | 'attention' | 'muted';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  templateUrl: './status-badge.html',
  styleUrl: './status-badge.css',
})
export class StatusBadge {
  readonly label = input.required<string>();
  readonly tone = input<StatusTone>('neutral');

  readonly toneClass = computed(() => `badge--${this.tone()}`);
}
