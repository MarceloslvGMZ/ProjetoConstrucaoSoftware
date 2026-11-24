import { Component, input, output } from '@angular/core';
import { Button } from '../../shared/ui/button/button';
import { UserAvatar } from '../user-avatar/user-avatar';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [UserAvatar, Button],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header {
  readonly title = input.required<string>();
  readonly breadcrumb = input.required<string>();
  readonly userName = input.required<string>();
  readonly userRole = input.required<string>();
  readonly menuToggle = output<void>();
  readonly logout = output<void>();
}
