import { Component, input } from '@angular/core';

@Component({
  selector: 'app-stat-card',
  standalone: true,
  templateUrl: './stat-card.html',
  styleUrl: './stat-card.css',
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly period = input<string | undefined>(undefined);
  readonly variation = input<string | undefined>(undefined);
  readonly icon = input<string | undefined>(undefined);
  readonly attention = input(false);
  readonly loading = input(false);
}
