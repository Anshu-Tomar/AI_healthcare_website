import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const longWord = 'Pneumonoultramicroscopicsilicovolcanoconiosis';

/** Every page state, so each check below runs on all of them. */
const states = {
  upcoming: { path: '/', workshops: [{}, { date: '2099-05-01' }, { date: '2020-01-01' }] },
  full: { path: '/', workshops: [{ status: 'full' }] },
  'no workshop': { path: '/', workshops: [] },
  'very long words': {
    path: '/',
    workshops: [
      {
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
      },
    ],
  },
  'page not found': { path: '/nothing', workshops: [] },
};

/** Waits until fonts are ready and the dots in the tube have stopped moving. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
}

for (const [name, { path, workshops }] of Object.entries(states)) {
  test(`${name}: fits all screens, is easy to tap and easy to read`, async ({ page, admin }) => {
    for (const w of workshops) await admin.add(w);
    await open(page, path);

    // Text size and contrast, labels, headings and so on
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);

    const small = await page.evaluate(() =>
      [...document.querySelectorAll('a, button, summary, input, label.check')]
        .filter((e) => !e.closest('.skip, [aria-hidden]') && !e.matches('.check input'))
        .map((e) => {
          // Cards are one big link: measure the card.
          const box = (e.closest('li.panel') ?? e).getBoundingClientRect();
          return { text: e.textContent?.trim() || e.id, w: box.width, h: box.height };
        })
        .filter((box) => box.w > 0 && (box.w < 44 || box.h < 44)),
    );
    expect(small, 'tap targets smaller than 44px').toEqual([]);

    for (const width of [320, 360, 375, 414, 600, 767, 768, 1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 640 });
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scroll, `side scroll at ${width}px`).toBeLessThanOrEqual(width);
    }
  });
}

test('on phones the main button is always at the bottom', async ({ page, admin }) => {
  await admin.add();
  await open(page, '/');
  const button = page.getByRole('link', { name: 'Register now' });
  await expect(button).toHaveCount(1);
  for (const position of [0, 900, 1e6]) {
    await page.evaluate((y) => window.scrollTo(0, y), position);
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  // At the end of the page the bar must not cover the footer text.
  const footer = await page.getByText('Not medical advice').boundingBox();
  const bar = await page.locator('.bar').boundingBox();
  expect(footer!.y + footer!.height).toBeLessThan(bar!.y);
  await button.tap();
  await expect(page.getByRole('heading', { name: 'Fees' })).toBeInViewport();
});

test('on computers the button is in the text, not fixed', async ({ page, admin }) => {
  await admin.add();
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, '/');
  await expect(page.locator('.bar')).toBeHidden();
  const button = page.getByRole('link', { name: 'Register now' });
  await expect(button).toBeInViewport({ ratio: 1 });
  await button.click();
  await expect(page.getByRole('heading', { name: 'Fees' })).toBeInViewport();
});

test('the first phone screen shows what, when, how much and how', async ({ page, admin }) => {
  await admin.add();
  await open(page, '/');
  for (const text of ['How AI Predicts Disease Risk', 'Sat, 17 Jan 2099', 'from ₹299'])
    await expect(page.getByText(text, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('link', { name: 'Register now' })).toBeInViewport({ ratio: 1 });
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
