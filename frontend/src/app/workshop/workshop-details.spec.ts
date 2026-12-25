import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SiteStore } from '../api/load';
import { Workshop } from '../api/models';
import { WorkshopDetails } from './workshop-details';

const workshop: Workshop = {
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
  fees: [{ label: 'Student', amount: 299 }],
  seatsTotal: 20,
  instructor: { name: 'Teacher', bio: 'Bio', photoUrl: null },
  faqs: [{ question: 'Q?', answer: 'A.' }],
};

describe('WorkshopDetails', () => {
  async function show(changes: Partial<Workshop> = {}) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(SiteStore).site.set({ contactEmail: '', refundPolicy: 'Refund rule' });
    const fixture = TestBed.createComponent(WorkshopDetails);
    fixture.componentRef.setInput('workshop', { ...workshop, ...changes });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const list = (selector: string) =>
      [...page.querySelectorAll(selector)].map((e) => e.textContent?.trim());
    return { page, titles: list('h2'), buttons: list('.button') };
  }

  it('upcoming: shows all sections and "Register now"', async () => {
    const { page, titles, buttons } = await show();
    expect(titles).toEqual([
      'Workshop details',
      'What you will learn',
      'Agenda',
      'Who it is for',
      'Fees',
      'Your instructor',
      'FAQs',
    ]);
    expect(new Set(buttons)).toEqual(new Set(['Register now']));
    expect(page.textContent).toContain('Time will be announced soon');
    expect(page.textContent).toContain('Refund rule');
    expect(page.querySelector('.instructor img')).toBeNull();
  });

  it('full: the button is "Join the waiting list"', async () => {
    const { titles, buttons } = await show({ status: 'full' });
    expect(new Set(buttons)).toEqual(new Set(['Join the waiting list']));
    expect(titles).toContain('This workshop is full');
  });

  it('completed: no registration, no fees, no "announced soon"', async () => {
    const { page, buttons } = await show({ status: 'completed' });
    expect(buttons).toEqual(['See the next workshop']);
    expect(page.querySelector('#register, app-register-bar')).toBeNull();
    expect(page.textContent).not.toMatch(/₹|announced soon|Seats/);
  });

  it.each([
    ['outcomes', 'What you will learn'],
    ['agenda', 'Agenda'],
    ['audience', 'Who it is for'],
    ['faqs', 'FAQs'],
  ])('hides the section when %s is empty', async (field, title) => {
    const { titles } = await show({ [field]: [] });
    expect(titles).toHaveLength(6);
    expect(titles).not.toContain(title);
  });

  it('shows the instructor photo when there is one', async () => {
    const instructor = { name: 'Teacher', bio: 'Bio', photoUrl: 'https://example.com/a.jpg' };
    const { page } = await show({ instructor });
    expect(page.querySelector('.instructor img')?.getAttribute('alt')).toBe('Teacher');
  });
});
