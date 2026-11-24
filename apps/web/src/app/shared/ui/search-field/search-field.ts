import { Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from '../button/button';

@Component({
  selector: 'app-search-field',
  standalone: true,
  imports: [FormsModule, Button],
  templateUrl: './search-field.html',
  styleUrl: './search-field.css',
})
export class SearchField {
  readonly label = input('Buscar');
  readonly placeholder = input('Buscar…');
  readonly value = model('');
  readonly cleared = output<void>();

  limpar(): void {
    this.value.set('');
    this.cleared.emit();
  }
}
