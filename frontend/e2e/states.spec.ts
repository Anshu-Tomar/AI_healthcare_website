import { expect, test } from './fixtures';

test('no workshop: "coming soon" and the Notify me form', async ({ page, admin }) => {
  void admin;
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Next workshop coming soon');
  await expect(page.getByRole('button', { name: 'Notify me' })).toBeVisible();
  await expect(page.getByText('Register now')).toHaveCount(0);
  await expect(page.getByText('Past workshops')).toHaveCount(0);
});

test('only a past workshop: "coming soon" and the past workshop', async ({ page, admin }) => {
  const past = await admin.add({ date: '2020-01-05', hook: 'An old workshop' });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Next workshop coming soon');
  await page.getByRole('region', { name: 'Past workshops' }).getByRole('link').click();
  await expect(page).toHaveURL(`/workshops/${past.slug}`);
  await expect(page.getByText('This workshop is over.')).toBeVisible();
  await expect(page.getByText('Completed')).toBeVisible();
  await expect(page.getByText(/Register now|waiting list|announced soon|₹/)).toHaveCount(0);
  await page.getByRole('link', { name: 'See the next workshop' }).click();
  await expect(page).toHaveURL('/');
});

test('one upcoming workshop: all details, and no "More workshops"', async ({ page, admin }) => {
  await admin.add();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Can AI predict diabetes risk?');
  await expect(page).toHaveTitle(/How AI Predicts Disease Risk/);
  const facts = page.getByRole('region', { name: 'Workshop details' });
  for (const text of [
    'Sat, 17 Jan 2099',
    'Time will be announced soon',
    '2 hours',
    'Live online',
    'No coding needed',
    'Student ₹299',
    'Professional ₹499',
    '20',
  ]) {
    await expect(facts.getByText(text, { exact: true })).toBeVisible();
  }
  for (const text of [
    'How doctors use AI',
    'AI in simple words',
    'Nurses and lab staff',
    'Test Teacher',
  ])
    await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByText('No, you do not.')).toBeHidden();
  await page.getByText('Do I need coding?').tap();
  await expect(page.getByText('No, you do not.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Register now' })).toBeVisible();
  await expect(page.getByText(/More workshops|Past workshops/)).toHaveCount(0);
});

test('more workshops: the nearest is first, the others are cards', async ({ page, admin }) => {
  const later = await admin.add({ date: '2099-03-01', hook: 'The later one', startTime: '18:30' });
  await admin.add({ date: '2099-02-01', hook: 'The near one' });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The near one');
  const cards = page.getByRole('region', { name: 'More workshops' }).getByRole('listitem');
  await expect(cards).toHaveCount(1);
  await cards.tap(); // the whole card is a link
  await expect(page).toHaveURL(`/workshops/${later.slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The later one');
  await expect(page.getByText('6:30 PM to 8:30 PM IST')).toBeVisible();
});

test('full workshop: the button is "Join the waiting list"', async ({ page, admin }) => {
  await admin.add({ status: 'full' });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Join the waiting list' })).toBeVisible();
  await expect(page.getByText('Full', { exact: true })).toBeVisible();
  await expect(page.getByText(/Register now|Hurry up/)).toHaveCount(0);
});

test('the badge: all seats, then the real number of free seats, then nothing', async ({
  page,
  admin,
}) => {
  const w = await admin.add({ seatsTotal: 2 });
  const badge = page.getByRole('link', { name: 'Hurry up!' });
  await page.goto('/');
  await expect(badge).toContainText('Only 2 seats');
  await expect(page.getByText('Only for the first 2 people.')).toBeVisible();

  await admin.registerAndPay(w.slug, { phone: '9876500001' });
  await page.reload();
  await expect(badge).toContainText('1 seat left');
  await expect(page.getByText('Only 1 seat left.')).toBeVisible();
  await badge.tap();
  await expect(page.getByRole('heading', { name: 'Register' })).toBeInViewport();

  await admin.registerAndPay(w.slug, { phone: '9876500002' });
  await page.reload();
  await expect(page.getByRole('link', { name: 'Join the waiting list' })).toBeVisible();
  await expect(page.getByText(/Hurry up|seat left|Only for/)).toHaveCount(0);
});

test('empty lists: their sections are hidden', async ({ page, admin }) => {
  await admin.add({ audience: [], outcomes: [], agenda: [], faqs: [] });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your instructor' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /What you will learn|Agenda|Who it is for|FAQs/ }),
  ).toHaveCount(0);
});

test('an edit in admin changes the website at once', async ({ page, admin }) => {
  const w = await admin.add();
  await page.goto('/');
  await expect(page.getByText('Sat, 17 Jan 2099')).toBeVisible();
  await admin.edit(w.id, {
    ...w,
    date: '2099-02-14',
    startTime: '10:00',
    fees: [{ label: 'Everyone', amount: 1250 }],
    agenda: [{ time: '0-120 min', topic: 'A new plan' }],
  });
  await page.reload();
  await expect(page.getByText('Sat, 14 Feb 2099')).toBeVisible();
  await expect(page.getByText('10:00 AM to 12:00 PM IST')).toBeVisible();
  const facts = page.getByRole('region', { name: 'Workshop details' });
  await expect(facts.getByText('Everyone ₹1,250')).toBeVisible();
  await expect(page.getByText('Your fee ₹1,250')).toBeVisible();
  await expect(page.getByText('0-120 min A new plan')).toBeVisible();
  await expect(page.getByText(/AI in simple words|₹299/)).toHaveCount(0);
});

test('a draft workshop has no public page', async ({ page, admin }) => {
  const w = await admin.add({ status: 'draft' });
  expect((await page.goto(`/workshops/${w.slug}`))?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We could not find this page');
});
