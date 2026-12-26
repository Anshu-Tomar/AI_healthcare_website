import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { admin as login } from '../playwright.config';
import { check, longWord, open, readQr } from './check';
import { Admin, expect, settings, test } from './fixtures';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const link = (page: Page, name: string | RegExp) => page.getByRole('link', { name });
const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true }).and(page.locator('input, textarea'));
const part = (page: Page, title: string) => page.locator('summary', { hasText: title });
const question = (page: Page) => page.getByRole('dialog');
/** The workshops that visitors can see. The list also has the hidden workshops of other tests. */
const live = (page: Page) => page.getByRole('list').first();

/** Opens an admin page with the login of the test. */
async function openAdmin(page: Page, admin: Admin, path = '') {
  await page.context().addCookies((await admin.api.storageState()).cookies);
  await open(page, `/admin${path}`);
}

async function logIn(page: Page, password = login.password) {
  await field(page, 'Email').fill(login.email);
  await field(page, 'Password').fill(password);
  await button(page, 'Log in').tap();
}

/** Opens a page of the website like a visitor: without the login. */
async function visit(page: Page, path: string) {
  const visitor = await (await page.context().browser()!.newContext()).newPage();
  await visitor.goto(new URL(path, page.url()).href);
  return visitor;
}

test('log in and log out', async ({ page, context }) => {
  const answer = await page.goto('/admin');
  expect(answer!.headers()['cache-control']).toBe('no-store');
  expect(answer!.headers()['x-robots-tag']).toBe('noindex');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeFocused();
  await expect(page.getByRole('navigation')).toHaveCount(0);

  await logIn(page, 'a wrong password');
  await expect(page.getByText('Wrong email or password.')).toBeVisible();
  await logIn(page);
  await expect(page.getByRole('heading', { name: 'Workshops', exact: true })).toBeVisible();
  const [cookie] = await context.cookies(new URL('/api/admin/me', page.url()).href);
  expect(cookie).toMatchObject({ name: 'admin_session', httpOnly: true, sameSite: 'Strict' });

  await link(page, 'Settings').tap();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await button(page, 'Log out').tap();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/settings$/);
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  expect((await page.request.get('/api/admin/me')).status()).toBe(401);
});

test('visitors do not download the admin pages', async ({ page, admin }) => {
  const files: string[] = [];
  page.on('response', async (r) => {
    if (r.request().resourceType() === 'script') files.push(await r.text());
  });
  await admin.add();
  await page.goto('/', { waitUntil: 'networkidle' });
  const website = files.splice(0);
  expect(website.length).toBeGreaterThan(0);
  expect(website.join()).not.toContain('Which ad worked?');
  await page.goto('/admin', { waitUntil: 'networkidle' });
  expect(files.join()).toContain('Which ad worked?');
});

test('a new date, fee and agenda are on the website at once', async ({ page, admin }) => {
  const w = await admin.add({ fees: [{ amount: 795 }] });
  await openAdmin(page, admin);
  await live(page).getByRole('link', { name: 'Edit' }).tap();
  await part(page, 'Date and time').tap();
  await field(page, 'Date').fill('2099-02-21');
  await field(page, 'Start (optional)').fill('17:00');
  await expect(part(page, 'Date and time')).toContainText('Sat, 21 Feb 2099, 5:00 PM to 7:00 PM');
  await part(page, 'Fees and seats').tap();
  await field(page, 'Amount in ₹').fill('1250');
  await part(page, 'Agenda').tap();
  await field(page, 'Topic 1').fill('A new first topic');
  await button(page, 'Add a topic').tap();
  await expect(field(page, 'Topic 3')).toBeFocused();
  await field(page, 'Topic 3').fill('A new last topic');
  await button(page, 'Move up: Topic 3').tap();
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await button(page, 'Save').tap();
  await expect(page.getByText('Saved. The website shows it now.')).toBeVisible();

  const [website] = await Promise.all([
    page.context().waitForEvent('page'),
    link(page, 'Open the page').tap(),
  ]);
  expect(new URL(website.url()).pathname).toBe(`/workshops/${w.slug}`);
  for (const text of ['Sat, 21 Feb 2099', '5:00 PM to 7:00 PM IST', '₹1,250'])
    await expect(website.getByText(text, { exact: true }).first()).toBeVisible();
  const topics = await website.locator('app-agenda li').allInnerTexts();
  expect(topics.map((t) => t.split('\n').at(-1))).toEqual([
    'A new first topic',
    'A new last topic',
    'Your questions',
  ]);
});

test('add a workshop, then duplicate it for the next month', async ({ page, admin }) => {
  await openAdmin(page, admin);
  await expect(page.getByText('Visitors see the "Notify me" form.')).toBeVisible();
  await link(page, 'Add a workshop').tap();
  await button(page, 'Save').tap();
  await expect(field(page, 'Date')).toBeFocused(); // the first missing answer
  await expect(page.getByText('Please check this part.')).toHaveCount(5);

  await field(page, 'Date').fill('2099-03-07');
  await field(page, 'Amount in ₹').fill('795');
  await field(page, 'Number of seats').fill('20');
  await field(page, 'Big headline').fill('Can AI read an X-ray?');
  await field(page, 'Name of the workshop').fill('AI and X-rays');
  await field(page, 'Short text').fill('A short text.');
  await field(page, 'Where is it?').fill('Live on Zoom');
  await field(page, 'Level').fill('No coding needed');
  await button(page, 'Add a point').tap();
  await field(page, 'Point 1').fill('How AI reads a picture');
  await button(page, 'Add a topic').tap();
  await field(page, 'Topic 1').fill('Pictures and numbers');
  await field(page, 'Name').fill('Test Teacher');
  await field(page, 'About the instructor').fill('Teaches the tests.');
  await button(page, 'Add a question').tap();
  await field(page, 'Question 1').fill('Do I need coding?');
  await field(page, 'Answer').fill('No.');
  const slug = `ai-and-x-rays-mar-2099-${Date.now()}`;
  await expect(field(page, 'The end of the link')).toHaveValue('ai-and-x-rays-mar-2099');
  await field(page, 'The end of the link').fill(slug);
  await button(page, 'Save').tap();
  await expect(page.getByText('Saved. Only you can see this draft.')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/workshops\/\d+$/);
  const visitor = await visit(page, '/');
  await expect(visitor.getByText('Next workshop coming soon')).toBeVisible();

  await page.getByRole('radio', { name: 'Open' }).check();
  await button(page, 'Save').tap();
  await expect(page.getByText('Saved. The website shows it now.')).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Can AI read an X-ray?');
  await expect(visitor.getByText('How AI reads a picture')).toBeVisible();
  await expect(visitor.getByText('Who it is for')).toHaveCount(0); // an empty list has no section

  await link(page, 'All workshops').tap();
  await live(page).getByRole('button', { name: 'Duplicate' }).tap();
  await expect(page.getByText('This is a draft.')).toBeVisible();
  await field(page, 'Date').fill('2099-04-04'); // this part is open: a copy needs a new date
  await expect(part(page, 'Web address')).toContainText('/workshops/ai-and-x-rays-apr-2099');
  await part(page, 'Status').tap();
  await page.getByRole('radio', { name: 'Open' }).check();
  await part(page, 'Web address').tap();
  await field(page, 'The end of the link').fill(slug);
  await button(page, 'Save').tap();
  const used = 'Another workshop already has this web address.';
  await expect(page.locator('app-admin-field').getByText(used)).toBeVisible();
  await field(page, 'The end of the link').fill(`${slug}-2`);
  await button(page, 'Save').tap();
  await expect(page.getByText('Saved. The website shows it now.')).toBeVisible();
  await visitor.reload();
  const card = visitor.getByRole('region', { name: 'More workshops' });
  await expect(card.getByRole('link')).toHaveAttribute('href', `/workshops/${slug}-2`);
});

test('the preview looks like the website', async ({ page, admin }) => {
  const w = await admin.add({ fees: [{ amount: 795 }] });
  const look = (tab: Page) =>
    tab.locator('app-workshop-details').evaluate((details) =>
      ['h1', 'h2', 'h3', '.button', '.panel', 'p'].map((selector) => {
        const style = getComputedStyle(details.querySelector(selector)!);
        return [selector, style.font, style.color, style.backgroundColor, style.padding].join();
      }),
    );
  await openAdmin(page, admin, `/workshops/${w.id}`);
  await part(page, 'First screen').tap();
  await field(page, 'Big headline').fill('A headline that is not saved');
  await button(page, 'Preview').tap();
  await expect(page.getByRole('heading', { name: 'A headline that is not saved' })).toBeVisible();
  const visitor = await visit(page, `/workshops/${w.slug}`);
  await visitor.setViewportSize(page.viewportSize()!);
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(w.hook);
  expect(await look(page)).toEqual(await look(visitor));
  await expect(button(page, 'Back to the form')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Preview')).toBeFocused();
  await expect(field(page, 'Big headline')).toBeInViewport();
});

test('hide and show a workshop', async ({ page, admin }) => {
  const w = await admin.add({ title: `Workshop ${Date.now()}` });
  const card = page.getByRole('listitem').filter({ hasText: w.title });
  await openAdmin(page, admin);
  await card.getByRole('button', { name: 'Hide' }).tap();
  await expect(question(page)).toContainText('Hide this workshop?');
  await expect(button(page, 'Cancel')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(question(page)).toBeHidden();
  await expect(page.getByText('Open', { exact: true })).toBeVisible();

  await card.getByRole('button', { name: 'Hide' }).tap();
  await button(page, 'Hide it').tap();
  await expect(card.getByText('Hidden', { exact: true })).toBeVisible();
  await expect(page.getByText('No workshop is open now.')).toBeVisible();
  const visitor = await visit(page, `/workshops/${w.slug}`);
  await expect(visitor.getByRole('heading', { level: 1 })).not.toHaveText(w.hook);

  await card.getByRole('button', { name: 'Show' }).tap();
  await expect(page.getByText('Open', { exact: true })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(w.hook);
  // The Esc key means "no", also after an earlier "yes".
  await card.getByRole('button', { name: 'Hide' }).tap();
  await expect(question(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question(page)).toBeHidden();
  await expect(page.getByText('Open', { exact: true })).toBeVisible();
});

test('check payments: paid, not paid, not found', async ({ page, admin }) => {
  const w = await admin.add({ fees: [{ amount: 795 }], seatsTotal: 3 });
  const asha = { fullName: 'Asha Rao', phone: '9876500001', feeLabel: '' };
  const payment = await admin.registerAndPay(w.slug, { ...asha, utmSource: 'instagram' });
  await openAdmin(page, admin);
  await link(page, 'Check 1 payment').tap();
  await expect(page.getByRole('heading', { name: 'Payments to check: 1' })).toBeVisible();
  await expect(page.getByText('1 of 3 seats taken')).toBeVisible();
  await expect(page.getByRole('row', { name: 'instagram 1 0' })).toBeVisible();

  const visitor = await visit(page, payment);
  await expect(visitor.getByRole('heading', { level: 1 })).toContainText('Thank you');
  await button(page, 'Mark as paid').tap();
  await expect(page.getByText('Paid. Now confirm the seat on WhatsApp.')).toBeVisible();
  await expect(page.getByRole('row', { name: 'instagram 1 1' })).toBeVisible();
  const chat = new URL((await link(page, 'Confirm on WhatsApp').getAttribute('href'))!);
  expect(chat.origin + chat.pathname).toBe('https://wa.me/919876500001');
  expect(chat.searchParams.get('text')).toContain('Your seat is confirmed.');
  await visitor.reload();
  await expect(visitor.getByText('Your seat is confirmed.')).toBeVisible();

  await button(page, 'Not paid').tap();
  await expect(page.getByText('Back to "Payments to check".')).toBeVisible();
  await button(page, 'Not found').tap();
  await question(page).getByRole('button', { name: 'Not found' }).tap();
  await expect(page.getByText('The seat is free again.')).toBeVisible();
  await expect(page.getByText('0 of 3 seats taken')).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByLabel('Transaction number (UTR)')).toBeVisible(); // once more
});

test('delete a person, and download the list', async ({ page, admin }) => {
  const w = await admin.add({ fees: [{ amount: 795 }] });
  for (const [i, fullName] of ['Asha Rao', 'Meera Iyer'].entries())
    await admin.register(w.slug, { fullName, phone: `987650000${i}`, feeLabel: '' });
  await openAdmin(page, admin, `/workshops/${w.id}/people`);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    link(page, 'Download the list (CSV)').tap(),
  ]);
  expect(file.suggestedFilename()).toBe(`registrations-${w.slug}.csv`);
  expect(readFileSync(await file.path(), 'utf8')).toMatch(/Asha Rao,9876500000,[^]*Meera Iyer/);

  await button(page, /Asha Rao/).tap();
  await expect(page.getByText('98765 00000')).toBeVisible();
  await button(page, 'Delete this person').tap();
  await question(page).getByRole('button', { name: 'Delete' }).tap();
  await expect(page.getByRole('heading', { name: 'Not paid yet: 1' })).toBeVisible();
  expect((await admin.registrations(w.id)).map((p: { fullName: string }) => p.fullName)).toEqual([
    'Meera Iyer',
  ]);
});

test('waiting list and "Notify me" list', async ({ page, admin }) => {
  const contact = { fullName: 'Asha Rao', phone: '9876500001', consent: true };
  await admin.api.post('/api/notify', { data: contact });
  await openAdmin(page, admin, '/notify');
  const person = page.locator('app-person', { hasText: 'Asha Rao' }).first();
  await person.getByRole('button', { name: 'Asha Rao' }).tap();
  await expect(person.getByText('98765 00001')).toBeVisible();
  await person.getByRole('button', { name: 'Delete this person' }).tap();
  await question(page).getByRole('button', { name: 'Delete' }).tap();
  await expect(page.locator('app-person', { hasText: '98765 00001' })).toHaveCount(0);

  const w = await admin.add({ status: 'full' });
  const data = { ...contact, email: 'asha@example.com', feeLabel: 'Student' };
  expect((await admin.api.post(`/api/workshops/${w.slug}/waitlist`, { data })).status()).toBe(201);
  await link(page, 'Workshops').first().tap();
  await expect(page.getByText('1 on the waiting list')).toBeVisible();
  await live(page).getByRole('link', { name: 'People' }).tap();
  await expect(page.getByRole('heading', { name: 'Waiting list: 1' })).toBeVisible();
});

test('the settings are on the payment screen and in the footer', async ({ page, admin }) => {
  const w = await admin.add({ fees: [{ amount: 795 }] });
  const payment = await admin.register(w.slug, { feeLabel: '' });
  try {
    await openAdmin(page, admin, '/settings');
    await field(page, 'Your UPI ID').fill('new-id@bank');
    await field(page, 'Your name in the UPI app').fill('New & Name');
    const picture = (await page.getByAltText('QR code with your UPI ID').getAttribute('src'))!;
    const qr = await readQr(page, Buffer.from(picture.split(',')[1], 'base64'));
    expect(qr).toBe('upi://pay?pa=new-id%40bank&pn=New%20%26%20Name&cu=INR');
    await field(page, 'Refund rule').fill('A new refund rule.');
    await field(page, 'Contact email').fill('new@example.com');
    await button(page, 'Save').tap();
    await expect(question(page)).toContainText('new-id@bank');
    await button(page, 'Yes, save it').tap();
    await expect(page.getByText('Saved. The website shows it now.')).toBeVisible();

    const visitor = await visit(page, payment);
    await expect(visitor.getByText('new-id@bank')).toBeVisible();
    await expect(visitor.getByText('A new refund rule.')).toBeVisible();
    await expect(visitor.getByRole('link', { name: 'new@example.com' })).toBeVisible();
  } finally {
    await admin.api.put('/api/admin/settings', { data: settings }); // for the other tests
  }
});

test('nothing is lost when the login ends or the admin leaves', async ({ page, admin }) => {
  const w = await admin.add();
  await openAdmin(page, admin, `/workshops/${w.id}`);
  await part(page, 'First screen').tap();
  await field(page, 'Big headline').fill('I typed this');
  await page.context().clearCookies();
  await button(page, 'Save').tap();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await logIn(page);
  await expect(page.getByText('Saved. The website shows it now.')).toBeVisible();
  await expect(field(page, 'Big headline')).toHaveValue('I typed this');

  await field(page, 'Big headline').fill('Not saved');
  await link(page, 'Settings').tap();
  await expect(question(page)).toContainText('Leave without saving?');
  await button(page, 'Cancel').tap();
  await expect(field(page, 'Big headline')).toHaveValue('Not saved');
  let browserAsked = false;
  page.once('dialog', (dialog) => {
    browserAsked = dialog.type() === 'beforeunload';
    void dialog.dismiss();
  });
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => browserAsked).toBe(true);
  await link(page, 'Settings').tap();
  await button(page, 'Leave').tap();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  expect((await (await admin.api.get(`/api/workshops/${w.slug}`)).json()).hook).toBe(
    'I typed this',
  );
});

test('a workshop that does not exist, and a server without an answer', async ({ page, admin }) => {
  await openAdmin(page, admin, '/workshops/999999');
  await expect(page.getByText('We could not find this.')).toBeVisible();
  await page.route('**/api/admin/workshops', (route) => route.abort());
  await link(page, 'Workshops').first().tap();
  await expect(page.getByText('Check your internet.')).toBeVisible();
  await page.unroute('**/api/admin/workshops');
  await button(page, 'Try again').tap();
  await expect(page.getByRole('heading', { name: 'On the website now' })).toBeVisible();
});

/** The admin pages with much and with very long content. */
const pages: Record<string, (page: Page, admin: Admin, id: number) => Promise<void>> = {
  workshops: async (page, admin) => {
    await admin.add({ date: '2020-01-01' });
    await admin.add({ status: 'draft', title: longWord });
    await openAdmin(page, admin);
    await expect(page.getByRole('heading', { name: 'Past workshops' })).toBeVisible();
  },
  people: async (page, admin, id) => {
    await openAdmin(page, admin, `/workshops/${id}/people`);
    for (const name of ['Asha Rao', longWord, 'Not Paid'])
      await button(page, new RegExp(name)).tap();
    await expect(page.getByText('This is 1 more than your seats.')).toBeVisible();
  },
  'edit a workshop': async (page, admin, id) => {
    await openAdmin(page, admin, `/workshops/${id}`);
    await field(page, 'Number of seats').evaluate(() =>
      document.querySelectorAll('details').forEach((e) => (e.open = true)),
    );
    await button(page, 'Write a time for the topics').tap();
    await button(page, 'Add another fee').tap();
    await button(page, 'Save').tap();
    await expect(page.getByText('each fee needs its own name').first()).toBeVisible();
  },
  'preview of a workshop': async (page, admin, id) => {
    await openAdmin(page, admin, `/workshops/${id}`);
    await button(page, 'Preview').tap();
  },
  settings: async (page, admin) => {
    await openAdmin(page, admin, '/settings');
    await field(page, 'Your UPI ID').fill('wrong');
    await button(page, 'Save').tap();
    await expect(page.getByText('A UPI ID looks like name@bank.')).toBeVisible();
  },
  'notify list': async (page, admin) => {
    const data = { fullName: longWord, phone: '9876500009', consent: true };
    await admin.api.post('/api/notify', { data });
    await openAdmin(page, admin, '/notify');
    await button(page, longWord).first().tap();
  },
  'log in': async (page) => {
    await open(page, '/admin');
    await button(page, 'Log in').tap();
    await expect(page.getByText('Enter your email.')).toBeVisible();
  },
};

for (const [name, prepare] of Object.entries(pages)) {
  test(`${name}: fits all screens, is easy to tap and easy to read`, async ({ page, admin }) => {
    const w = await admin.add({
      hook: `Is ${longWord} real?`,
      outcomes: [longWord, 'Short'],
      fees: [{ amount: 100000 }],
      seatsTotal: 1,
    });
    const ad = { feeLabel: '', utmSource: longWord, utmMedium: 'paid' };
    for (const [i, fullName] of ['Not Paid', 'Asha Rao', longWord].entries())
      await admin.register(w.slug, { ...ad, fullName, phone: `987650000${i}` });
    const [, asha, long] = await admin.registrations(w.id);
    const setPaid = `/api/admin/registrations/${asha.id}/status`;
    expect((await admin.api.put(setPaid, { data: { status: 'paid' } })).ok()).toBe(true);
    const utr = `/api/payments/${long.paymentToken}/utr`;
    expect((await admin.api.post(utr, { data: { utr: `${Date.now()}`.slice(-12) } })).ok()).toBe(
      true,
    );
    await prepare(page, admin, w.id);
    await check(page);
  });
}
