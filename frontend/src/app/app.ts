import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet],
  template: `
    <a class="skip" [routerLink]="[]" fragment="main">Skip to the content</a>
    <router-outlet />
  `,
  styles: `
    .skip {
      position: absolute;
      z-index: 3;
      top: -5rem;
      left: 0.5rem;
      padding: 0.75rem 1rem;
      background: var(--yellow);
      color: var(--ink);
    }
    .skip:focus {
      top: 0.5rem;
    }
  `,
})
export class App {}
