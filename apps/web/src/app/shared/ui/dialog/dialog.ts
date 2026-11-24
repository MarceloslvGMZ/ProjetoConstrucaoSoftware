import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
@Component({
  selector: 'app-dialog',
  standalone: true,
  templateUrl: './dialog.html',
  styleUrl: './dialog.css',
})
export class Dialog implements AfterViewInit, OnDestroy {
  readonly open = input(false);
  readonly title = input.required<string>();
  readonly eyebrow = input<string | undefined>(undefined);
  readonly description = input<string | undefined>(undefined);
  readonly describedBy = input<string | undefined>(undefined);
  readonly closed = output<void>();

  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');
  private previouslyFocused: HTMLElement | null = null;
  private readonly onKeyDown = (event: KeyboardEvent) => this.handleKey(event);

  constructor() {
    effect(() => {
      if (this.open()) {
        queueMicrotask(() => this.activate());
      } else {
        this.deactivate();
      }
    });
  }

  ngAfterViewInit(): void {
    if (this.open()) {
      this.activate();
    }
  }

  ngOnDestroy(): void {
    this.deactivate();
  }

  fechar(): void {
    this.closed.emit();
  }

  private activate(): void {
    this.previouslyFocused = document.activeElement as HTMLElement | null;
    document.addEventListener('keydown', this.onKeyDown);
    const panel = this.panelRef()?.nativeElement;
    if (!panel) {
      return;
    }
    const focusable = this.focusables(panel);
    (focusable[0] ?? panel).focus();
  }

  private deactivate(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    this.previouslyFocused?.focus?.();
    this.previouslyFocused = null;
  }

  private handleKey(event: KeyboardEvent): void {
    if (!this.open()) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.fechar();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }

    const panel = this.panelRef()?.nativeElement;
    if (!panel) {
      return;
    }
    const items = this.focusables(panel);
    if (!items.length) {
      event.preventDefault();
      panel.focus();
      return;
    }

    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private focusables(root: HTMLElement): HTMLElement[] {
    const selector =
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => !el.hasAttribute('disabled') && el.tabIndex !== -1,
    );
  }
}
