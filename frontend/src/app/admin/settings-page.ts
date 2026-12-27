import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { qrPicture } from '../payment/qr';
import { FormSender } from '../shared/form-sender';
import { AdminField } from './admin-field';
import { Ask } from './ask';
import { BackupCard } from './backup-card';
import { Loading, adminData } from './data';
import { Settings } from './models';
import { must } from './rules';
import { SaveBar } from './save-bar';
import { Unsaved } from './unsaved';

const UPI_ID = /^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,30}$/;

@Component({
  selector: 'app-settings-form',
  imports: [AdminField, ReactiveFormsModule, SaveBar],
  template: `
    <form method="dialog" [formGroup]="form" (ngSubmit)="save()" novalidate>
      <div class="card">
        <h2>Payments</h2>
        @if (!values().upiId || !values().upiName) {
          <p class="error">People cannot pay before you fill in both.</p>
        }
        <app-admin-field
          [sender]="sender"
          name="upiId"
          label="Your UPI ID"
          hint="It looks like name@bank. People see it only on their payment screen."
          [max]="100"
        />
        <app-admin-field
          [sender]="sender"
          name="upiName"
          label="Your name in the UPI app"
          [max]="100"
        />
        @if (qr(); as picture) {
          <div class="test">
            <img [src]="picture" alt="QR code with your UPI ID" width="160" height="160" />
            <p>
              <b>Test it:</b> scan this code with a UPI app. It must show the name of your bank
              account. You do not need to pay.
            </p>
          </div>
        }
      </div>
      <div class="card">
        <h2>For visitors</h2>
        <app-admin-field
          [sender]="sender"
          name="contactEmail"
          label="Contact email"
          hint="Everyone can see it at the bottom of each page."
          type="email"
          [max]="254"
        />
        <app-admin-field
          [sender]="sender"
          name="refundPolicy"
          label="Refund rule"
          hint="People see it in the registration form and on the payment screen."
          [rows]="4"
          [max]="2000"
        />
      </div>
      <app-save-bar [sender]="sender" [changed]="values() && form.dirty" [saved]="saved()" />
    </form>
  `,
  styles: `
    form {
      max-width: 44rem;
    }
    .card {
      margin-top: 1.25rem;
    }
    h2 {
      margin-bottom: 0.75rem;
    }
    h2 + .error {
      margin-bottom: 0.75rem;
    }
    .test {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .test p {
      flex: 1 1 12rem;
    }
  `,
})
export class SettingsForm implements OnInit {
  private readonly ask = inject(Ask);
  private readonly unsaved = inject(Unsaved);
  readonly settings = input.required<Settings>();
  protected readonly form = inject(FormBuilder).nonNullable.group({
    upiId: ['', must((v) => !v || UPI_ID.test(v), 'A UPI ID looks like name@bank.')],
    upiName: [''],
    contactEmail: [
      '',
      must((v) => !v || /^\S+@\S+\.\S+$/.test(v), 'Enter a full email, like name@example.com.'),
    ],
    refundPolicy: [''],
  });
  protected readonly sender = new FormSender(this.form);
  protected readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  protected readonly saved = signal('');
  private savedUpiId = '';

  /** Only the ID and the name, without an amount: so the admin can test them before saving. */
  protected readonly qr = computed(() => {
    const [id, name] = [this.values().upiId?.trim() ?? '', this.values().upiName?.trim() ?? ''];
    if (!UPI_ID.test(id) || !name) return '';
    return qrPicture(
      `upi://pay?pa=${encodeURIComponent(id)}&pn=${encodeURIComponent(name)}&cu=INR`,
    );
  });

  ngOnInit(): void {
    this.show(this.settings());
    this.unsaved.watch(this.form);
  }

  private show(settings: Settings): void {
    this.form.reset(settings);
    this.savedUpiId = settings.upiId;
  }

  protected async save(): Promise<void> {
    if (!this.sender.check()) return;
    const upiId = this.form.getRawValue().upiId.trim();
    const question = {
      title: 'Is this UPI ID correct?',
      text: `${upiId}\n\nAll new payments go there.`,
      yes: 'Yes, save it',
    };
    if (upiId && upiId !== this.savedUpiId && !(await this.ask.confirm(question))) return;
    this.sender.send<Settings>(
      '/api/admin/settings',
      () => this.form.getRawValue(),
      (settings) => {
        this.show(settings);
        this.sender.sending.set(false);
        this.saved.set('Saved. The website shows it now.');
      },
      undefined,
      'PUT',
    );
  }
}

/** /admin/settings */
@Component({
  selector: 'app-settings-page',
  imports: [BackupCard, Loading, SettingsForm],
  template: `
    <section class="wrap page">
      <h1>Settings</h1>
      <app-loading [data]="data" />
      @if (data.value(); as settings) {
        <app-settings-form [settings]="settings" />
        <app-backup-card />
      }
    </section>
  `,
})
export class SettingsPage {
  protected readonly data = adminData((get) => get<Settings>('/api/admin/settings'), {
    once: true,
  });
}
