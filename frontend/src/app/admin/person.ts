import { Component, computed, input, signal } from '@angular/core';
import { Contact, Waiting } from './models';
import { adOf, formatMoment } from './text';

/** One person in a list. Closed: only the name and the code. Open: what the page puts into it,
 *  like the buttons, and then the data of the person. */
@Component({
  selector: 'app-person',
  template: `
    <h3>
      <button
        class="opener"
        type="button"
        [attr.aria-expanded]="isOpen()"
        (click)="isOpen.set(!isOpen())"
      >
        <span class="name">{{ person().fullName }}</span>
        @if (code(); as code) {
          <span class="mono">{{ code }}</span>
        }
      </button>
    </h3>
    <div [hidden]="!isOpen() && !todo()"><ng-content select="[main]" /></div>
    <div [hidden]="!isOpen()">
      <dl class="rows">
        <div>
          <dt>WhatsApp</dt>
          <dd class="mono">{{ person().phone.slice(0, 5) }} {{ person().phone.slice(5) }}</dd>
        </div>
        @if (person().email; as email) {
          <div>
            <dt>Email</dt>
            <dd>
              <a [href]="'mailto:' + email">{{ email }}</a>
            </dd>
          </div>
        }
        <div>
          <dt>{{ joined() }}</dt>
          <dd>{{ moment(person().createdAt) }}</dd>
        </div>
        @if (ad(); as ad) {
          <div>
            <dt>Came from</dt>
            <dd>{{ ad }}</dd>
          </div>
        }
      </dl>
      <ng-content />
    </div>
  `,
  styles: `
    :host {
      display: flow-root;
      padding-inline: 1.25rem;
    }
    button {
      width: 100%;
      padding-inline: 0;
      border: 0;
      background: none;
      color: inherit;
      font-family: inherit;
      text-align: left;
    }
    .name {
      flex: 1;
    }
    .mono {
      font-weight: 500;
    }
    dl {
      margin-bottom: 0.5rem;
    }
    dl > div {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding-block: 0.5rem;
    }
    dt {
      flex: none;
    }
    dd {
      text-align: right;
    }
    a {
      display: inline-block;
      margin-block: -0.625rem;
      padding-block: 0.625rem;
    }
  `,
})
export class Person {
  readonly person = input.required<Contact & Partial<Waiting>>();
  readonly code = input('');
  /** The admin must do something here, so the buttons are always visible. */
  readonly todo = input(false);
  /** The name of the date */
  readonly joined = input('Registered');
  protected readonly isOpen = signal(false);
  protected readonly ad = computed(() => adOf(this.person()));
  protected readonly moment = formatMoment;
}
