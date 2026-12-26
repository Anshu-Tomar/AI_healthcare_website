import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Workshop } from '../api/models';
import { formatCount } from '../shared/format';

/** "Only 20 seats. Hurry up!" A tap opens the form.
 *  On phones it stands next to the logo, on computers next to the main button. */
@Component({
  selector: 'app-seats-badge',
  imports: [RouterLink],
  template: `
    <a [routerLink]="[]" fragment="register">
      {{ seats() }}
      <span class="hurry">Hurry up!</span>&ngsp;<span class="hidden-text">Go to the form</span>
    </a>
  `,
  styles: `
    :host {
      position: absolute;
      right: 0;
      bottom: 100%;
      display: flex;
      align-items: center;
      max-width: calc(100% - var(--logo) - 0.75rem);
      height: var(--header);
    }
    a {
      padding: 0.25rem 0.75rem 0.3125rem;
      border-radius: 0.875rem;
      background: var(--white);
      color: var(--ink);
      font-weight: 800;
      line-height: 1.15;
      letter-spacing: -0.01em;
      text-decoration: none;
      rotate: 3deg;
    }
    a:active {
      scale: 0.95;
    }
    .hurry {
      display: flex;
      align-items: center;
      gap: 0.4375rem;
      color: var(--red-text);
    }
    .hurry::before {
      content: '';
      width: 0.5625rem;
      height: 0.5625rem;
      border-radius: 50%;
      background: currentColor;
    }
    @media (min-width: 48rem) {
      :host {
        position: static;
        max-width: none;
        height: auto;
      }
      a {
        padding: 0.375rem 1rem 0.4375rem;
      }
    }
    /* It moves for less than 5 seconds. After that, people can read in peace. */
    @media (prefers-reduced-motion: no-preference) {
      a {
        animation: wave 0.4s 1.2s 2;
      }
      .hurry::before {
        animation: beat 0.9s 5;
      }
    }
    @keyframes wave {
      50% {
        rotate: -4deg;
      }
    }
    @keyframes beat {
      from {
        box-shadow: 0 0 0 0 #cf1434;
      }
      to {
        box-shadow: 0 0 0 0.5rem #cf143400;
      }
    }
  `,
})
export class SeatsBadge {
  readonly workshop = input.required<Workshop>();
  protected readonly seats = computed(() => {
    const { seatsLeft: left, seatsTotal } = this.workshop();
    return left ? `${formatCount(left, 'seat')} left` : `Only ${formatCount(seatsTotal, 'seat')}`;
  });
}
