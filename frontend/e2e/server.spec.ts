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

test('Google and link previews get the facts of the next workshop', async ({
  request,
  admin,
  baseURL,
}) => {
  const w = await admin.add({ startTime: '17:00', fees: [{ amount: 795 }] });
  const response = await request.get('/?utm_source=instagram', { maxRedirects: 0 });
  const html = await response.text();
  const tag = (name: string) => new RegExp(`"${name}" content="(.*?)"`).exec(html)?.[1];
  expect(html).toContain(`<title>AI Healthcare Workshops: ${w.title}</title>`);
  expect(html).toContain(`<link rel="canonical" href="${baseURL}/">`);
  expect(tag('og:title')).toBe(w.title);
  expect(tag('og:description')).toBe(
    'Sat, 17 Jan 2099, 5:00 PM to 7:00 PM IST. ₹795. Live online.',
  );
  expect(tag('og:image')).toContain(`${baseURL}/api/workshops/${w.slug}/link-picture.png?v=`);

  const picture = await request.get(tag('og:image')!);
  expect(picture.headers()['content-type']).toBe('image/png');
  expect(picture.headers()['x-robots-tag']).toBeUndefined();
});

test('robots.txt and sitemap.xml list only the public pages', async ({
  request,
  admin,
  baseURL,
}) => {
  const next = await admin.add();
  const past = await admin.add({ date: '2020-01-01' });
  await admin.add({ status: 'draft' });
  expect(await (await request.get('/robots.txt')).text()).toContain(`${baseURL}/sitemap.xml`);
  const list = await (await request.get('/sitemap.xml')).text();
  expect([...list.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])).toEqual([
    `${baseURL}/`,
    `${baseURL}/workshops/${next.slug}`,
    `${baseURL}/workshops/${past.slug}`,
    `${baseURL}/privacy`,
  ]);
});

test('every other address leads to the public address, and keeps the ad', async ({ request }) => {
  const open = (path: string, host: string) =>
    request.get(brokenSite + path, { headers: { host }, maxRedirects: 0 });
  for (const other of ['example.com', 'demo.up.railway.app']) {
    const moved = await open('/workshops/demo?utm_source=instagram', other);
    expect(moved.status()).toBe(301);
    expect(moved.headers()['location']).toBe(
      'https://www.example.com/workshops/demo?utm_source=instagram',
    );
  }
  const page = await open('/continue-payment', 'www.example.com');
  expect(page.status()).toBe(200);
  expect(page.headers()['strict-transport-security']).toBeTruthy();
  // The hosting service asks this with any address: here the API is down, so the answer is not 200.
  expect((await open('/api/health', '10.0.0.1')).status()).toBe(504);
});

test('a free address of Railway works at once, also when it is new', async ({ request, admin }) => {
  const w = await admin.add();
  const open = (path: string) => request.get(path, { headers: { host: 'demo.up.railway.app' } });
  const page = await open('/');
  expect(page.headers()['strict-transport-security']).toBeTruthy();
  const html = await page.text();
  expect(html).toContain('<link rel="canonical" href="https://demo.up.railway.app/">');
  expect(html).toContain(`"https://demo.up.railway.app/api/workshops/${w.slug}/link-picture.png`);
  expect(await (await open('/sitemap.xml')).text()).toContain(
    'https://demo.up.railway.app/privacy',
  );
});

test('without a public address, the website says what to do', async ({ request }) => {
  const answer = await request.get('/', { headers: { host: 'www.example.com' } });
  expect(answer.status()).toBe(400);
  expect(await answer.text()).toContain('SITE_URL=https://www.example.com');
});

test('the browser does not run a script that is not ours', async ({ page, admin, errors }) => {
  await admin.add();
  await page.route('/', async (route) => {
    const response = await route.fetch();
    const foreign = '<script>document.title = "Foreign"</script></body>';
    await route.fulfill({ response, body: (await response.text()).replace('</body>', foreign) });
  });
  await page.goto('/');
  await expect(page).toHaveTitle(/^AI Healthcare Workshops/);
  expect(errors.splice(0)).toEqual([expect.stringContaining('Content Security Policy')]);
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
