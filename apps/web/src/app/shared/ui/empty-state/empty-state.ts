import { Component, input } from '@angular/core';

export type EmptyKind = 'empty' | 'filtered';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  templateUrl: './empty-state.html',
  styleUrl: './empty-state.css',
})
export class EmptyState {
  readonly kind = input<EmptyKind>('empty');
  readonly title = input<string | undefined>(undefined);
  readonly description = input<string | undefined>(undefined);

  resolvedTitle(): string {
    if (this.title()) {
      return this.title()!;
    }
    return this.kind() === 'filtered'
      ? 'Nenhum resultado para os filtros'
      : 'Nenhum registro encontrado';
  }

  resolvedDescription(): string {
    if (this.description()) {
      return this.description()!;
    }
    return this.kind() === 'filtered'
      ? 'Ajuste ou limpe os filtros para ver outros itens.'
      : 'Quando houver dados, eles aparecerão aqui.';
  }
}
