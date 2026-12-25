import { Component, inject } from '@angular/core';
import { SiteStore } from '../api/load';

@Component({
  selector: 'app-footer',
  template: `
    <footer>
      <div class="wrap">
        <img src="/brand/logo-light.svg" alt="" width="163" height="40" />
        <p>For learning only. Not medical advice.</p>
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
      background: var(--ink);
      color: var(--white);
      /* Room for the fixed button on phones */
      padding-block: 2.5rem calc(7rem + env(safe-area-inset-bottom));
    }
    .wrap {
      display: grid;
      gap: 0.75rem;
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
        grid-template-columns: auto 1fr auto;
        align-items: center;
        gap: 2rem;
      }
    }
  `,
})
export class Footer {
  protected readonly site = inject(SiteStore).site;
}
