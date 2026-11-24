import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NavItem } from '../nav-items';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar {
  readonly items = input.required<NavItem[]>();
  readonly open = input(false);
  readonly navigated = output<void>();
  readonly closed = output<void>();

  onNavigate(): void {
    this.navigated.emit();
  }

  fechar(): void {
    this.closed.emit();
  }
}
