import { Component, computed, input } from '@angular/core';
import { Workshop } from '../api/models';
import { formatAmount, formatDate, formatDuration, formatTime } from '../shared/format';

/** The most important facts, in tiles. */
@Component({
  selector: 'app-workshop-facts',
  template: `
    <section aria-labelledby="facts-title">
      <h2 id="facts-title" class="hidden-text">Workshop details</h2>
      <dl class="mono">
        <div class="when">
          <dt>{{ time() ? 'Date and time' : 'Date' }}</dt>
          <dd class="date">
            <time [attr.datetime]="workshop().date">{{ date() }}</time>
          </dd>
          @if (time(); as time) {
            <dd>{{ time }}</dd>
          }
          @if (note(); as note) {
            <dd class="note">{{ note }}</dd>
          }
        </div>
        <div>
          <dt>Length</dt>
          <dd>{{ duration() }}</dd>
        </div>
        <div>
          <dt>Mode</dt>
          <dd>{{ workshop().mode }}</dd>
        </div>
        <div>
          <dt>Level</dt>
          <dd>{{ workshop().level }}</dd>
        </div>
        @if (workshop().status !== 'completed') {
          <div>
            <dt>Seats</dt>
            <dd>{{ workshop().seatsTotal }}</dd>
            @if (workshop().seatsLeft; as left) {
              <dd>{{ left }} left</dd>
            }
          </div>
          @if (workshop().fees.length) {
            <div class="fee" [class.named]="workshop().fees[0].label">
              <dt>Fee</dt>
              @for (fee of workshop().fees; track fee.label) {
                <dd>
                  @if (fee.label) {
                    <span>{{ fee.label }}</span>&ngsp;
                  }
                  <b>{{ amount(fee.amount) }}</b>
                </dd>
              }
            </div>
          }
        }
      </dl>
    </section>
  `,
  styles: `
    dl {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.5rem;
      border-radius: var(--radius);
      background: var(--ink); /* the tube must not show between the tiles */
    }
    dl > div {
      position: relative;
      padding: 0.75rem 1rem 0.875rem;
      border-radius: var(--radius);
      background: var(--panel);
    }
    dt {
      color: var(--lavender);
      font-size: 0.9375rem;
      line-height: 1.5;
    }
    dd {
      line-height: 1.35;
    }
    dl > .when {
      grid-column: 1 / -1;
      background: var(--lavender);
      color: var(--ink);
    }
    .when dt {
      color: inherit;
    }
    .date {
      margin-top: 0.125rem;
      font-size: 1.625rem;
      line-height: 1.2;
      letter-spacing: -0.04em;
    }
    .note {
      position: absolute;
      top: 0.5rem;
      right: 0.625rem;
      padding: 0 0.75rem;
      border-radius: 9rem;
      background: var(--ink);
      color: var(--white);
      font-size: 0.9375rem;
      line-height: 1.5;
    }
    dl > .fee {
      grid-column: 1 / -1;
    }
    .fee dd {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 1rem;
    }
    b {
      flex: none;
      font-size: 1.375rem;
      font-weight: inherit;
    }
    @media (min-width: 48rem) {
      dl {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
      dl > .when,
      dl > .fee {
        grid-column: span 2;
      }
    }
    @media (min-width: 75rem) {
      dl {
        display: flex;
      }
      dl > div {
        flex: 1;
      }
      dl > .when {
        flex: 0 0 19rem;
      }
      dl > .named {
        flex: 0 0 16rem;
      }
    }
  `,
})
export class WorkshopFacts {
  readonly workshop = input.required<Workshop>();
  protected readonly amount = formatAmount;
  protected readonly date = computed(() => formatDate(this.workshop().date));
  protected readonly duration = computed(() => formatDuration(this.workshop().durationMinutes));
  /** A past workshop without a time must not say "will be announced soon". */
  protected readonly time = computed(() =>
    this.workshop().status === 'completed' && !this.workshop().startTime
      ? ''
      : formatTime(this.workshop()),
  );
  protected readonly note = computed(
    () => ({ upcoming: '', full: 'Full', completed: 'Completed' })[this.workshop().status],
  );
}
