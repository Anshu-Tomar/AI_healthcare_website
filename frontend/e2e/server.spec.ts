import { brokenSite } from '../playwright.config';
import { expect, settings, test } from './fixtures';

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the page is complete and the button works', async ({ page, admin }) => {
    const w = await admin.add();
    await page.goto(`/workshops/${w.slug}?utm_source=instagram`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(w.hook);
    await page.getByRole('link', { name: 'Register now' }).tap();
    await expect(page).toHaveURL(`/workshops/${w.slug}?utm_source=instagram#register`);
    await expect(page.getByRole('heading', { name: 'Register' })).toBeInViewport();
  });
});

test('the refund rule and the contact email come from admin', async ({ request, admin }) => {
  await admin.add();
  expect(await (await request.get('/')).text()).toContain(settings.refundPolicy);
  for (const path of ['/', '/privacy', '/continue-payment'])
    expect(await (await request.get(path)).text()).toContain(`mailto:${settings.contactEmail}`);
});

test('pages never contain the UPI ID or the data of a person', async ({ request, admin }) => {
  const w = await admin.add();
  const payment = await admin.register(w.slug);
  for (const path of ['/', `/workshops/${w.slug}`, '/privacy', '/continue-payment', payment])
    expect(await (await request.get(path)).text(), path).not.toMatch(/secret|asha|98765/i);
  // Search engines must not show the secret address of a payment screen.
  expect((await request.get(payment)).headers()['x-robots-tag']).toBe('noindex');
});

test('the phone does not load the workshop a second time', async ({ page, admin }) => {
  await admin.add();
  const calls: string[] = [];
  page.on('request', (r) => r.url().includes('/api/') && calls.push(r.url()));
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(calls).toEqual([]);
});

test('pages are never cached, so visitors do not see an old date', async ({ request }) => {
  expect((await request.get('/')).headers()['cache-control']).toBe('no-cache');
});

test('an unknown address answers 404', async ({ page }) => {
  expect((await page.goto('/does-not-exist'))?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We could not find this page');
  await expect(page.getByRole('link', { name: 'See the next workshop' })).toBeVisible();
});

test('when the API is down, visitors see a friendly page', async ({ page }) => {
  expect((await page.goto(brokenSite))?.status()).toBe(503);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page did not load');
  await expect(page.getByRole('link', { name: 'Try again' })).toBeVisible();
});

test('a fake IP address does not avoid the rate limit', async ({ request }) => {
  const codes: number[] = [];
  for (let i = 0; i < 121; i++) {
    const headers = { 'X-Forwarded-For': `10.0.0.${i}` };
    codes.push((await request.get('/api/payments/unknown', { headers })).status());
  }
  expect(codes.slice(0, 120).every((code) => code === 404)).toBe(true);
  expect(codes[120]).toBe(429);
});
