import { Component, input } from '@angular/core';

@Component({
  selector: 'app-panel',
  standalone: true,
  templateUrl: './panel.html',
  styleUrl: './panel.css',
})
export class Panel {
  readonly title = input<string | undefined>(undefined);
  readonly description = input<string | undefined>(undefined);
}
