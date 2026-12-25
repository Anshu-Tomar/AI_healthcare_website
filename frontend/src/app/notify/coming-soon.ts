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
      <p class="intro">
        Leave your number. We will message you on WhatsApp when the date is ready.
      </p>
      <app-tube class="tube" />
      <div class="paper side"><app-notify-form /></div>
    </section>
  `,
  styleUrl: '../layout/hero.css',
  styles: `
    .intro {
      font-size: 1.1875rem;
    }
    .paper {
      padding-block: 1.5rem;
    }
    @media (min-width: 48rem) {
      .paper {
        padding: 2rem 8rem 1.5rem 1.75rem;
      }
    }
  `,
})
export class ComingSoon {}
