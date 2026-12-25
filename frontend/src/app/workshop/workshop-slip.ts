import { Component, computed, input } from '@angular/core';
import { Workshop } from '../api/models';
import { formatAmount, formatDate, formatDuration, formatTime } from '../shared/format';

/** The white lab report slip with the most important facts. */
@Component({
  selector: 'app-workshop-slip',
  template: `
    <section class="paper" aria-labelledby="slip-title">
      <header>
        <h2 id="slip-title">Workshop details</h2>
        @if (note(); as note) {
          <p class="note mono">{{ note }}</p>
        }
      </header>
      <dl class="rows mono">
        <div>
          <dt>Date</dt>
          <dd>
            <mark
              ><time [attr.datetime]="workshop().date">{{ date() }}</time></mark
            >
          </dd>
        </div>
        @if (time(); as time) {
          <div>
            <dt>Time</dt>
            <dd>{{ time }}</dd>
          </div>
        }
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
          @if (workshop().fees.length) {
            <div>
              <dt>Fee</dt>
              @for (fee of workshop().fees; track fee.label) {
                <dd>{{ fee.label }} {{ amount(fee.amount) }}</dd>
              }
            </div>
          }
          <div>
            <dt>Seats</dt>
            <dd>{{ workshop().seatsTotal }}</dd>
          </div>
        }
      </dl>
    </section>
  `,
  styles: `
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.75rem;
      padding: 0 var(--tube-over-header, 0) 0.75rem 0;
      border-bottom: 3px solid var(--ink);
    }
    h2 {
      font-size: 1.375rem;
    }
    .note {
      padding: 0.125rem 0.5rem;
      background: var(--ink);
      color: var(--white);
      font-size: 0.9375rem;
    }
    dl > div {
      display: grid;
      grid-template-columns: 4.5rem minmax(0, 1fr);
      gap: 0 0.75rem;
      padding-block: 0.625rem;
    }
    dt {
      grid-row: 1 / span 9;
      font-size: 0.9375rem;
      line-height: 1.6;
    }
    dd {
      grid-column: 2;
      min-width: 0;
      margin-right: var(--tube-over-rows, 0);
    }
  `,
})
export class WorkshopSlip {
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
