import { Component, input } from '@angular/core';

@Component({
  selector: 'app-placeholder-page',
  standalone: true,
  templateUrl: './placeholder-page.html',
  styleUrl: './placeholder-page.css',
})
export class PlaceholderPage {
  readonly title = input.required<string>();
  readonly description = input(
    'Tela em construção. A implementação completa entra nas fases seguintes do plano.',
  );
}
