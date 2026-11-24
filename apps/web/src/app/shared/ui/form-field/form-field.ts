import { Component, input } from '@angular/core';

@Component({
  selector: 'app-form-field',
  standalone: true,
  templateUrl: './form-field.html',
  styleUrl: './form-field.css',
})
export class FormField {
  readonly label = input.required<string>();
  readonly forId = input.required<string>();
  readonly help = input<string | undefined>(undefined);
  readonly error = input<string | undefined>(undefined);
}
