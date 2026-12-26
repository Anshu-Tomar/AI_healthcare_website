import { Payment } from '../api/models';
import { open } from '../testing';
import { ContinuePage } from './continue-page';
import { PaymentPage } from './payment-page';

const upi = { id: 'teacher@upi', name: 'Teacher Name', link: 'upi://pay?pa=teacher%40upi' };
const payment: Payment = {
  registrationCode: 'AI-1042',
  workshopSlug: 'demo',
  workshopTitle: 'Demo title',
  feeLabel: 'Student',
  amount: 299,
  utr: null,
  screen: 'pay',
  upi,
  paymentUrl: null,
};
const refund = 'If we cancel the class, you will get a full refund.';
const promise = [
  'We will check your payment and confirm your seat on WhatsApp within 24 hours.',
  'If we cannot confirm your seat, we will refund your payment and send a screenshot of the refund to your WhatsApp number.',
];

const show = (changes: Partial<Payment> = {}) =>
  open(PaymentPage, {
    token: 'secret',
    result: { data: { ...payment, ...changes }, problem: null },
  });

describe('PaymentPage', () => {
  it('pay: shows the fee, the code, the UPI ID and what happens next', async () => {
    const { page, texts } = await show();
    expect(texts('h1, .lead')).toEqual([
      'You are registered.',
      'Now pay ₹299 to get your seat. If we cannot confirm it, you get a full refund.',
    ]);
    expect(texts('dd')).toEqual([
      'AI-1042',
      'Demo title',
      'Student ₹299',
      'teacher@upi',
      'Teacher Name',
    ]);
    expect(texts('.promise p')).toEqual(promise);
    expect(page.textContent).toContain(refund);
    expect(page.textContent).not.toContain('pay with this link');
    expect(document.activeElement).toBe(page.querySelector('h1'));
  });

  it('pay: a fee without a label is only the amount', async () => {
    const { texts } = await show({ feeLabel: '', amount: 795 });
    expect(texts('dd')[2]).toBe('₹795');
  });

  it('pay: shows the payment link of the fee when there is one', async () => {
    const { field } = await show({ paymentUrl: 'https://example.com/pay' });
    expect(field('a[target=_blank]').getAttribute('href')).toBe('https://example.com/pay');
  });

  it.each<[Payment['screen'], string, string[]]>([
    ['submitted', 'Thank you. We got your transaction number.', []],
    ['paid', 'Your seat is confirmed.', []],
    ['waiting_list', 'This workshop is full.', ['Join the waiting list']],
    ['closed', 'Registration is closed.', ['See the next workshop']],
    ['not_ready', 'You are registered.', []],
  ])('%s: its own text, and nobody can pay', async (screen, title, buttons) => {
    const { page, texts } = await show({ screen, upi: null });
    expect(texts('h1')).toEqual([title]);
    expect(texts('.lead + .button')).toEqual(buttons);
    expect(texts('.promise p')).toEqual(screen === 'submitted' ? promise : []);
    expect(page.querySelector('img, .buttons')).toBeNull();
    expect(page.textContent).toContain('AI-1042');
    expect(page.textContent).not.toMatch(/undefined|null/);
    expect(page.textContent!.includes(refund)).toBe(!['waiting_list', 'closed'].includes(screen));
  });

  it('sends the transaction number, and then lets the person correct it', async () => {
    const { answer, field, fill, page, tap, texts } = await show();
    await fill({ utr: '1234' });
    await tap('form button');
    expect(texts('#utr-error')).toEqual(['This number must have 12 digits. Please check it.']);

    const url = '/api/payments/secret/utr';
    const saved = (utr: string): Payment => ({ ...payment, screen: 'submitted', upi: null, utr });
    await fill({ utr: '1234 5678 9012' });
    await tap('form button');
    expect(await answer(url, saved('123456789012'))).toEqual({ utr: '123456789012' });
    expect(texts('h1')).toEqual(['Thank you. We got your transaction number.']);
    expect(texts('.promise p')).toEqual(promise);
    expect(page.textContent).not.toContain('teacher@upi');
    expect(texts('dd').at(-1)).toBe('123456789012');

    page.querySelector('details')!.open = true;
    await fill({ utr: '999988887777' });
    await tap('form button');
    await answer(url, saved('999988887777'));
    expect(texts('dd').at(-1)).toBe('999988887777');
    expect(page.querySelector('details')!.open).toBe(false);
    expect(field('#utr').value).toBe('');
    expect(texts('form button')).toEqual(['Send the number']);
    expect(document.activeElement).toBe(page.querySelector('h1'));
  });

  it('shows why a transaction number was refused', async () => {
    const { answer, fill, tap, texts } = await show();
    await fill({ utr: '123456789012' });
    await tap('form button');
    const detail = { code: 'utr_used', message: 'This number was already used.' };
    await answer('/api/payments/secret/utr', { detail }, 409);
    expect(texts('h1, [role=alert], form button')).toEqual([
      'You are registered.',
      'This number was already used.',
      'Send the number',
    ]);
  });

  it('shows "Loading" first', async () => {
    const { texts } = await open(PaymentPage, {
      token: 'secret',
      result: { data: null, problem: null },
    });
    expect(texts('h1, .lead')).toEqual(['Your payment', 'Loading...']);
  });

  it('a wrong link shows "page not found"', async () => {
    const { texts } = await open(PaymentPage, {
      token: 'wrong',
      result: { data: null, problem: 'missing' },
    });
    expect(texts('h1')).toEqual(['We could not find this page']);
  });
});

describe('ContinuePage', () => {
  it('opens the payment of this number and code', async () => {
    const { answer, api, fill, opened, tap, texts } = await open(ContinuePage);
    await fill({ phone: '98765', registrationCode: 'hello' });
    await tap('button');
    api.expectNone('/api/payments/find');
    expect(texts('.error')).toEqual([
      'Enter a 10-digit Indian mobile number.',
      'Enter the number after AI-. It looks like 1042.',
    ]);

    await fill({ phone: '098765 43210', registrationCode: 'AI-1042' });
    await tap('button');
    const detail = { code: 'not_found', message: 'We could not find this number and code.' };
    const body = await answer('/api/payments/find', { detail }, 404);
    expect(body).toEqual({ phone: '9876543210', registrationCode: 'AI-1042' });
    expect(texts('[role=alert]')).toEqual([detail.message]);

    await fill({ registrationCode: '1043' });
    await tap('button');
    await answer('/api/payments/find', { registrationCode: 'AI-1043', paymentToken: 'secret' });
    expect(opened).toEqual([[['/payment', 'secret']]]);
  });
});
