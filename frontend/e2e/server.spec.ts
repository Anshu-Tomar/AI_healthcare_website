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
    await expect(page.getByRole('heading', { name: 'Fees' })).toBeInViewport();
  });
});

test('refund rule and contact email come from admin, and the UPI ID stays private', async ({
  request,
  admin,
}) => {
  await admin.add();
  const html = await (await request.get('/')).text();
  expect(html).toContain(settings.refundPolicy);
  expect(html).toContain(`href="mailto:${settings.contactEmail}"`);
  expect(html).not.toMatch(/secret/i);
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
