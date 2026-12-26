import { open } from '../testing';
import { NotifyForm } from './notify-form';

const answers = { fullName: 'Asha Rao', phone: '+91 98765 43210', consent: true };

describe('NotifyForm', () => {
  it('does not send wrong answers', async () => {
    const { api, field, fill, tap, texts } = await open(NotifyForm);
    await fill({ fullName: ' ', phone: '12345' });
    await tap('button');
    api.expectNone('/api/notify');
    expect(texts('.error')).toEqual([
      'Enter your full name.',
      'Enter a 10-digit Indian mobile number.',
      'Please tick this box, so we can message you.',
    ]);
    expect(document.activeElement).toBe(field('#fullName'));
  });

  it('sends a clean number once, even after two taps, and shows the answer', async () => {
    const { answer, fill, page, tap, texts } = await open(NotifyForm);
    await fill(answers);
    await tap('button');
    expect(texts('button')).toEqual(['Sending...']);
    await tap('button');
    expect(await answer('/api/notify', { message: 'Thank you.' })).toEqual({
      fullName: 'Asha Rao',
      phone: '9876543210',
      consent: true,
      website: '',
      utmSource: '',
      utmMedium: '',
      utmCampaign: '',
    });
    expect(texts('app-done')).toEqual(['Thank you.']);
    expect(document.activeElement).toBe(page.querySelector('app-done'));
    expect(page.querySelector('form')).toBeNull();
  });

  it('shows the errors from the server next to the field', async () => {
    const { answer, fill, tap, texts } = await open(NotifyForm);
    await fill(answers);
    await tap('button');
    const detail = {
      message: 'Please check the form.',
      errors: [{ field: 'phone', message: 'Wrong number.' }],
    };
    await answer('/api/notify', { detail }, 422);
    expect(texts('#phone-error')).toEqual(['Wrong number.']);
    expect(texts('[role=alert]')).toEqual(['Please check the form.']);
    expect(texts('button')).toEqual(['Notify me']);
  });
});
