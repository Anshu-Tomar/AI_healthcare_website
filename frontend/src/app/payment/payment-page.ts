import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Loaded, SiteStore } from '../api/load';
import { Payment } from '../api/models';
import { ProblemPage } from '../layout/problem';
import { formatAmount } from '../shared/format';
import { copyText } from './copy-text';
import { qrPicture } from './qr';
import { UtrForm } from './utr-form';

const TITLES: Record<Payment['screen'], string> = {
  pay: 'You are registered.',
  submitted: 'Thank you. We got your transaction number.',
  paid: 'Your seat is confirmed.',
  waiting_list: 'This workshop is full.',
  closed: 'Registration is closed.',
  not_ready: 'You are registered.',
};

/** /payment/:token. The token is secret, so only the person who registered can open this page. */
@Component({
  selector: 'app-payment-page',
  imports: [NgTemplateOutlet, ProblemPage, RouterLink, UtrForm],
  templateUrl: './payment-page.html',
  styleUrl: './payment-page.css',
  // Our server sends only "Loading". The phone then builds the page new (see loadPayment).
  host: { ngSkipHydration: 'true' },
})
export class PaymentPage {
  readonly token = input.required<string>();
  readonly result = input.required<Loaded<Payment>>();
  protected readonly site = inject(SiteStore).site;
  protected readonly amount = formatAmount;
  /** Changes after the person sends the transaction number. */
  protected readonly payment = linkedSignal(() => this.result().data);
  protected readonly title = computed(() => {
    const payment = this.payment();
    return payment ? TITLES[payment.screen] : '';
  });
  protected readonly qr = computed(() => {
    const link = this.payment()?.upi?.link;
    return link ? qrPicture(link) : '';
  });
  /** What happened after a tap on "Copy UPI ID" or "Download QR" */
  protected readonly note = signal('');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  constructor() {
    // After every answer, start at the top again. Screen readers read the title there.
    afterRenderEffect(() => {
      if (this.payment()) this.heading()?.nativeElement.focus();
    });
  }

  protected async copyUpiId(id: string): Promise<void> {
    const copied = await copyText(id);
    this.note.set(copied ? 'UPI ID copied.' : 'Press and hold the UPI ID to copy it.');
  }
}
