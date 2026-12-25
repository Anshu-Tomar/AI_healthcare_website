import { Component } from '@angular/core';
import { Tube } from '../layout/tube';
import { NotifyForm } from './notify-form';

/** The home page when there is no upcoming workshop. */
@Component({
  selector: 'app-coming-soon',
  imports: [NotifyForm, Tube],
  template: `
    <section class="hero wrap">
      <h1>Next workshop <mark>coming soon</mark></h1>
      <app-tube class="tube" />
      <p class="intro">
        Leave your number. We will message you on WhatsApp when the date is ready.
      </p>
      <div class="card form"><app-notify-form /></div>
    </section>
  `,
  styleUrl: '../layout/hero.css',
  styles: `
    .intro {
      font-size: 1.1875rem;
    }
    @media (min-width: 48rem) {
      .intro {
        padding-bottom: 1.5rem;
      }
      .form {
        max-width: 30rem;
      }
      .tube {
        grid-row: 1 / span 3;
      }
    }
  `,
})
export class ComingSoon {}
