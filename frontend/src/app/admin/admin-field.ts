import { Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FormSender } from '../shared/form-sender';

/** One answer in an admin form, with its label, a short help text and its error. */
@Component({
  selector: 'app-admin-field',
  imports: [ReactiveFormsModule],
  host: { class: 'field' },
  template: `
    <label [attr.for]="name()" [class.hidden-text]="bare()">{{ label() }}</label>
    @if (hint(); as text) {
      <p class="hint" [attr.id]="name() + '-hint'">{{ text }}</p>
    }
    @if (rows(); as rows) {
      <textarea
        [formControl]="control()"
        [attr.id]="name()"
        [attr.rows]="rows"
        [attr.maxlength]="max()"
        [attr.aria-describedby]="help()"
        [attr.aria-invalid]="!!error()"
      ></textarea>
    } @else {
      <input
        [formControl]="control()"
        [attr.id]="name()"
        [attr.type]="type()"
        [attr.inputmode]="inputmode()"
        [attr.autocomplete]="autocomplete()"
        [attr.maxlength]="max()"
        [attr.aria-describedby]="help()"
        [attr.aria-invalid]="!!error()"
      />
    }
    <p class="error" [attr.id]="name() + '-error'">{{ error() }}</p>
  `,
})
export class AdminField {
  readonly sender = input.required<FormSender>();
  /** The place in the form and in the API, like "title" or "faqs.0.answer" */
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly type = input('text');
  readonly inputmode = input<string>();
  readonly autocomplete = input('off');
  /** The limit of the API */
  readonly max = input(200);
  /** More than one line of text */
  readonly rows = input(0);
  /** The label is only for screen readers, because the page already shows it. */
  readonly bare = input(false);
  protected readonly control = computed(
    () => this.sender().form.get(this.name()) as FormControl<string>,
  );
  protected readonly help = computed(
    () => (this.hint() ? `${this.name()}-hint ` : '') + `${this.name()}-error`,
  );

  protected error(): string {
    return this.sender().error(this.name());
  }
}
