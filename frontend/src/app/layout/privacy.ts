import { Component, inject } from '@angular/core';
import { SiteStore } from '../api/load';

/** /privacy. Change this text when a form or the database saves something new. */
@Component({
  selector: 'app-privacy',
  template: `
    <article class="wrap page">
      <h1>Your data and privacy</h1>

      <h2>What we collect</h2>
      <h3>When you register or join a waiting list</h3>
      <ul>
        <li>Your full name, email and WhatsApp number</li>
        <li>Your fee for the workshop</li>
        <li>
          When you register: your registration code, the status of your payment, and the transaction
          number (UTR) that you send us
        </li>
      </ul>
      <h3>When you use "Notify me"</h3>
      <ul>
        <li>Your full name and WhatsApp number</li>
      </ul>
      <h3>In both cases</h3>
      <ul>
        <li>The date and time, and that you agreed to get WhatsApp updates</li>
        <li>The ad or link that brought you here, if the link has this information</li>
      </ul>

      <h2>Why we collect it</h2>
      <ul>
        <li>Name, email and WhatsApp number: to contact you about the workshop</li>
        <li>Fee, code and transaction number: to check your payment and keep your seat</li>
        <li>Ad or link: to see which ads work</li>
      </ul>

      <h2>What we do not collect</h2>
      <ul>
        <li>
          We never ask for your card number, bank password or UPI PIN. You pay in your own app.
        </li>
        <li>This website puts no cookies on your phone and uses no tracking tools.</li>
        <li>
          To stop spam, our server counts how often an internet address (IP address) or a phone
          number sends a form. It does not save this count in our database.
        </li>
      </ul>

      <h2>Who can see it</h2>
      <p>
        Only the organiser of the workshops, after a login. Other visitors cannot see your data. It
        is stored on the servers of our hosting company.
      </p>

      <h2>How to delete your data</h2>
      @if (site().contactEmail; as email) {
        <p>
          Write to <a [href]="'mailto:' + email + '?subject=Delete%20my%20data'">{{ email }}</a>, or
          answer our WhatsApp message.
        </p>
      } @else {
        <p>Answer our WhatsApp message.</p>
      }
      <p>
        Ask us to delete your data, and tell us the WhatsApp number that you typed in the form. You
        can also ask us to stop the WhatsApp updates, or to correct your data.
      </p>
      <p>
        Every day we save a copy of our data, so nothing gets lost when a server breaks. Deleted
        data is in these copies for about 30 more days. After that it is gone there too.
      </p>
    </article>
  `,
  styles: `
    ul,
    p {
      max-width: 44rem;
    }
    h2 {
      margin-block: 2.5rem 0.75rem;
      font-size: 1.75rem;
    }
    h3 {
      margin-block: 1.25rem 0.375rem;
      font-size: 1.125rem;
    }
    ul {
      padding-left: 1.25rem;
      list-style: disc;
    }
    li,
    p {
      margin-bottom: 0.5rem;
      text-wrap: pretty;
    }
    li::marker {
      color: var(--lavender);
    }
  `,
})
export class Privacy {
  protected readonly site = inject(SiteStore).site;
}
