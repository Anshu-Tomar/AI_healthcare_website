import { Component, DOCUMENT, computed, inject, input, signal } from '@angular/core';
import { copyText } from '../payment/copy-text';
import { Registration } from './models';
import { adOf } from './text';

/** How many people each ad brought, and how many of them paid. */
export function countAds(people: Registration[]) {
  const ads = new Map<string, { name: string; people: number; paid: number }>();
  for (const person of people) {
    const name = adOf(person) || 'Without an ad link';
    const ad = ads.get(name) ?? { name, people: 0, paid: 0 };
    ad.people++;
    if (person.status === 'paid') ad.paid++;
    ads.set(name, ad);
  }
  return [...ads.values()].sort((a, b) => b.paid - a.paid || b.people - a.people);
}

/** "Which ad worked?", and the link that the admin puts into the next ad. */
@Component({
  selector: 'app-ads',
  template: `
    <h2 id="ads-title">Which ad worked?</h2>
    @if (ads().length) {
      <table aria-labelledby="ads-title">
        <thead>
          <tr>
            <th scope="col">Ad</th>
            <th scope="col">People</th>
            <th scope="col">Paid</th>
          </tr>
        </thead>
        <tbody>
          @for (ad of ads(); track ad.name) {
            <tr>
              <th scope="row">{{ ad.name }}</th>
              <td class="mono">{{ ad.people }}</td>
              <td class="mono">{{ ad.paid }}</td>
            </tr>
          }
        </tbody>
      </table>
    }
    <p>Use this link in your ad. Give each ad its own name at the end, like ad-1 and ad-2.</p>
    <p class="link mono">{{ link() }}</p>
    <button class="button quiet" type="button" (click)="copy()">Copy the link</button>
    <span class="note" role="status">{{ copied() ? 'Copied.' : '' }}</span>
  `,
  styles: `
    table {
      width: 100%;
      margin-block: 0.5rem 1rem;
      border-collapse: collapse;
    }
    th {
      padding: 0.5rem 0.75rem 0.5rem 0;
      font-weight: 400;
      text-align: left;
    }
    thead th {
      font-weight: 800;
    }
    th + th,
    td {
      width: 1%;
      padding-right: 0;
      text-align: right;
      white-space: nowrap;
    }
    th + th {
      padding-left: 1rem;
    }
    tbody tr {
      border-top: 2px solid var(--dash);
    }
    .link {
      margin-block: 0.5rem 0.75rem;
      font-size: 1rem;
    }
    .note {
      margin-left: 0.75rem;
    }
  `,
})
export class Ads {
  private readonly site = inject(DOCUMENT).location.origin;
  readonly people = input.required<Registration[]>();
  readonly slug = input.required<string>();
  protected readonly ads = computed(() => countAds(this.people()));
  protected readonly link = computed(
    () =>
      `${this.site}/workshops/${this.slug()}?utm_source=instagram&utm_medium=paid&utm_campaign=ad-1`,
  );
  protected readonly copied = signal(false);

  protected async copy(): Promise<void> {
    this.copied.set(await copyText(this.link()));
  }
}
