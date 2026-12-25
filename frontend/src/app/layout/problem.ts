import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Problem } from '../api/load';

/** Shown when a page does not exist, or when the API does not answer. */
@Component({
  selector: 'app-problem',
  imports: [RouterLink],
  template: `
    <section class="wrap section">
      @if (kind() === 'missing') {
        <h1>We could not find this page</h1>
        <p>The link may be old or typed wrong.</p>
        <a class="button" routerLink="/">See the next workshop</a>
      } @else {
        <h1>This page did not load</h1>
        <p>The problem is on our side. Please try again in a minute.</p>
        <a class="button" [href]="url()">Try again</a>
      }
    </section>
  `,
  styles: `
    h1 {
      font-size: clamp(2.25rem, 1.6rem + 3vw, 3.5rem);
    }
    p {
      margin-block: 1rem 1.5rem;
    }
  `,
})
export class ProblemPage {
  private readonly router = inject(Router);
  readonly kind = input.required<Problem>();
  /** A normal link, so the browser loads the page again. */
  protected readonly url = computed(() => this.router.url);
}

@Component({
  selector: 'app-not-found',
  imports: [ProblemPage],
  template: `<app-problem kind="missing" />`,
})
export class NotFound {}
