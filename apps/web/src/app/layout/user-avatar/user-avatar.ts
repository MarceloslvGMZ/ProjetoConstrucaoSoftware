import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-user-avatar',
  standalone: true,
  templateUrl: './user-avatar.html',
  styleUrl: './user-avatar.css',
})
export class UserAvatar {
  readonly nome = input.required<string>();
  readonly size = input<'sm' | 'md'>('md');

  readonly iniciais = computed(() => {
    const nome = this.nome().trim();
    if (!nome) {
      return '?';
    }
    const partes = nome.split(/\s+/).filter(Boolean);
    if (partes.length === 1) {
      return partes[0].slice(0, 2).toUpperCase();
    }
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  });
}
