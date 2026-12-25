import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WorkshopCard } from '../api/models';
import { formatDate } from '../shared/format';

/** Cards for the other upcoming workshops and for the past workshops. */
@Component({
  selector: 'app-workshop-list',
  imports: [RouterLink],
  template: `
    <section class="wrap" [attr.aria-label]="heading()">
      <h2>{{ heading() }}</h2>
      <ul>
        @for (w of workshops(); track w.slug) {
          <li class="panel">
            <p class="mono">
              <time [attr.datetime]="w.date">{{ date(w.date) }}</time>
              @if (w.status === 'full') {
                <span class="full">Full</span>
              }
            </p>
            <h3>
              <a [routerLink]="['/workshops', w.slug]">{{ w.hook }}</a>
            </h3>
            <p>{{ w.title }}</p>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    section {
      padding-bottom: var(--section);
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
      gap: 1.25rem;
      margin-top: 1.25rem;
    }
    h3 {
      margin-block: 0.5rem 0.25rem;
    }
    .full {
      margin-left: 0.5rem;
      padding: 0.125rem 0.75rem;
      border-radius: 9rem;
      background: var(--lavender);
      color: var(--ink);
      font-size: 0.9375rem;
    }
    a {
      text-decoration-color: var(--lavender);
      text-underline-offset: 0.2em;
    }
    /* The whole card opens the workshop */
    a::before {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
    }
    a:focus-visible {
      outline: none;
    }
    a:focus-visible::before {
      outline: 3px solid var(--yellow);
      outline-offset: 3px;
    }
  `,
})
export class WorkshopList {
  readonly heading = input.required<string>();
  readonly workshops = input.required<WorkshopCard[]>();
  protected readonly date = formatDate;
}
