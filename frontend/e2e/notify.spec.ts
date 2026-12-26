import { expect, test } from './fixtures';

test.beforeEach(async ({ admin }) => void admin);

test('wrong answers get a clear message', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Notify me' }).tap();
  await expect(page.getByText('Enter your full name.')).toBeVisible();
  await expect(page.getByText('Enter your WhatsApp number.')).toBeVisible();
  await expect(page.getByText('Please tick this box, so we can message you.')).toBeVisible();
  await expect(page.getByLabel('Full name')).toBeFocused();
  await page.getByLabel('WhatsApp number').fill('12345');
  await expect(page.getByText('Enter a 10-digit Indian mobile number.')).toBeVisible();
});

test('a visitor from an ad joins the list', async ({ page, admin }) => {
  // They open another page first. The ad values must not get lost.
  await page.goto('/nothing?utm_source=instagram&utm_medium=paid&utm_campaign=jan');
  await page.getByRole('link', { name: 'See the next workshop' }).tap();
  await page.getByLabel('Full name').fill('Asha Rao');
  await page.getByLabel('WhatsApp number').fill('+91 98765 43210');
  await page.getByLabel('I agree to get workshop updates on WhatsApp.').check();
  await page.getByRole('button', { name: 'Notify me' }).tap();
  await expect(page.getByText('Thank you. We will message you on WhatsApp')).toBeInViewport();
  const [saved] = await (await admin.api.get('/api/admin/notify')).json();
  expect(saved).toMatchObject({
    fullName: 'Asha Rao',
    phone: '9876543210',
    utmSource: 'instagram',
    utmMedium: 'paid',
    utmCampaign: 'jan',
  });
});

test('a failed send keeps the answers and says what to do', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Full name').fill('Asha Rao');
  await page.getByLabel('WhatsApp number').fill('9876543211');
  await page.getByLabel('I agree to get workshop updates on WhatsApp.').check();
  await page.route('**/api/notify', (route) => route.abort());
  await page.getByRole('button', { name: 'Notify me' }).tap();
  await expect(page.getByRole('alert')).toContainText('Check your internet and try again.');
  await expect(page.getByLabel('Full name')).toHaveValue('Asha Rao');
  await page.unroute('**/api/notify');
  await page.route('**/api/notify', (route) =>
    route.fulfill({ status: 429, json: { detail: 'Too many tries. Please wait.' } }),
  );
  await page.getByRole('button', { name: 'Notify me' }).tap();
  await expect(page.getByRole('alert')).toHaveText('Too many tries. Please wait.');
});

test('on a slow phone, text typed before the app is ready stays', async ({ page, admin }) => {
  let ready = () => {};
  const slow = new Promise<void>((resolve) => (ready = resolve));
  await page.route('**/*.js', async (route) => {
    await slow;
    await route.continue();
  });
  await page.goto('/?utm_source=instagram', { waitUntil: 'commit' });
  await page.getByLabel('Full name').fill('Meera Iyer');
  await page.getByLabel('I agree to get workshop updates on WhatsApp.').check();
  const button = page.getByRole('button', { name: 'Notify me' });
  await button.tap(); // too early: nothing happens, and the page must not reload
  ready();
  await expect(async () => {
    await button.tap();
    await expect(page.getByText('Enter your WhatsApp number.')).toBeVisible({ timeout: 200 });
  }).toPass();
  await expect(page).toHaveURL('/?utm_source=instagram');
  await expect(page.getByLabel('Full name')).toHaveValue('Meera Iyer');
  await page.getByLabel('WhatsApp number').fill('9876543212');
  await button.tap();
  await expect(page.getByText('Thank you. We will message you on WhatsApp')).toBeVisible();
  const saved = await (await admin.api.get('/api/admin/notify')).json();
  expect(saved.map((p: { fullName: string }) => p.fullName)).toContain('Meera Iyer');
});
