import { TestBed } from '@angular/core/testing';
import { open } from '../testing';
import { Ask } from './ask';
import { BackupCard } from './backup-card';
import { AdminWorkshop, Backup } from './models';
import { NotifyList } from './notify-list';
import { Seats } from './seats';
import { SettingsForm } from './settings-page';
import { adminWorkshop, person } from './testing';
import { Unsaved } from './unsaved';
import { WorkshopsPage } from './workshops-page';

const url = '/api/admin/workshops';

describe('WorkshopsPage', () => {
  const w = (id: number, changes: Partial<AdminWorkshop>) => ({
    ...adminWorkshop,
    id,
    title: `Workshop ${id}`,
    ...changes,
  });

  async function show(...workshops: AdminWorkshop[]) {
    const test = await open(WorkshopsPage);
    await test.answer(url, workshops);
    return test;
  }

  it('shows the nearest open workshop first, then the others', async () => {
    const { texts } = await show(
      w(6, { publicState: 'not public', status: 'draft' }),
      w(5, { publicState: 'not public', isHidden: true }),
      w(4, { publicState: 'completed', date: '2026-01-01' }),
      w(3, { publicState: 'upcoming', date: '2027-05-01' }),
      w(2, { publicState: 'upcoming', date: '2027-03-01', seatsTaken: 5, toCheck: 2, notPaid: 1 }),
      w(1, { publicState: 'full', date: '2027-04-01', waiting: 3 }),
    );
    expect(texts('h2')).toEqual(['On the website now', 'Only you can see these', 'Past workshops']);
    expect(texts('h3')).toEqual([2, 1, 3, 6, 5, 4].map((id) => `Workshop ${id}`));
    expect(texts('.state')).toEqual(['Open', 'Full', 'Open', 'Draft', 'Hidden', 'Past']);
    expect(texts('li:first-child .buttons a')[0]).toBe('Check 2 payments');
    expect(texts('li:first-child app-seats span').slice(0, 2)).toEqual(['3 paid', '2 to check']);
    expect(texts('li:first-child')[0]).toContain('1 not paid yet');
    expect(texts('li:nth-child(2)')[0]).toContain('3 on the waiting list');
  });

  it('says what visitors see when no workshop is open', async () => {
    const { texts } = await show();
    expect(texts('section > p')[0]).toContain('Visitors see the "Notify me" form.');
  });

  it('"Duplicate" opens the copy', async () => {
    const { answer, opened, press } = await show(w(1, {}));
    await press('Duplicate');
    await answer(`${url}/1/duplicate`, w(8, { status: 'draft' }), 201);
    expect(opened).toEqual([[['/admin/workshops', 8]]]);
  });

  it('"Hide" asks when people can register now', async () => {
    const { answer, api, press, texts } = await show(w(1, {}));
    const confirm = vi.spyOn(TestBed.inject(Ask), 'confirm').mockResolvedValueOnce(false);
    await press('Hide');
    api.verify();
    confirm.mockResolvedValueOnce(true);
    await press('Hide');
    const hidden = w(1, { isHidden: true, publicState: 'not public' });
    expect(await answer(`${url}/1/hidden`, hidden)).toEqual({ hidden: true });
    expect(texts('.state')).toEqual(['Hidden']);
    await press('Show'); // nothing to ask
    expect(await answer(`${url}/1/hidden`, w(1, {}))).toEqual({ hidden: false });
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('tells when a change did not work', async () => {
    const { answer, press } = await show(w(1, {}));
    const failed = vi.spyOn(TestBed.inject(Ask), 'failed');
    await press('Duplicate');
    await answer(`${url}/1/duplicate`, {}, 502);
    expect(failed).toHaveBeenCalled();
  });
});

describe('Seats', () => {
  it.each([
    [20, 8, 3, { paid: 8, check: 3, free: 9 }],
    [20, 0, 0, { paid: 0, check: 0, free: 20 }],
    [2, 3, 1, { paid: 2, check: 0, free: 0 }], // more people than seats
    [500, 1, 250, { paid: 1, check: 50, free: 49 }], // a big class: 100 cells
  ])('%i seats, %i paid, %i to check', async (total, paid, toCheck, cells) => {
    const { page, texts } = await open(Seats, { total, paid, toCheck });
    const count = (name: string) => page.querySelectorAll(`.tube .${name}`).length;
    expect({ paid: count('paid'), check: count('check'), free: count('free') }).toEqual(cells);
    expect(texts('p')[0]).toBe(`${paid + toCheck} of ${total} seats taken`);
  });
});

describe('BackupCard', () => {
  async function show(backup: Backup) {
    const test = await open(BackupCard);
    await test.answer('/api/admin/backup', backup);
    return { errors: test.texts('.error'), text: test.texts('.card')[0] };
  }

  it('shows the time of the last copy', async () => {
    const { errors, text } = await show({ on: true, lastAt: '2026-12-27T03:05:00Z', problem: '' });
    expect(text).toMatch(/Last copy of all your data: 2\d Dec, \d+:\d5 [AP]M/);
    expect(errors).toEqual([]);
  });

  it('is clear when something is wrong', async () => {
    const problem = 'The storage answers 403 AccessDenied';
    const broken = await show({ on: true, lastAt: '2026-12-27T03:05:00Z', problem });
    expect(broken.errors).toEqual([`The last try did not work: ${problem}`]);
    expect(broken.text).toContain('Last copy of all your data');
    TestBed.resetTestingModule();
    const off = await show({ on: false, lastAt: null, problem: '' });
    expect(off.errors).toEqual(['There is no daily copy of your data.']);
    TestBed.resetTestingModule();
    const early = await show({ on: true, lastAt: null, problem: '' });
    expect([early.errors, early.text.includes('There is no copy yet')]).toEqual([[], true]);
  });
});

describe('SettingsForm', () => {
  const settings = {
    upiId: 'teacher@upi',
    upiName: 'Teacher',
    contactEmail: 'hello@example.com',
    refundPolicy: 'Full refund.',
  };

  it('saves, and asks only when the UPI ID changed', async () => {
    const { answer, api, fill, press, texts } = await open(SettingsForm, { settings });
    const confirm = vi.spyOn(TestBed.inject(Ask), 'confirm').mockResolvedValueOnce(false);
    await fill({ refundPolicy: 'New rule.' });
    await press('Save');
    const saved = { ...settings, refundPolicy: 'New rule.' };
    expect(await answer('/api/admin/settings', saved)).toEqual(saved);
    expect(texts('app-save-bar [role=status]')).toEqual(['Saved. The website shows it now.']);
    expect(confirm).not.toHaveBeenCalled();

    await fill({ upiId: ' other@upi ' });
    expect(texts('app-save-bar [role=status]')).toEqual(['Not saved yet']);
    await press('Save');
    api.verify();
    expect(confirm.mock.lastCall![0].text).toContain('other@upi\n');
    confirm.mockResolvedValueOnce(true);
    await press('Save');
    await answer('/api/admin/settings', { ...saved, upiId: 'other@upi' });
  });

  it('checks the UPI ID and the email', async () => {
    const { api, fill, press, texts } = await open(SettingsForm, { settings });
    await fill({ upiId: 'teacher', contactEmail: 'hello@example' });
    await press('Save');
    api.verify();
    expect(texts('.field .error').filter(Boolean)).toEqual([
      'A UPI ID looks like name@bank.',
      'Enter a full email, like name@example.com.',
    ]);
  });

  it('says that nobody can pay without a UPI ID', async () => {
    const empty = { ...settings, upiId: '', upiName: '' };
    const { fill, texts } = await open(SettingsForm, { settings: empty });
    const warning = () => texts('h2 + .error');
    expect(warning()).toEqual(['People cannot pay before you fill in both.']);
    await fill({ upiId: 'teacher@upi', upiName: 'Teacher' });
    expect(warning()).toEqual([]);
  });

  it('asks before the admin leaves without saving', async () => {
    const { answer, fill, press } = await open(SettingsForm, { settings });
    const unsaved = TestBed.inject(Unsaved);
    const confirm = vi.spyOn(TestBed.inject(Ask), 'confirm').mockResolvedValueOnce(false);
    await fill({ upiName: 'Other name' });
    expect(await unsaved.canLeave()).toBe(false);
    await press('Save');
    await answer('/api/admin/settings', { ...settings, upiName: 'Other name' });
    expect(await unsaved.canLeave()).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
  });
});

describe('NotifyList', () => {
  async function show(status: string) {
    const test = await open(NotifyList);
    await test.answer('/api/admin/notify', [person(1)]);
    const hero = status && { ...adminWorkshop, status };
    await test.answer('/api/home', { hero: hero || null });
    return decodeURIComponent(test.page.querySelector<HTMLAnchorElement>('.buttons a')!.href);
  }

  it('the text for WhatsApp has the open workshop', async () => {
    const text = await show('upcoming');
    expect(text).toContain('wa.me/919876500001');
    expect(text).toContain('The next workshop is open.\n\nDemo title\nSun, 17 Jan 2027');
    expect(text).toContain(`${location.origin}/workshops/demo`);
  });

  it.each(['', 'full'])(
    'without an open workshop (%s) the text is only "Hello"',
    async (status) => {
      expect(await show(status)).toMatch(/text=Hello Person 1,\n$/);
    },
  );
});

it('Ask: only one question at a time, and the first one gets a "no"', async () => {
  const ask = TestBed.inject(Ask);
  const first = ask.confirm({ title: 'First?', text: '' });
  const second = ask.confirm({ title: 'Second?', text: '' });
  expect(await first).toBe(false);
  expect(ask.question()!.title).toBe('Second?');
  ask.close(true);
  expect(await second).toBe(true);
  expect(ask.question()).toBeNull();
});
