import { Component, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Payment } from '../api/models';
import { Field, Submit } from '../shared/form-parts';
import { FormSender } from '../shared/form-sender';

/** The 12-digit number (UTR) that proves a UPI payment. The admin checks it by hand. */
@Component({
  selector: 'app-utr-form',
  imports: [Field, ReactiveFormsModule, Submit],
  template: `
    <p class="help" id="utr-help">
      After you pay, open the payment in your UPI app and find the 12-digit number. Its name is UTR,
      UPI Ref. No. or UPI transaction ID.
    </p>
    <form method="dialog" [formGroup]="form" (ngSubmit)="send()" novalidate>
      <app-field
        [sender]="sender"
        name="utr"
        label="Transaction number (UTR)"
        inputmode="numeric"
      />
      <app-submit [sender]="sender" label="Send the number" />
    </form>
  `,
  styles: `
    .help {
      margin-bottom: 1rem;
    }
  `,
})
export class UtrForm {
  readonly token = input.required<string>();
  readonly sent = output<Payment>();
  protected readonly form = inject(FormBuilder).nonNullable.group({
    utr: ['', [Validators.required, Validators.pattern(/^\s*(\d\s*){12}$/)]],
  });
  protected readonly sender = new FormSender(this.form);

  protected send(): void {
    this.sender.send<Payment>(
      `/api/payments/${encodeURIComponent(this.token())}/utr`,
      () => ({ utr: this.form.getRawValue().utr.replace(/\s/g, '') }),
      (payment) => {
        // This form can stay on the page, for a correction.
        this.form.reset();
        this.sender.sending.set(false);
        this.sent.emit(payment);
      },
    );
  }
}
