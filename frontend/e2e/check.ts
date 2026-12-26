import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect } from './fixtures';

export const longWord = 'Pneumonoultramicroscopicsilicovolcanoconiosis';

export const widths = [320, 360, 375, 414, 600, 767, 768, 1024, 1280, 1920];

/** Waits until fonts are ready, and ends all movement (the dots in the tube, the badge). */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByText('Loading...').filter({ visible: true })).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
}

/** Easy to read, easy to tap, and no side scroll on any screen. */
export async function check(page: Page) {
  // Text size and contrast, labels, headings and so on
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);

  const { small, overlap } = await page.evaluate(() => {
    const targets = [
      ...document.querySelectorAll('a, button, summary, input, textarea, label:has(input)'),
    ]
      // A label with a box inside is one tap target: measure the label.
      .filter((e) => !e.closest('.skip, [aria-hidden]') && !e.matches('label input'))
      .filter((e) => e.checkVisibility()) // not inside a closed question
      .map((e) => {
        // Cards are one big link: measure the card.
        const box = (e.closest('app-workshop-list li') ?? e).getBoundingClientRect();
        return {
          text: e.textContent?.trim() || e.id,
          fixed: !!e.closest('.bar, app-save-bar'),
          box,
        };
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

/** Reads a QR code from a picture, with a different program than the one that made it. */
export async function readQr(page: Page, picture: Buffer): Promise<string> {
  await page.evaluate(readFileSync('node_modules/jsqr/dist/jsQR.js', 'utf8'));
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
