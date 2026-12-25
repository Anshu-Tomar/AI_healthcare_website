import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NotifyForm } from './notify-form';

describe('NotifyForm', () => {
  async function open() {
    TestBed.configureTestingModule({ providers: [provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(NotifyForm);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const type = (selector: string, value: string) => {
      const input = page.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const send = async () => {
      page.querySelector<HTMLButtonElement>('button')!.click();
      await fixture.whenStable();
    };
    const fill = () => {
      type('#notify-name', 'Asha Rao');
      type('#notify-phone', '+91 98765 43210');
      page.querySelector<HTMLInputElement>('[type=checkbox]')!.click();
    };
    return { api: TestBed.inject(HttpTestingController), fixture, page, type, send, fill };
  }

  it('does not send wrong answers', async () => {
    const { api, page, type, send } = await open();
    type('#notify-name', ' ');
    type('#notify-phone', '12345');
    await send();
    api.expectNone('/api/notify');
    const errors = [...page.querySelectorAll('.error')].map((e) => e.textContent);
    expect(errors).toEqual([
      'Enter your full name.',
      'Enter a 10-digit Indian mobile number.',
      'Please tick this box, so we can message you.',
    ]);
  });

  it('sends a clean number once, even after two taps, and shows the answer', async () => {
    const { api, fixture, page, send, fill } = await open();
    fill();
    await send();
    await send();
    const request = api.expectOne('/api/notify');
    expect(request.request.body).toEqual({
      fullName: 'Asha Rao',
      phone: '9876543210',
      consent: true,
      website: '',
      utmSource: '',
      utmMedium: '',
      utmCampaign: '',
    });
    request.flush({ message: 'Thank you.' });
    await fixture.whenStable();
    expect(page.querySelector('[role=status]')?.textContent).toBe('Thank you.');
    expect(page.querySelector('form')).toBeNull();
  });

  it('shows the errors from the server next to the field', async () => {
    const { api, fixture, page, send, fill } = await open();
    fill();
    await send();
    const detail = {
      message: 'Please check the form.',
      errors: [{ field: 'phone', message: 'Wrong number.' }],
    };
    api.expectOne('/api/notify').flush({ detail }, { status: 422, statusText: 'Invalid' });
    await fixture.whenStable();
    expect(page.querySelector('#notify-phone-error')?.textContent).toBe('Wrong number.');
    expect(page.querySelector('[role=alert]')?.textContent).toBe('Please check the form.');
  });
});
