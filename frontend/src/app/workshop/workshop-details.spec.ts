import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SiteStore } from '../api/load';
import { Workshop } from '../api/models';
import { workshop } from '../testing';
import { WorkshopDetails } from './workshop-details';

describe('WorkshopDetails', () => {
  // The test browser does not have this. The browser tests check the bar with a real one.
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );

  async function show(changes: Partial<Workshop> = {}) {
    TestBed.configureTestingModule({
      providers: [provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(SiteStore).site.set({ contactEmail: '', refundPolicy: 'Refund rule' });
    const fixture = TestBed.createComponent(WorkshopDetails);
    fixture.componentRef.setInput('workshop', { ...workshop, ...changes });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const clean = (e: Element | null) => e?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const list = (selector: string, parent: Element = page) =>
      [...parent.querySelectorAll(selector)].map(clean);
    /** { Mode: 'Live online', Seats: '20', ... } */
    const tiles = Object.fromEntries(
      [...page.querySelectorAll('app-workshop-facts dl > div')].map((tile) => [
        clean(tile.querySelector('dt')),
        list('dd', tile).join(' '),
      ]),
    );
    return {
      page,
      titles: list('h2'),
      buttons: list('.button'),
      tiles,
      text: (selector: string) => clean(page.querySelector(selector)),
    };
  }

  it('upcoming: shows all sections and "Register now"', async () => {
    const { page, titles, buttons } = await show();
    expect(titles).toEqual([
      'Workshop details',
      'What you will learn',
      'Agenda',
      'Who it is for',
      'Register',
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

  it.each<[string, string, string, Partial<Workshop>]>([
    ['Only 20 seats Hurry up!', 'Only for the first 20 people.', '20', {}],
    ['7 seats left Hurry up!', 'Only 7 seats left.', '20 7 left', { seatsLeft: 7 }],
    ['1 seat left Hurry up!', 'Only 1 seat left.', '20 1 left', { seatsLeft: 1 }],
    ['', '', '20', { status: 'full' }],
    ['', '', '', { status: 'completed' }],
  ])('says how many seats there are: "%s"', async (badge, form, tile, changes) => {
    const { text, tiles } = await show(changes);
    expect(text('app-seats-badge')).toBe(badge && `${badge} Go to the form`);
    expect(text('.seats b')).toBe(form);
    expect(tiles['Seats'] ?? '').toBe(tile);
  });

  it.each<[string, Workshop['fees']]>([
    ['₹795', [{ label: '', amount: 795 }]],
    ['Early bird ₹795', [{ label: 'Early bird', amount: 795 }]],
    ['Student ₹299 Professional ₹499', workshop.fees],
  ])('shows the fee: %s', async (expected, fees) => {
    expect((await show({ fees })).tiles['Fee']).toBe(expected);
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
