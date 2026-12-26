import { TestBed } from '@angular/core/testing';
import { open } from '../testing';
import { countAds } from './ads';
import { Ask } from './ask';
import { AdminWorkshop, Registration, Waiting } from './models';
import { People } from './people';
import { adminWorkshop, person } from './testing';

const url = '/api/admin/workshops/1';
const sent = (utr: string, utrSubmittedAt = new Date().toISOString()) =>
  ({ status: 'payment_submitted', utr, utrSubmittedAt }) as const;

async function openPeople(
  people: Registration[],
  workshop: Partial<AdminWorkshop> = {},
  waiting: Waiting[] = [],
) {
  const test = await open(People, { id: '1' });
  await test.answer(url, { ...adminWorkshop, ...workshop });
  await test.answer(`${url}/registrations`, people);
  await test.answer(`${url}/waitlist`, waiting);
  const confirm = vi.spyOn(TestBed.inject(Ask), 'confirm').mockResolvedValue(true);
  return {
    ...test,
    confirm,
    names: (group: string) => test.texts(`[aria-labelledby="${group}"] .name`),
    /** The ready text for WhatsApp, for the first person with this link */
    chat: (selector = 'a[href^="https://wa.me"]') =>
      decodeURIComponent(test.page.querySelector<HTMLAnchorElement>(selector)!.href),
    async find(text: string) {
      await test.fill({ find: text });
    },
  };
}

describe('People', () => {
  it('puts people into groups: who waits longest for an answer is first', async () => {
    const { names, texts } = await openPeople([
      person(1, { status: 'paid' }),
      person(2, sent('222222222222', '2026-12-25T12:00:00Z')),
      person(3, sent('111111111111', '2026-12-25T11:00:00Z')),
      person(4),
      person(5),
    ]);
    expect(names('payment_submitted')).toEqual(['Person 3', 'Person 2']);
    expect(names('registered')).toEqual(['Person 5', 'Person 4']);
    expect(names('paid')).toEqual(['Person 1']);
    expect(texts('h2').slice(0, 3)).toEqual(['Payments to check: 2', 'Not paid yet: 2', 'Paid: 1']);
    expect(texts('app-seats p')[0]).toBe('3 of 20 seats taken');
    expect(texts('.utr')).toEqual(['111111111111', '222222222222']);
  });

  it('"Mark as paid": the person stays here, and the next step is WhatsApp', async () => {
    const { answer, chat, names, press, texts } = await openPeople(
      [person(1, sent('123456789012'))],
      { startTime: '17:00' },
    );
    await press('Mark as paid');
    const paid = person(1, { status: 'paid', utr: '123456789012', paidAt: '2026-12-26T10:00:00Z' });
    expect(await answer('/api/admin/registrations/1/status', paid)).toEqual({ status: 'paid' });
    expect(names('payment_submitted')).toEqual(['Person 1']); // it did not jump away
    expect(texts('.now')).toEqual(['Paid. Now confirm the seat on WhatsApp.']);
    expect(texts('h2')[0]).toBe('Payments to check: 0');
    expect(chat()).toBe(
      'https://wa.me/919876500001?text=Hello Person 1,\n' +
        'We checked your payment. Your seat is confirmed.\n\n' +
        'Demo title\nSun, 17 Jan 2027, 5:00 PM to 7:00 PM IST\nYour code: AI-1001\n\n' +
        'I will send you the link for the class here.',
    );
    // A mistake? One tap brings it back.
    await press('Not paid');
    const body = await answer('/api/admin/registrations/1/status', person(1, sent('123456789012')));
    expect(body).toEqual({ status: 'payment_submitted' });
  });

  it('"Not found" asks first, then the text for the person has the payment link', async () => {
    const { answer, api, chat, confirm, press, texts } = await openPeople([
      person(1, sent('123456789012')),
    ]);
    confirm.mockResolvedValueOnce(false);
    await press('Not found');
    api.verify();
    await press('Not found');
    const body = await answer(
      '/api/admin/registrations/1/status',
      person(1, { utr: '123456789012' }),
    );
    expect(body).toEqual({ status: 'registered' });
    expect(texts('.now')[0]).toContain('The seat is free again.');
    expect(chat()).toContain('I could not find your payment with the number 123456789012.');
    expect(chat()).toContain(`${location.origin}/payment/token-1`);
  });

  it('asks before it gives away more seats than there are', async () => {
    const { answer, api, confirm, press, texts } = await openPeople(
      [person(1, sent('123456789012')), person(2, { status: 'paid' }), person(3)],
      { seatsTotal: 2 },
    );
    await press('Mark as paid'); // this person has a seat already
    expect(confirm).not.toHaveBeenCalled();
    await answer('/api/admin/registrations/1/status', person(1, { status: 'paid' }));

    confirm.mockResolvedValueOnce(false);
    await press('Mark as paid'); // now it is person 3
    expect(confirm.mock.lastCall![0].text).toContain('you have 3 people');
    api.verify();
    await press('Mark as paid');
    await answer('/api/admin/registrations/3/status', person(3, { status: 'paid' }));
    expect(texts('.many')[0]).toContain('This is 1 more than your seats.');
  });

  it('says when a payment waits longer than 24 hours', async () => {
    const hours = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();
    const { texts } = await openPeople([
      person(1, sent('111111111111', hours(25))),
      person(2, sent('222222222222', hours(23))),
    ]);
    expect(texts('.error')).toEqual(['This is older than 24 hours. Please answer now.']);
  });

  it('writes the correct text for people who did not pay', async () => {
    const open = await openPeople([person(1)]);
    expect(open.chat()).toContain('Please pay ₹795 here:\n');
    TestBed.resetTestingModule();
    // No payment link when nobody can pay.
    const full = await openPeople([person(1)], { publicState: 'full' });
    expect(full.chat()).not.toContain('/payment/');
  });

  it('invites from the waiting list only when a seat is free', async () => {
    const free = await openPeople([], {}, [person(9)]);
    expect(free.names('waiting-title')).toEqual(['Person 9']);
    expect(free.chat()).toContain('A seat is free again.');
    expect(free.chat()).toContain(`Register here: ${location.origin}/workshops/demo`);
    TestBed.resetTestingModule();
    const full = await openPeople([], { publicState: 'full' }, [person(9)]);
    expect(full.chat()).not.toContain('Register here');
  });

  it('finds a person by name, code, phone number or UTR', async () => {
    const people = [
      person(1, { fullName: 'Asha Rao' }),
      person(2, { fullName: 'Sana Shaikh', status: 'paid' }),
      person(3, sent('426881372254')),
      person(4),
      person(5),
      person(6),
    ];
    const { find, texts } = await openPeople(people);
    for (const [text, name] of [
      ['asha', 'Asha Rao'],
      ['ai-1002', 'Sana Shaikh'],
      ['+91 98765 00002', 'Sana Shaikh'],
      ['4268 8137 2254', 'Person 3'],
    ]) {
      await find(text);
      expect(texts('.name'), text).toEqual([name]);
    }
    await find('nobody');
    expect(texts('.lists [role=status]')).toEqual(['Nobody found.']);
    await find('');
    expect(texts('.name').length).toBe(6);
  });

  it('deletes a person only after a "yes"', async () => {
    const { api, confirm, names, press } = await openPeople([person(1)], {}, [person(1)]);
    confirm.mockResolvedValueOnce(false);
    await press('Delete this person');
    api.verify();
    await press('Delete this person');
    const request = api.expectOne('/api/admin/registrations/1');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await vi.waitFor(() => expect(names('registered')).toEqual([]));
    expect(names('waiting-title')).toEqual(['Person 1']); // the same number, but another list
  });

  it('gets the newest data when the admin comes back from the UPI app', async () => {
    const { answer, names } = await openPeople([person(1)]);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(names('registered')).toEqual(['Person 1']); // the old data stays until then
    await answer(url, adminWorkshop);
    await answer(`${url}/registrations`, [person(1), person(2)]);
    await answer(`${url}/waitlist`, []);
    expect(names('registered')).toEqual(['Person 2', 'Person 1']);
  });

  it('keeps the old data when the newest does not load', async () => {
    const { answer, names, press, texts } = await openPeople([person(1)]);
    document.dispatchEvent(new Event('visibilitychange'));
    await answer(url, {}, 502);
    expect(texts('app-loading [role=alert] p')[0]).toContain('did not load');
    expect(names('registered')).toEqual(['Person 1']);
    await press('Try again');
    await answer(url, adminWorkshop);
    await answer(`${url}/registrations`, []);
    await answer(`${url}/waitlist`, []);
    expect(texts('app-loading [role=alert]')).toEqual([]);
    expect(names('registered')).toEqual([]);
  });
});

it('counts people and payments for each ad, the best ad first', () => {
  const ad = (utmCampaign: string) => ({ utmSource: 'instagram', utmMedium: 'paid', utmCampaign });
  const people = [
    person(1, ad('ad-1')),
    person(2, ad('ad-1')),
    person(3, { ...ad('ad-2'), status: 'paid' }),
    person(4),
  ];
  expect(countAds(people)).toEqual([
    { name: 'instagram / paid / ad-2', people: 1, paid: 1 },
    { name: 'instagram / paid / ad-1', people: 2, paid: 0 },
    { name: 'Without an ad link', people: 1, paid: 0 },
  ]);
  expect(countAds([])).toEqual([]);
});
