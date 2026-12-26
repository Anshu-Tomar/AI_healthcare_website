import { Component, input } from '@angular/core';

/** One part of the workshop form. Closed, it shows in one line what the workshop has now.
 *  So the whole workshop fits on one phone screen, and the admin opens only what must change. */
@Component({
  selector: 'app-part',
  template: `
    <details class="card" [open]="open()">
      <summary>
        <span>
          {{ title() }}
          @if (isWrong()) {
            <span class="now error">Please check this part.</span>
          } @else {
            <span class="now">{{ now() }}</span>
          }
        </span>
      </summary>
      <ng-content />
    </details>
  `,
  styles: `
    details {
      padding: 0 1.25rem;
      border-radius: var(--radius);
    }
    details[open] {
      padding-bottom: 1rem;
    }
    .now {
      display: -webkit-box;
      overflow: hidden;
      margin-top: 0.125rem;
      font-size: 1rem;
      font-weight: 400;
      line-height: 1.35;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
  `,
})
export class Part {
  readonly title = input.required<string>();
  readonly now = input.required<string>();
  readonly isWrong = input.required<boolean>();
  readonly open = input(false);
}
