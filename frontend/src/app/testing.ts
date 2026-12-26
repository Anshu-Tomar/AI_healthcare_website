import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Workshop } from './api/models';

/** Only for the unit tests. */
export const workshop: Workshop = {
  slug: 'demo',
  status: 'upcoming',
  hook: 'Can AI predict risk?',
  title: 'Demo title',
  summary: 'Demo summary',
  date: '2027-01-17',
  startTime: '',
  timezone: 'Asia/Kolkata',
  durationMinutes: 120,
  mode: 'Live online',
  level: 'No coding needed',
  audience: ['Nurses'],
  outcomes: ['Learn'],
  agenda: [{ time: '0-20 min', topic: 'Intro' }],
  fees: [
    { label: 'Student', amount: 299 },
    { label: 'Professional', amount: 499 },
  ],
  seatsTotal: 20,
  seatsLeft: null,
  linkPicture: '/api/workshops/demo/link-picture.png?v=1',
  instructor: { name: 'Teacher', bio: 'Bio', photoUrl: null },
  faqs: [{ question: 'Q?', answer: 'A.' }],
};

/** Shows a component, and helps the test to use it like a person does. */
export async function open(component: Type<unknown>, inputs: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    providers: [provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  await fixture.whenStable();

  const page = fixture.nativeElement as HTMLElement;
  const api = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  const field = (selector: string) => page.querySelector<HTMLInputElement>(selector)!;

  return {
    page,
    api,
    field,
    texts: (selector: string) =>
      [...page.querySelectorAll(selector)].map((e) => e.textContent!.replace(/\s+/g, ' ').trim()),
    /** Types into fields and ticks boxes: { fullName: 'Asha', consent: true } */
    async fill(answers: Record<string, string | boolean>) {
      for (const [name, value] of Object.entries(answers)) {
        const input = field(`[id="${name}"]`);
        if (value === true) {
          field(`[name=${name}]`).click();
        } else if (input) {
          input.value = value as string;
          input.dispatchEvent(new Event('input'));
        } else {
          field(`[name=${name}][value="${value}"]`).click(); // a radio button
        }
      }
      await fixture.whenStable();
    },
    async tap(selector: string) {
      page.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    },
    /** Taps the first button with this text, and also waits for a question that it asks. */
    async press(text: string) {
      [...page.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!.click();
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    },
    /** Answers the one request to this address, and returns what the form sent. */
    async answer(url: string, body: object, status = 200) {
      const requests = api.match(url).filter((request) => !request.cancelled);
      expect(requests.length, url).toBe(1);
      requests[0].flush(body, { status, statusText: 'Test' });
      await fixture.whenStable();
      return requests[0].request.body;
    },
    /** The pages that open next. They do not exist in a unit test, so we only write them down. */
    opened: vi.spyOn(router, 'navigate').mockResolvedValue(true).mock.calls,
  };
}
