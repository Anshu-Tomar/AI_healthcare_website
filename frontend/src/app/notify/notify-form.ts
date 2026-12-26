import { Component, DOCUMENT, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { contactAnswers, contactQuestions } from '../shared/contact';
import { Consent, Done, Field, Submit } from '../shared/form-parts';
import { FormSender } from '../shared/form-sender';

@Component({
  selector: 'app-notify-form',
  imports: [Consent, Done, Field, ReactiveFormsModule, Submit],
  template: `
    @if (done(); as message) {
      <app-done>{{ message }}</app-done>
    } @else {
      <form method="dialog" [formGroup]="form" (ngSubmit)="send()" novalidate>
        <app-field [sender]="sender" name="fullName" label="Full name" autocomplete="name" />
        <app-field
          [sender]="sender"
          name="phone"
          label="WhatsApp number"
          type="tel"
          autocomplete="tel-national"
          prefix="+91"
        />
        <app-consent [sender]="sender" />
        <app-submit [sender]="sender" label="Notify me" />
      </form>
    }
  `,
})
export class NotifyForm {
  private readonly document = inject(DOCUMENT);
  protected readonly form = inject(FormBuilder).nonNullable.group(contactQuestions);
  protected readonly sender = new FormSender(this.form);
  protected readonly done = signal('');

  protected send(): void {
    this.sender.send<{ message: string }>(
      '/api/notify',
      () => contactAnswers(this.form.getRawValue(), this.document.location.search),
      ({ message }) => this.done.set(message),
    );
  }
}
