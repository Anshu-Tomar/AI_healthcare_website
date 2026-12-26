import { Component, input } from '@angular/core';
import { FormSender } from '../shared/form-sender';

/** Always at the bottom of the screen in a long form: what happened, and "Save". */
@Component({
  selector: 'app-save-bar',
  template: `
    @if (sender().problem(); as message) {
      <p role="alert">{{ message }}</p>
    }
    <p role="status">{{ changed() ? 'Not saved yet' : saved() }}</p>
    <div class="buttons">
      <ng-content />
      <button class="button light" type="submit" [attr.aria-disabled]="sender().sending()">
        {{ sender().sending() ? 'Saving...' : 'Save' }}
      </button>
    </div>
  `,
  styles: `
    :host {
      position: sticky;
      z-index: 2;
      bottom: 0;
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      align-items: center;
      gap: 0.25rem 1.25rem;
      margin: 1rem calc(-1 * var(--gutter)) 0;
      padding: 0.75rem var(--gutter) calc(0.75rem + env(safe-area-inset-bottom));
      background: var(--ink);
      border-top: 2px solid var(--panel);
    }
    p {
      margin-right: auto;
    }
    [role='alert'] {
      flex-basis: 100%;
      font-weight: 800;
    }
    @media (min-width: 48rem) {
      :host {
        margin-inline: 0;
        padding-inline: 1.25rem;
        border: 0;
        border-radius: var(--radius) var(--radius) 0 0;
        background: var(--panel);
      }
    }
  `,
})
export class SaveBar {
  readonly sender = input.required<FormSender>();
  readonly changed = input.required<boolean>();
  /** The text after a save. Empty before the first save. */
  readonly saved = input.required<string>();
}
