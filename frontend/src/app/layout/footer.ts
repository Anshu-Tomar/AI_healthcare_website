import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteStore } from '../api/load';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  template: `
    <footer>
      <div class="wrap">
        <img src="/brand/logo-light.svg" alt="" width="156" height="40" />
        <p>For learning only. Not medical advice.</p>
        <nav aria-label="More pages">
          <a routerLink="/continue-payment">Continue my payment</a>
          <a routerLink="/privacy">Privacy</a>
        </nav>
        @if (site().contactEmail; as email) {
          <p>
            Contact: <a [href]="'mailto:' + email">{{ email }}</a>
          </p>
        }
      </div>
    </footer>
  `,
  styles: `
    footer {
      background: var(--night);
      padding-block: 2.5rem calc(2.5rem + var(--bar) + env(safe-area-inset-bottom));
    }
    .wrap {
      display: grid;
      gap: 0.25rem;
    }
    img {
      margin-bottom: 0.5rem;
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      column-gap: 1.5rem;
    }
    a {
      display: inline-block;
      padding-block: 0.625rem;
    }
    @media (min-width: 48rem) {
      footer {
        padding-block: 3rem;
      }
      .wrap {
        grid-template-columns: auto 1fr auto auto;
        align-items: center;
        gap: 2rem;
      }
      img {
        margin: 0;
      }
    }
  `,
})
export class Footer {
  protected readonly site = inject(SiteStore).site;
}
