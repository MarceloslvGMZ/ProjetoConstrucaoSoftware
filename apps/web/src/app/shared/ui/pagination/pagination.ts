import { Component, computed, input, model } from '@angular/core';
import { Button } from '../button/button';

@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [Button],
  templateUrl: './pagination.html',
  styleUrl: './pagination.css',
})
export class Pagination {
  readonly totalItems = input.required<number>();
  readonly pageSize = input(10);
  readonly page = model(1);

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalItems() / this.pageSize())),
  );

  readonly label = computed(() => {
    const total = this.totalItems();
    if (total === 0) {
      return '0 itens';
    }
    const start = (this.page() - 1) * this.pageSize() + 1;
    const end = Math.min(this.page() * this.pageSize(), total);
    return `${start}–${end} de ${total}`;
  });

  anterior(): void {
    this.page.update((p) => Math.max(1, p - 1));
  }

  proxima(): void {
    this.page.update((p) => Math.min(this.totalPages(), p + 1));
  }
}
