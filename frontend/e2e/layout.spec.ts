import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { Admin, expect, test } from './fixtures';

const longWord = 'Pneumonoultramicroscopicsilicovolcanoconiosis';

/** Every page state, so each check below runs on all of them. Each one returns its address. */
const states: Record<string, (admin: Admin) => Promise<string>> = {
  upcoming: async (admin) => {
    for (const date of ['2099-01-17', '2099-05-01', '2020-01-01']) await admin.add({ date });
    return '/';
  },
  'one seat left, one fee': async (admin) => {
    const w = await admin.add({ seatsTotal: 2, fees: [{ amount: 795 }] });
    await admin.registerAndPay(w.slug, { feeLabel: '' });
    return '/';
  },
  full: async (admin) => {
    await admin.add({ status: 'full' });
    return '/';
  },
  'no workshop': async () => '/',
  'very long words': async (admin) => {
    await admin.add({
      hook: `Is ${longWord} real?`,
      title: longWord,
      summary: longWord,
      level: longWord,
      outcomes: [longWord],
      audience: [longWord],
      agenda: [{ time: longWord, topic: longWord }],
      fees: [{ label: longWord, amount: 100000 }],
      faqs: [{ question: longWord, answer: longWord }],
      instructor: { name: longWord, bio: longWord },
    });
    return '/';
  },
  payment: async (admin) => admin.register((await admin.add()).slug),
  'payment with very long words': async (admin) => {
    const fees = [{ label: longWord, amount: 100000 }];
    const w = await admin.add({ title: longWord, fees });
    return admin.register(w.slug, { feeLabel: longWord });
  },
  'transaction number sent': async (admin) => admin.registerAndPay((await admin.add()).slug),
  'payment of a full workshop': async (admin) => {
    const w = await admin.add();
    const path = await admin.register(w.slug);
    await admin.edit(w.id, { ...w, status: 'full' });
    return path;
  },
  'continue my payment': async () => '/continue-payment',
  privacy: async () => '/privacy',
  'page not found': async () => '/nothing',
};

const widths = [320, 360, 375, 414, 600, 767, 768, 1024, 1280, 1920];

/** Waits until fonts are ready, and ends all movement (the dots in the tube, the badge). */
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByText('Loading...')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
}

/** Easy to read, easy to tap, and no side scroll on any screen. */
async function check(page: Page) {
  // Text size and contrast, labels, headings and so on
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);

  const { small, overlap } = await page.evaluate(() => {
    const targets = [...document.querySelectorAll('a, button, summary, input, label:has(input)')]
      // A label with a box inside is one tap target: measure the label.
      .filter((e) => !e.closest('.skip, [aria-hidden]') && !e.matches('label input'))
      .filter((e) => e.checkVisibility()) // not inside a closed question
      .map((e) => {
        // Cards are one big link: measure the card.
        const box = (e.closest('li.panel') ?? e).getBoundingClientRect();
        return { text: e.textContent?.trim() || e.id, fixed: !!e.closest('.bar'), box };
      });
    return {
      small: targets.filter(({ box }) => box.width < 44 || box.height < 44).map((t) => t.text),
      overlap: targets.flatMap((a, i) =>
        targets
          .slice(i + 1)
          .filter((b) => {
            const width = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
            const height = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
            return !a.fixed && !b.fixed && width > 1 && height > 1;
          })
          .map((b) => `${a.text} + ${b.text}`),
      ),
    };
  });
  expect(small, 'tap targets smaller than 44px').toEqual([]);
  expect(overlap, 'tap targets on top of each other').toEqual([]);

  for (const width of widths) {
    await page.setViewportSize({ width, height: 640 });
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scroll, `side scroll at ${width}px`).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 360, height: 640 });
}

for (const [name, prepare] of Object.entries(states)) {
  test(`${name}: fits all screens, is easy to tap and easy to read`, async ({ page, admin }) => {
    await open(page, await prepare(admin));
    await check(page);
    const questions = page.locator('details');
    if ((await questions.count()) === 0) return;
    await questions.evaluateAll((all) => all.forEach((e) => e.setAttribute('open', '')));
    await check(page);
  });
}

test('the form with errors, and with a chosen fee', async ({ page, admin }) => {
  await admin.register((await admin.add()).slug, { phone: '9876543210' });
  await open(page, '/');
  const button = page.getByRole('button', { name: 'Register now' });
  await button.tap();
  await expect(page.getByText('Choose one.')).toBeVisible();
  await check(page);
  await page.getByRole('radio', { name: 'Professional' }).check();
  await expect(page.getByText('Your fee ₹499')).toBeVisible();
  await check(page);
  await page.getByLabel('Full name').fill('Asha Rao');
  await page.getByLabel('Email').fill('asha@example.com');
  await page.getByLabel('WhatsApp number').fill('9876543210');
  await page.getByRole('checkbox').check();
  await button.tap();
  await expect(page.getByText('already registered')).toBeVisible();
  await check(page);
});

test('on a common phone the whole form is on one screen', async ({ page, admin }) => {
  await admin.add({ fees: [{ amount: 795 }] });
  await page.setViewportSize({ width: 360, height: 720 });
  await open(page, '/');
  await page.getByRole('link', { name: 'Register now' }).tap();
  await expect(page.getByLabel('Full name')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Register now' })).toBeInViewport({ ratio: 1 });
});

test('on phones the main button is always at the bottom', async ({ page, admin }) => {
  await admin.add();
  await open(page, '/');
  const button = page.getByRole('link', { name: 'Register now' });
  await expect(button).toHaveCount(1);
  for (const place of ['h1', '#learn-title', '.policy', '#faqs-title', 'app-footer']) {
    await page.locator(place).scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  // At the end of the page the bar must not cover the footer text.
  const footer = await page.getByText('Not medical advice').boundingBox();
  const bar = await page.locator('.bar').boundingBox();
  expect(footer!.y + footer!.height).toBeLessThan(bar!.y);
  await button.tap();
  await expect(page.getByRole('heading', { name: 'Register' })).toBeInViewport();
  await expect(page.locator('.bar')).toBeHidden(); // the form has its own button
});

test('on computers the button is in the text, not fixed', async ({ page, admin }) => {
  await admin.add();
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, '/');
  await expect(page.locator('.bar')).toBeHidden();
  const button = page.getByRole('link', { name: 'Register now' });
  await expect(button).toBeInViewport({ ratio: 1 });
  await button.click();
  await expect(page.getByRole('heading', { name: 'Register' })).toBeInViewport();
});

test('the first phone screen shows what, when, how much and how', async ({ page, admin }) => {
  await admin.add();
  await open(page, '/');
  for (const text of ['How AI Predicts Disease Risk', 'Sat, 17 Jan 2099', 'from ₹299'])
    await expect(page.getByText(text, { exact: true })).toBeInViewport({ ratio: 1 });
  for (const name of ['Register now', 'Only 20 seats Hurry up!'])
    await expect(page.getByRole('link', { name })).toBeInViewport({ ratio: 1 });
});

test('the badge never covers the logo, the title or the button', async ({ page, admin }) => {
  await admin.add({ seatsTotal: 100 });
  await open(page, '/');
  for (const width of widths) {
    await page.setViewportSize({ width, height: 640 });
    const badge = (await page.locator('app-seats-badge a').boundingBox())!;
    expect(badge.y, `top at ${width}px`).toBeGreaterThanOrEqual(0);
    expect(badge.x + badge.width, `right side at ${width}px`).toBeLessThanOrEqual(width);
    for (const selector of ['header a', 'h1', 'a.wide-only']) {
      const other = await page.locator(selector).boundingBox();
      if (!other) continue; // on phones, the button is in the bar
      const apart =
        badge.x >= other.x + other.width ||
        badge.y >= other.y + other.height ||
        badge.y + badge.height <= other.y;
      expect(apart, `${selector} at ${width}px`).toBe(true);
    }
  }
});

test('the agenda: rows of about the same length, and no broken words', async ({ page, admin }) => {
  const topics = ['Communication', 'AI', 'Understanding risk', 'Notebooks', 'A project', 'Privacy'];
  const agenda = (last: string) => [...topics, last].map((topic) => ({ topic }));
  const phone = [1, 1, 1, 1, 1, 1, 1];
  for (const [last, tablet, computer] of [
    ['Your questions', [4, 3], [7]],
    ['Read an electrocardiogram', [3, 3, 1], [4, 3]],
  ] as const) {
    const w = await admin.add({ agenda: agenda(last) });
    await open(page, `/workshops/${w.slug}`);
    for (const [width, expected] of [
      [320, phone],
      [767, phone],
      [768, tablet],
      [1247, tablet],
      [1248, computer],
      [1920, computer],
    ] as const) {
      await page.setViewportSize({ width, height: 640 });
      const { rows, broken } = await page.locator('app-agenda li').evaluateAll((cards) => {
        const tops = cards.map((card) => card.getBoundingClientRect().top);
        const words = cards.flatMap((card) => {
          const text = card.querySelector('p')!.lastChild as Text;
          return [...text.data.matchAll(/\S+/g)].map((word) => {
            const range = document.createRange();
            range.setStart(text, word.index);
            range.setEnd(text, word.index + word[0].length);
            return { word: word[0], lines: range.getClientRects().length };
          });
        });
        return {
          rows: [...new Set(tops)].map((top) => tops.filter((t) => t === top).length),
          broken: words.filter(({ lines }) => lines > 1).map(({ word }) => word),
        };
      });
      expect(rows, `"${last}" at ${width}px`).toEqual(expected);
      expect(broken, `"${last}" at ${width}px`).toEqual([]);
    }
  }
});

test('the tubes of the agenda fill up while people scroll', async ({ page, admin }) => {
  await admin.add();
  await page.goto('/');
  const blood = page.locator('app-agenda .blood');
  const empty = 'matrix(1, 0, 0, 1, 0, 100)';
  await expect(blood.first()).toHaveCSS('transform', empty);
  await expect(blood.last()).toHaveCSS('transform', empty);
  await page.locator('app-agenda').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await expect(blood.first()).toHaveCSS('transform', 'none');
  await expect(blood.last()).toHaveCSS('transform', 'none');
});

test('design rules: dark page, fonts, no gradients, one highlight', async ({ page, admin }) => {
  await admin.add();
  await open(page, '/');
  const found = await page.evaluate(() => {
    const all = [...document.querySelectorAll('body *')].map(
      (e) => [e, getComputedStyle(e)] as const,
    );
    const font = (s: string) => getComputedStyle(document.querySelector(s)!);
    return {
      page: [font('body').backgroundColor, font('body').color],
      gradients: all.filter(([, s]) => s.backgroundImage.includes('gradient')).length,
      highlights: document.querySelectorAll('mark').length,
      title: [font('h1').fontFamily.split(',')[0], font('h1').fontWeight],
      body: [font('.text').fontFamily.split(',')[0], font('.text').fontWeight],
      date: font('time').fontFamily.split(',')[0],
      smallBody: all.filter(
        ([e, s]) => e.matches('p:not(.mono), li, summary') && parseFloat(s.fontSize) < 16,
      ).length,
      loaded: [...document.fonts]
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family + f.weight),
    };
  });
  expect(found).toMatchObject({
    page: ['rgb(30, 16, 51)', 'rgb(255, 255, 255)'],
    gradients: 0,
    highlights: 1,
    title: ['"Bricolage Grotesque"', '800'],
    body: ['"Bricolage Grotesque"', '400'],
    date: '"IBM Plex Mono"',
    smallBody: 0,
  });
  expect(new Set(found.loaded.map((f) => f.replaceAll('"', ''))).size).toBe(3);
});

test('no movement when the phone asks for reduced motion', async ({ page, admin }) => {
  await admin.add();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
