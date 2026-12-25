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
        <img src="/brand/logo.svg" alt="AI Healthcare Workshops" width="183" height="45" />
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
    .skip {
      position: absolute;
      z-index: 3;
      top: -5rem;
      left: 0.5rem;
      padding: 0.75rem 1rem;
      background: var(--ink);
      color: var(--white);
    }
    .skip:focus {
      top: 0.5rem;
    }
  `,
})
export class App {}
