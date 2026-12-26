import { Component, ElementRef, afterNextRender, computed, inject, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FormSender } from './form-sender';

/** One text field with its label and its error. */
@Component({
  selector: 'app-field',
  imports: [ReactiveFormsModule],
  host: { class: 'field' },
  template: `
    <label [attr.for]="name()">{{ label() }}</label>
    <div [class.line]="prefix()">
      @if (prefix(); as text) {
        <span class="mono" aria-hidden="true">{{ text }}</span>
      }
      <input
        [formControl]="control()"
        [attr.id]="name()"
        [attr.name]="name()"
        [attr.type]="type()"
        [attr.inputmode]="inputmode()"
        [attr.autocomplete]="autocomplete()"
        maxlength="100"
        [attr.aria-describedby]="name() + '-error'"
        [attr.aria-invalid]="!!error()"
      />
    </div>
    <p class="error" [attr.id]="name() + '-error'">{{ error() }}</p>
  `,
  styles: `
    .line {
      display: grid;
      grid-template-columns: auto 1fr;
      align-items: center;
      gap: 0.625rem;
    }
  `,
})
export class Field {
  readonly sender = input.required<FormSender>();
  /** The same name as in the form and in the API */
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly type = input('text');
  readonly inputmode = input<string>();
  readonly autocomplete = input('off');
  /** Fixed text in front, like "+91". People can still type it. */
  readonly prefix = input('');
  protected readonly control = computed(
    () => this.sender().form.get(this.name()) as FormControl<string>,
  );

  protected error(): string {
    return this.sender().error(this.name());
  }
}

/** The WhatsApp question, and a hidden field that only spam robots fill in. */
@Component({
  selector: 'app-consent',
  imports: [ReactiveFormsModule, RouterLink],
  host: { class: 'field' },
  template: `
    <ng-container [formGroup]="sender().form">
      <label class="check">
        <input
          type="checkbox"
          name="consent"
          formControlName="consent"
          aria-describedby="consent-error"
          [attr.aria-invalid]="!!error()"
        />
        I agree to get workshop updates on WhatsApp.
      </label>
      <p class="error" id="consent-error">{{ error() }}</p>
      <a routerLink="/privacy" target="_blank"
        >How we use your data<span class="hidden-text"> (opens a new tab)</span></a
      >
      <label class="hidden-text" aria-hidden="true">
        Leave this empty
        <input name="website" formControlName="website" tabindex="-1" autocomplete="off" />
      </label>
    </ng-container>
  `,
  styles: `
    a {
      display: inline-block;
      padding: 0.625rem 0 0.625rem 2.375rem; /* under the text, not under the box */
    }
  `,
})
export class Consent {
  readonly sender = input.required<FormSender>();

  protected error(): string {
    return this.sender().error('consent');
  }
}

/** The answer that takes the place of a form. It moves itself onto the screen, because the page
 *  gets shorter without the form. Screen readers read it. */
@Component({
  selector: 'app-done',
  host: { tabindex: '-1' },
  template: `<ng-content />`,
  styles: `
    :host {
      display: block;
      scroll-margin-block: 6rem;
      font-size: 1.25rem;
      font-weight: 800;
      line-height: 1.3;
    }
  `,
})
export class Done {
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => host.focus());
  }
}

/** The problem message and the button at the end of a form. */
@Component({
  selector: 'app-submit',
  template: `
    @if (sender().problem(); as message) {
      <p class="error" role="alert">{{ message }}</p>
    }
    <ng-content />
    <button class="button" type="submit" [attr.aria-disabled]="sender().sending()">
      {{ sender().sending() ? 'Sending...' : label() }}
    </button>
  `,
  styles: `
    .error {
      margin-bottom: 0.75rem;
    }
    .button {
      width: 100%;
    }
  `,
})
export class Submit {
  readonly sender = input.required<FormSender>();
  readonly label = input.required<string>();
}
