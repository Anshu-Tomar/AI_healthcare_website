import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { SiteStore } from '../api/load';
import { Registered } from '../api/models';
import { Field, Submit } from '../shared/form-parts';
import { FormSender } from '../shared/form-sender';
import { cleanPhone, phoneValidator } from '../shared/phone';

/** /continue-payment, for people who closed the payment screen. */
@Component({
  selector: 'app-continue-page',
  imports: [Field, ReactiveFormsModule, Submit],
  template: `
    <section class="wrap page">
      <h1>Continue my payment</h1>
      <p class="lead">Type the number and the code from your registration.</p>
      <div class="card">
        <form method="dialog" [formGroup]="form" (ngSubmit)="send()" novalidate>
          <app-field
            [sender]="sender"
            name="phone"
            label="WhatsApp number"
            type="tel"
            autocomplete="tel-national"
            prefix="+91"
          />
          <app-field
            [sender]="sender"
            name="registrationCode"
            label="Registration code"
            inputmode="numeric"
            prefix="AI-"
          />
          <app-submit [sender]="sender" label="Continue" />
        </form>
      </div>
      @if (site().contactEmail; as email) {
        <p>
          Did you lose your code? Write to <a [href]="'mailto:' + email">{{ email }}</a>.
        </p>
      }
    </section>
  `,
  styles: `
    .card {
      max-width: 32rem;
      margin-bottom: 1.5rem;
    }
  `,
})
export class ContinuePage {
  private readonly router = inject(Router);
  protected readonly site = inject(SiteStore).site;
  protected readonly form = inject(FormBuilder).nonNullable.group({
    phone: ['', [Validators.required, phoneValidator]],
    registrationCode: ['', [Validators.required, Validators.pattern(/^\W*(ai)?\W*\d{4,9}\W*$/i)]],
  });
  protected readonly sender = new FormSender(this.form);

  protected send(): void {
    this.sender.send<Registered>(
      '/api/payments/find',
      () => {
        const { phone, registrationCode } = this.form.getRawValue();
        return { phone: cleanPhone(phone), registrationCode };
      },
      ({ paymentToken }) => this.router.navigate(['/payment', paymentToken]),
    );
  }
}
