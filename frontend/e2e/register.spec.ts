import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, settings, test } from './fixtures';

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const registerButton = (page: Page) => page.getByRole('button', { name: 'Register now' });

async function fill(page: Page, phone: string, fee = 'Student') {
  await page.getByLabel('Full name').fill('Asha Rao');
  await page.getByLabel('Email').fill('asha@example.com');
  await page.getByLabel('WhatsApp number').fill(phone);
  if (fee) await page.getByRole('radio', { name: fee }).check();
  await page.getByLabel('I agree to get workshop updates on WhatsApp.').check();
}

/** Reads a QR code from a picture, with a different program than the one that made it. */
async function readQr(page: Page, picture: Buffer): Promise<string> {
  await page.addScriptTag({ path: 'node_modules/jsqr/dist/jsQR.js' });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const { width, height } = image;
    const canvas = document.createElement('canvas').getContext('2d')!;
    Object.assign(canvas.canvas, { width, height });
    canvas.drawImage(image, 0, 0);
    const { jsQR } = window as unknown as { jsQR: typeof import('jsqr').default };
    return jsQR(canvas.getImageData(0, 0, width, height).data, width, height)?.data ?? 'no QR';
  }, picture.toString('base64'));
}

test('from the ad to a confirmed seat', async ({ page, context, admin }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const w = await admin.add({ fees: [{ label: 'For everyone', amount: 795 }] });
  await page.goto('/?utm_source=instagram&utm_medium=paid&utm_campaign=jan');
  await page.getByRole('link', { name: 'Register now' }).tap();
  await expect(page.getByRole('radio')).toHaveCount(0); // one fee: nothing to choose
  await fill(page, '+91 98765 43210', '');
  await expect(page.getByText('Your fee ₹795')).toBeVisible();
  await registerButton(page).tap();

  await expect(h1(page)).toHaveText('You are registered.');
  await expect(h1(page)).toBeInViewport();
  const refund = page.getByText('we will refund your payment and send a screenshot of the refund');
  await expect(refund).toBeVisible();
  const [person] = await admin.registrations(w.id);
  expect(person).toMatchObject({
    fullName: 'Asha Rao',
    email: 'asha@example.com',
    phone: '9876543210',
    feeLabel: 'For everyone',
    amount: 795,
    status: 'registered',
    utmSource: 'instagram',
    utmMedium: 'paid',
    utmCampaign: 'jan',
  });
  const { code } = person;
  await expect(page.getByText(code, { exact: true })).toBeVisible();

  // The QR code on the screen, and the picture in the phone after "Download QR"
  const link = `upi://pay?pa=secret-id%40upi&pn=Secret%20Name&am=795&cu=INR&tn=${code}`;
  const qr = page.getByRole('img', { name: 'UPI QR code to pay ₹795 to Secret Name' });
  await page.setViewportSize({ width: 320, height: 640 });
  const size = (await qr.boundingBox())!;
  expect(size.width).toBe(size.height);
  expect(await readQr(page, await qr.screenshot())).toBe(link);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download QR' }).tap();
  expect((await download).suggestedFilename()).toBe(`${code}-upi-qr.png`);
  expect(await readQr(page, readFileSync(await (await download).path()))).toBe(link);

  await page.getByRole('button', { name: 'Copy UPI ID' }).tap();
  await expect(page.getByText('UPI ID copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(settings.upiId);

  await page.getByRole('textbox', { name: 'Transaction number' }).fill('1234 5678 9012');
  await page.getByRole('button', { name: 'Send the number' }).tap();
  await expect(h1(page)).toHaveText('Thank you. We got your transaction number.');
  await expect(h1(page)).toBeInViewport();
  for (const text of [
    'We will check your payment and confirm your seat on WhatsApp within 24 hours.',
    settings.refundPolicy,
    '123456789012',
  ])
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  await expect(refund).toBeVisible();
  await expect(page.getByText(settings.upiId)).toHaveCount(0);

  const [sent] = await admin.registrations(w.id);
  expect(sent).toMatchObject({ status: 'payment_submitted', utr: '123456789012' });
  await admin.api.put(`/api/admin/registrations/${sent.id}/status`, { data: { status: 'paid' } });
  await page.reload();
  await expect(h1(page)).toHaveText('Your seat is confirmed.');
  await expect(refund).toHaveCount(0);
});

test('"Copy UPI ID" also works in old browsers inside other apps', async ({ page, admin }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined }),
  );
  await page.goto(await admin.register((await admin.add()).slug));
  await page.getByRole('button', { name: 'Copy UPI ID' }).tap();
  await expect(page.getByText('UPI ID copied.')).toBeVisible();
  const field = page.getByRole('textbox', { name: 'Transaction number' });
  await field.press('ControlOrMeta+V');
  await expect(field).toHaveValue(settings.upiId);
});

test('a person who closed the page finds the payment again', async ({ page, admin }) => {
  const w = await admin.add();
  await admin.register(w.slug);
  const [{ code }] = await admin.registrations(w.id);

  // The same number a second time is not a new registration.
  await page.goto('/');
  await fill(page, '098765-43210');
  await registerButton(page).tap();
  await expect(page.getByRole('alert')).toHaveText(
    'This number is already registered for this workshop.',
  );
  await page.locator('form').getByRole('link', { name: 'Continue my payment' }).tap();

  await page.getByLabel('WhatsApp number').fill('9876543210');
  await page.getByLabel('Registration code').fill('1');
  await page.getByRole('button', { name: 'Continue' }).tap();
  await expect(page.getByText('Enter the number after AI-. It looks like 1042.')).toBeVisible();
  await page.getByLabel('Registration code').fill('9999999');
  await page.getByRole('button', { name: 'Continue' }).tap();
  await expect(page.getByRole('alert')).toContainText('We could not find this number and code.');
  await page.getByLabel('Registration code').fill(code);
  await page.getByRole('button', { name: 'Continue' }).tap();
  await expect(h1(page)).toHaveText('You are registered.');
  await expect(page.getByText(code, { exact: true })).toBeVisible();
  expect(await admin.registrations(w.id)).toHaveLength(1);
});

test('someone else takes the last seat while a person types', async ({ page, admin }) => {
  const w = await admin.add({ seatsTotal: 1 });
  await page.goto('/?utm_source=instagram');
  await fill(page, '9876543210');
  await admin.registerAndPay(w.slug, { phone: '9876500000' });

  await registerButton(page).tap();
  await expect(page.getByRole('heading', { name: 'This workshop is full' })).toBeVisible();
  await expect(page.getByLabel('Full name')).toHaveValue('Asha Rao');
  await page.getByRole('button', { name: 'Join the waiting list' }).tap();
  await expect(page.getByText('You are on the waiting list.')).toBeInViewport();
  const waiting = await (await admin.api.get(`/api/admin/workshops/${w.id}/waitlist`)).json();
  expect(waiting).toHaveLength(1);
  expect(waiting[0]).toMatchObject({ phone: '9876543210', utmSource: 'instagram' });
  expect(await admin.registrations(w.id)).toHaveLength(1);
});

test('the answer gets lost on a bad connection: the second try works', async ({ page, admin }) => {
  const w = await admin.add();
  await page.goto('/');
  await fill(page, '9876543210');
  await page.route('**/registrations', async (route) => {
    await route.fetch(); // our server saves the registration, but the phone gets no answer
    await route.abort();
  });
  await registerButton(page).tap();
  await expect(page.getByRole('alert')).toContainText('Check your internet and try again.');
  expect(await admin.registrations(w.id)).toHaveLength(1);
  await page.unroute('**/registrations');
  await registerButton(page).tap();
  await expect(h1(page)).toHaveText('You are registered.');
  expect(await admin.registrations(w.id)).toHaveLength(1);
});

test('on a slow phone, early answers and an early tap are not lost', async ({ page, admin }) => {
  const w = await admin.add();
  let ready = () => {};
  const slow = new Promise<void>((resolve) => (ready = resolve));
  await page.route('**/*.js', async (route) => {
    await slow;
    await route.continue();
  });
  await page.goto('/?utm_source=instagram', { waitUntil: 'commit' });
  await fill(page, '9876543210');
  await registerButton(page).tap(); // the app is not ready yet
  expect(await admin.registrations(w.id)).toHaveLength(0);
  ready(); // now the app sends the form
  await expect(h1(page)).toHaveText('You are registered.');
  const people = await admin.registrations(w.id);
  expect(people).toHaveLength(1);
  expect(people[0]).toMatchObject({ feeLabel: 'Student', utmSource: 'instagram' });
});
