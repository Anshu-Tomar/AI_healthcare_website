import {
  Component,
  DOCUMENT,
  OnInit,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SiteStore } from '../api/load';
import { Registered, Workshop } from '../api/models';
import { contactAnswers, contactQuestions } from '../shared/contact';
import { Consent, Done, Field, Submit } from '../shared/form-parts';
import { FormSender } from '../shared/form-sender';
import { actionLabel, formatAmount, formatCount } from '../shared/format';

/** The registration form. When the workshop is full, it is the form for the waiting list. */
@Component({
  selector: 'app-register-form',
  imports: [Consent, Done, Field, ReactiveFormsModule, RouterLink, Submit],
  templateUrl: './register-form.html',
  styleUrl: './register-form.css',
})
export class RegisterForm implements OnInit {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  readonly workshop = input.required<Workshop>();
  protected readonly site = inject(SiteStore).site;
  protected readonly amount = formatAmount;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    ...contactQuestions,
    email: ['', [Validators.required, Validators.pattern(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/)]],
    feeLabel: ['', Validators.required],
  });
  protected readonly sender = new FormSender(this.form);

  /** Changes when someone else takes the last seat while this person is typing. */
  protected readonly full = linkedSignal(() => this.workshop().status === 'full');
  protected readonly label = computed(() => actionLabel(this.full() ? 'full' : 'upcoming'));
  protected readonly seats = computed(() => {
    const { seatsLeft: left, seatsTotal } = this.workshop();
    return left
      ? `Only ${formatCount(left, 'seat')} left.`
      : `Only for the first ${seatsTotal} people.`;
  });
  protected readonly duplicate = signal(false);
  protected readonly done = signal('');

  private readonly feeLabel = toSignal(this.form.controls.feeLabel.valueChanges, {
    initialValue: this.form.controls.feeLabel.value,
  });
  protected readonly fee = computed(() =>
    this.workshop().fees.find((fee) => fee.label === this.feeLabel()),
  );

  /** The secret part of the payment link. It stays the same for every try, so when an answer gets
   *  lost on a bad connection, the next try opens the same registration. */
  private token = newToken();

  constructor() {
    this.form.controls.phone.valueChanges.subscribe(() => (this.token = newToken()));
  }

  /** With one fee, there is nothing to choose, and the fee needs no label. */
  ngOnInit(): void {
    const { fees } = this.workshop();
    if (fees.length !== 1) return;
    this.form.controls.feeLabel.clearValidators();
    this.form.controls.feeLabel.setValue(fees[0].label);
  }

  protected send(): void {
    this.duplicate.set(false);
    const url = `/api/workshops/${encodeURIComponent(this.workshop().slug)}`;
    const answers = () => contactAnswers(this.form.getRawValue(), this.document.location.search);
    if (this.full()) {
      this.sender.send<{ message: string }>(
        `${url}/waitlist`,
        answers,
        ({ message }) => this.done.set(message),
        (code) => this.full.set(code !== 'not_full'),
      );
    } else {
      this.sender.send<Registered>(
        `${url}/registrations`,
        () => ({ ...answers(), paymentToken: this.token }),
        ({ paymentToken }) => this.router.navigate(['/payment', paymentToken]),
        (code) => {
          this.full.set(code === 'full');
          this.duplicate.set(code === 'duplicate');
        },
      );
    }
  }
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
