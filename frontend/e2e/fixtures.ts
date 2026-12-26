import { APIRequestContext, test as base, expect } from '@playwright/test';
import { apiUrl, admin as login } from '../playwright.config';

export { expect };

export const settings = {
  upiId: 'secret-id@upi',
  upiName: 'Secret Name',
  contactEmail: 'hello@example.com',
  refundPolicy: 'If we cancel the class, you will get a full refund.',
};

/** Creates and changes workshops through the admin API, like the owner does. */
export class Admin {
  private count = 0;
  constructor(readonly api: APIRequestContext) {}

  async hideAll() {
    for (const w of await (await this.api.get('/api/admin/workshops')).json()) {
      if (!w.isHidden)
        await this.api.put(`/api/admin/workshops/${w.id}/hidden`, { data: { hidden: true } });
    }
  }

  async add(changes: Record<string, unknown> = {}) {
    const data = {
      slug: `w-${Date.now()}-${++this.count}`,
      status: 'upcoming',
      hook: 'Can AI predict diabetes risk?',
      title: 'How AI Predicts Disease Risk',
      summary: 'A 2-hour live online class.',
      date: '2099-01-17',
      startTime: '',
      timezone: 'Asia/Kolkata',
      durationMinutes: 120,
      mode: 'Live online',
      level: 'No coding needed',
      audience: ['Nurses and lab staff'],
      outcomes: ['How doctors use AI'],
      agenda: [{ topic: 'AI in simple words' }, { topic: 'Your questions' }],
      fees: [
        { label: 'Student', amount: 299 },
        { label: 'Professional', amount: 499 },
      ],
      seatsTotal: 20,
      instructor: { name: 'Test Teacher', bio: 'Teaches the tests.' },
      faqs: [{ question: 'Do I need coding?', answer: 'No, you do not.' }],
      ...changes,
    };
    const response = await this.api.post('/api/admin/workshops', { data });
    expect(response.status(), await response.text()).toBe(201);
    return { id: (await response.json()).id as number, ...data };
  }

  /** Registers a person through the public API, and returns the address of the payment screen. */
  async register(slug: string, changes: Record<string, unknown> = {}) {
    const data = {
      fullName: 'Asha Rao',
      email: 'asha@example.com',
      phone: '9876543210',
      feeLabel: 'Student',
      consent: true,
      ...changes,
    };
    const response = await this.api.post(`/api/workshops/${slug}/registrations`, { data });
    expect(response.status(), await response.text()).toBe(201);
    return `/payment/${(await response.json()).paymentToken}`;
  }

  /** Registers a person who also sends a transaction number, so they take a seat. */
  async registerAndPay(slug: string, changes: Record<string, unknown> = {}) {
    const path = await this.register(slug, changes);
    const utr = `${Date.now()}${++this.count % 10}`.slice(-12); // never used before
    const url = `/api${path.replace('payment', 'payments')}/utr`;
    const response = await this.api.post(url, { data: { utr } });
    expect(response.status(), await response.text()).toBe(200);
    return path;
  }

  async registrations(id: number) {
    return (await this.api.get(`/api/admin/workshops/${id}/registrations`)).json();
  }

  async edit(id: number, data: Record<string, unknown>) {
    const { id: _, ...body } = data;
    const response = await this.api.put(`/api/admin/workshops/${id}`, { data: body });
    expect(response.status(), await response.text()).toBe(200);
  }
}

/** Every test starts with no public workshop, and fails if the page writes an error to the console.
 *  This also finds everything that the Content-Security-Policy blocks.
 *  The names, numbers and UPI ID in these tests are not real. */
export const test = base.extend<{ admin: Admin; errors: string[] }, { session: Admin }>({
  session: [
    async ({ playwright }, use) => {
      const api = await playwright.request.newContext({ baseURL: apiUrl });
      expect((await api.post('/api/admin/login', { data: login })).status()).toBe(200);
      expect((await api.put('/api/admin/settings', { data: settings })).status()).toBe(200);
      await use(new Admin(api));
      await api.dispose();
    },
    { scope: 'worker' },
  ],
  admin: async ({ session }, use) => {
    await session.hideAll();
    expect((await session.api.post('/api/test/new-visitor')).status()).toBe(200);
    await use(session);
  },
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => {
        // The browser itself reports every 4xx and 5xx answer. The tests check those directly.
        if (m.type() === 'error' && !m.text().startsWith('Failed to load resource'))
          errors.push(m.text());
      });
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});
