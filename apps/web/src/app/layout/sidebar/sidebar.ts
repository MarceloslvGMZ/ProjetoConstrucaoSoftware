import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { UserAvatar } from '../user-avatar/user-avatar';
import { NavItem } from '../nav-items';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, UserAvatar],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar {
  readonly items = input.required<NavItem[]>();
  readonly open = input(false);
  readonly collapsed = input(false);
  /** Liga animações só depois do primeiro paint estável. */
  readonly animate = input(false);
  readonly userName = input.required<string>();
  readonly userRole = input.required<string>();
  readonly badgeEstoqueBaixo = input<number | null>(null);
  readonly navigated = output<void>();
  readonly closed = output<void>();
  readonly logout = output<void>();

  onNavigate(): void {
    this.navigated.emit();
  }

  fechar(): void {
    this.closed.emit();
  }
}
