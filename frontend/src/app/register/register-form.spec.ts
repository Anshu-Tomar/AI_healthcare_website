import { open, workshop } from '../testing';
import { RegisterForm } from './register-form';

const url = '/api/workshops/demo/registrations';
const waitlist = '/api/workshops/demo/waitlist';
const answers = {
  fullName: 'Asha Rao',
  email: 'asha@example.com',
  phone: '+91 98765 43210',
  feeLabel: 'Student',
  consent: true,
};
const refuse = (code: string) => ({ detail: { code, message: `Message: ${code}` } });

describe('RegisterForm', () => {
  it('explains what is missing, and goes to the first wrong field', async () => {
    const { api, field, fill, tap, texts } = await open(RegisterForm, { workshop });
    await fill({ fullName: 'Asha Rao', email: 'asha@example', phone: '1234567890' });
    await tap('button');
    api.expectNone(url);
    expect(texts('.error')).toEqual([
      '',
      'Enter a full email, like name@example.com.',
      'Enter a 10-digit Indian mobile number.',
      'Choose one.',
      'Please tick this box, so we can message you.',
    ]);
    expect(document.activeElement).toBe(field('#email'));
  });

  it('shows the correct fee after the choice', async () => {
    const { fill, texts } = await open(RegisterForm, { workshop });
    expect(texts('.total')).toEqual([]);
    await fill({ feeLabel: 'Student' });
    expect(texts('.total')).toEqual(['Your fee ₹299']);
    await fill({ feeLabel: 'Professional' });
    expect(texts('.total')).toEqual(['Your fee ₹499']);
  });

  it('asks for no choice when there is only one fee', async () => {
    const one = { ...workshop, fees: [{ label: 'For everyone', amount: 1250 }] };
    const { answer, field, fill, tap, texts } = await open(RegisterForm, { workshop: one });
    expect(field('fieldset, [name=feeLabel]')).toBeNull();
    expect(texts('.total')).toEqual(['Your fee ₹1,250']);
    const { feeLabel: _, ...others } = answers;
    await fill(others);
    await tap('button');
    expect((await answer(url, {}, 502)).feeLabel).toBe('For everyone');
  });

  it('sends the answers and opens the payment screen', async () => {
    const { answer, fill, opened, tap, texts } = await open(RegisterForm, { workshop });
    await fill(answers);
    await tap('button');
    const body = await answer(url, { registrationCode: 'AI-1001', paymentToken: 'secret' }, 201);
    expect(body).toEqual({
      ...answers,
      phone: '9876543210',
      website: '',
      utmSource: '',
      utmMedium: '',
      utmCampaign: '',
      paymentToken: expect.stringMatching(/^[0-9a-f]{48}$/),
    });
    expect(opened).toEqual([[['/payment', 'secret']]]);
    expect(texts('button')).toEqual(['Sending...']); // until the payment screen is there
  });

  it('a second try is the same registration, and a new phone number is a new one', async () => {
    const { answer, fill, tap, texts } = await open(RegisterForm, { workshop });
    await fill(answers);
    await tap('button');
    const first = await answer(url, {}, 502);
    expect(texts('[role=alert]')).toEqual([
      'We could not send the form. Check your internet and try again.',
    ]);
    await tap('button');
    expect((await answer(url, {}, 502)).paymentToken).toBe(first.paymentToken);
    await fill({ phone: '9876543211' });
    await tap('button');
    expect((await answer(url, {}, 502)).paymentToken).not.toBe(first.paymentToken);
  });

  it('the last seat is taken while they type: it becomes the waiting list', async () => {
    const { answer, field, fill, tap, texts } = await open(RegisterForm, { workshop });
    await fill(answers);
    await tap('button');
    await answer(url, refuse('full'), 409);
    expect(texts('h2, [role=alert], button')).toEqual([
      'This workshop is full',
      'Message: full',
      'Join the waiting list',
    ]);
    expect(texts('.total, .next')).toEqual([]);
    expect(field('#fullName').value).toBe('Asha Rao');
    await tap('button');
    const body = await answer(waitlist, { message: 'You are on the waiting list.' }, 201);
    expect(body).toMatchObject({ phone: '9876543210', feeLabel: 'Student' });
    expect(body.paymentToken).toBeUndefined();
    expect(texts('app-done')).toEqual(['You are on the waiting list.']);
  });

  it('a seat is free again: the waiting list becomes the registration', async () => {
    const full = { ...workshop, status: 'full' };
    const { answer, fill, tap, texts } = await open(RegisterForm, { workshop: full });
    await fill(answers);
    await tap('button');
    await answer(waitlist, refuse('not_full'), 409);
    expect(texts('h2, .total, button')).toEqual(['Register', 'Your fee ₹299', 'Register now']);
  });

  it('a number that is registered already gets a link to its payment', async () => {
    const { answer, field, fill, tap, texts } = await open(RegisterForm, { workshop });
    await fill(answers);
    await tap('button');
    await answer(url, refuse('duplicate'), 409);
    expect(texts('[role=alert], .again')).toEqual(['Message: duplicate', 'Continue my payment']);
    expect(field('.again a').getAttribute('href')).toBe('/continue-payment');
  });
});
