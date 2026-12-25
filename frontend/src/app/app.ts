import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Footer } from './layout/footer';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, Footer],
  template: `
    <a class="skip" [routerLink]="[]" fragment="main">Skip to the content</a>
    <header class="wrap">
      <a routerLink="/">
        <img src="/brand/logo-light.svg" alt="AI Healthcare Workshops" width="183" height="45" />
      </a>
    </header>
    <main id="main" tabindex="-1"><router-outlet /></main>
    <app-footer />
  `,
  styles: `
    header {
      padding-block: 0.75rem;
    }
    header a {
      display: inline-block;
    }
    @media (min-width: 48rem) {
      header {
        padding-block: 1.25rem 0.5rem;
      }
    }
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
