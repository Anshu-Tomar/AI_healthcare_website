import {
  Component,
  DOCUMENT,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Workshop } from '../api/models';
import { actionLabel, formatDayMonth, formatLowestFee } from '../shared/format';

/** On phones: the main button, fixed at the bottom of the screen.
 *  It hides while the form is on the screen. The form has its own button, and needs the space. */
@Component({
  selector: 'app-register-bar',
  imports: [RouterLink],
  template: `
    <div class="bar" [hidden]="formOnScreen()">
      <p class="mono">
        <span>{{ day() }}</span> <span>{{ fee() }}</span>
      </p>
      <a class="button" [routerLink]="[]" fragment="register">{{ label() }}</a>
    </div>
  `,
  styles: `
    .bar[hidden] {
      display: none;
    }
    .bar {
      position: fixed;
      z-index: 2;
      inset: auto 0 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.625rem var(--gutter) calc(0.625rem + env(safe-area-inset-bottom));
      background: var(--panel);
      border-top: 1px solid var(--dash);
    }
    p {
      font-size: 0.9375rem;
      line-height: 1.35;
    }
    span {
      display: block;
      white-space: nowrap;
    }
    .button {
      flex: 0 1 auto;
      padding-inline: 1.125rem;
    }
    @media (min-width: 48rem) {
      .bar {
        display: none;
      }
    }
  `,
})
export class RegisterBar {
  readonly workshop = input.required<Workshop>();
  protected readonly label = computed(() => actionLabel(this.workshop().status));
  protected readonly day = computed(() => formatDayMonth(this.workshop().date));
  protected readonly fee = computed(() => formatLowestFee(this.workshop().fees));
  protected readonly formOnScreen = signal(false);

  constructor() {
    const document = inject(DOCUMENT);
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      const watcher = new IntersectionObserver((changes) =>
        this.formOnScreen.set(changes.at(-1)!.isIntersecting),
      );
      watcher.observe(document.querySelector('#register form')!);
      destroyed.onDestroy(() => watcher.disconnect());
    });
  }
}
