import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DOCUMENT, ElementRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { applyApiError, fieldError } from '../shared/form-errors';
import { keepTyped } from '../shared/keep-typed';
import { cleanPhone, phoneValidator } from '../shared/phone';
import { readUtm } from '../shared/utm';

@Component({
  selector: 'app-notify-form',
  imports: [ReactiveFormsModule],
  template: `
    @if (done(); as message) {
      <p class="done" role="status">{{ message }}</p>
    } @else {
      <form method="dialog" [formGroup]="form" (ngSubmit)="send()" novalidate>
        <div class="field">
          <label for="notify-name">Full name</label>
          <input
            id="notify-name"
            formControlName="fullName"
            autocomplete="name"
            maxlength="100"
            aria-describedby="notify-name-error"
            [attr.aria-invalid]="!!error('fullName')"
          />
          <p class="error" id="notify-name-error">{{ error('fullName') }}</p>
        </div>
        <div class="field">
          <label for="notify-phone">WhatsApp number</label>
          <div class="phone">
            <span class="mono" aria-hidden="true">+91</span>
            <input
              id="notify-phone"
              formControlName="phone"
              type="tel"
              autocomplete="tel-national"
              maxlength="20"
              aria-describedby="notify-phone-error"
              [attr.aria-invalid]="!!error('phone')"
            />
          </div>
          <p class="error" id="notify-phone-error">{{ error('phone') }}</p>
        </div>
        <div class="field">
          <label class="check">
            <input
              type="checkbox"
              formControlName="consent"
              aria-describedby="notify-consent-error"
              [attr.aria-invalid]="!!error('consent')"
            />
            I agree to get workshop updates on WhatsApp.
          </label>
          <p class="error" id="notify-consent-error">{{ error('consent') }}</p>
        </div>
        <!-- Spam robots fill this in. People never see it. -->
        <label class="hidden-text" aria-hidden="true">
          Leave this empty
          <input formControlName="website" tabindex="-1" autocomplete="off" />
        </label>
        @if (problem(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }
        <button class="button" type="submit" [attr.aria-disabled]="sending()">
          {{ sending() ? 'Sending...' : 'Notify me' }}
        </button>
      </form>
    }
  `,
  styles: `
    .button {
      width: 100%;
    }
    .done {
      font-size: 1.25rem;
      font-weight: 800;
      line-height: 1.3;
    }
  `,
})
export class NotifyForm {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    fullName: ['', [Validators.required, Validators.pattern(/\S.*\S/)]],
    phone: ['', [Validators.required, phoneValidator]],
    consent: [false, Validators.requiredTrue],
    website: [''],
  });
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly done = signal('');

  constructor() {
    keepTyped(this.form, this.host);
  }

  protected error(name: string): string {
    return fieldError(this.form, name);
  }

  protected send(): void {
    if (this.sending()) return;
    this.problem.set('');
    this.form.markAllAsTouched();
    const value = this.form.getRawValue();
    const phone = cleanPhone(value.phone);
    if (this.form.invalid || !phone) {
      this.host.querySelector<HTMLElement>('input.ng-invalid')?.focus();
      return;
    }
    this.sending.set(true);
    const body = { ...value, phone, ...readUtm(this.document.location.search) };
    this.http.post<{ message: string }>('/api/notify', body).subscribe({
      next: ({ message }) => this.done.set(message),
      error: (error: HttpErrorResponse) => {
        this.problem.set(applyApiError(this.form, error));
        this.sending.set(false);
      },
    });
  }
}
