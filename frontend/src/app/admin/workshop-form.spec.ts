import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { open } from '../testing';
import { Ask } from './ask';
import { AdminWorkshop } from './models';
import { adminWorkshop } from './testing';
import { WorkshopForm } from './workshop-form';
import { suggestSlug } from './workshop-values';

const url = '/api/admin/workshops';
/** What the form sends when nothing changed */
const { id, isHidden, publicState, seatsTaken, toCheck, notPaid, waiting, ...content } =
  adminWorkshop;
const body = {
  ...content,
  fees: [{ label: '', amount: 795, paymentUrl: '' }],
  instructor: { ...content.instructor, photoUrl: '' },
};

const edit = (changes: Partial<AdminWorkshop> = {}) =>
  open(WorkshopForm, { workshop: { ...adminWorkshop, ...changes } });

describe('WorkshopForm', () => {
  it('changes only what the admin changed', async () => {
    const { answer, fill, press, texts } = await edit();
    await fill({
      date: '2027-02-20',
      startTime: '17:00',
      'fees.0.amount': '900',
      'agenda.0.topic': 'New topic',
    });
    expect(texts('app-save-bar [role=status]')).toEqual(['Not saved yet']);
    await press('Save');
    const sent = await answer(`${url}/1`, { ...adminWorkshop, title: 'From the API' });
    expect(sent).toEqual({
      ...body,
      date: '2027-02-20',
      startTime: '17:00',
      fees: [{ label: '', amount: 900, paymentUrl: '' }],
      agenda: [{ ...body.agenda[0], topic: 'New topic' }],
    });
    expect(texts('h1')).toEqual(['From the API']);
    expect(texts('app-save-bar [role=status]')).toEqual(['Saved. The website shows it now.']);
  });

  it('a closed part shows what the workshop has now', async () => {
    const { fill, texts } = await edit({ startTime: '17:00', faqs: [] });
    const now = () => texts('.now');
    expect(now()).toEqual([
      'Open: People can register and pay.',
      'Sun, 17 Jan 2027, 5:00 PM to 7:00 PM IST',
      '₹795, 20 seats',
      'Can AI predict risk?',
      '1 point',
      '1 topic',
      '1 group',
      'Teacher',
      'Empty: the website does not show it.',
      '/workshops/demo',
    ]);
    await fill({ status: 'draft', seatsTotal: '1', 'fees.0.label': 'Student' });
    expect(now()[0]).toBe('Draft: Only you can see it.');
    expect(now()[2]).toBe('Student ₹795, 1 seat');
  });

  it('opens and names the part with a wrong answer, until it is correct', async () => {
    const { api, field, fill, page, press, texts } = await edit();
    await fill({ 'agenda.0.topic': ' ' });
    await press('Save');
    api.expectNone(`${url}/1`);
    expect(texts('.now.error')).toEqual(['Please check this part.']);
    expect(document.activeElement).toBe(field('[id="agenda.0.topic"]'));
    expect(page.querySelectorAll('details[open]').length).toBe(1);
    await fill({ 'agenda.0.topic': 'Better' });
    expect(texts('.now.error')).toEqual([]);
  });

  it('shows an error of the API at its field', async () => {
    const { answer, press, texts } = await edit();
    await press('Save');
    const message = 'Another workshop already has this web address.';
    const detail = { code: 'slug_used', message, errors: [{ field: 'slug', message }] };
    await answer(`${url}/1`, { detail }, 409);
    expect(texts('[id=slug-error]')).toEqual([message]);
    expect(texts('app-save-bar [role=alert]')).toEqual([message]);
  });

  it('two fees need two different names', async () => {
    const { answer, fill, press, texts } = await edit();
    const errors = () => texts('[id$="label-error"]').filter(Boolean).length;
    await press('Add another fee');
    await fill({ 'fees.1.amount': '495' });
    await press('Save');
    expect(errors()).toBe(2);
    await fill({ 'fees.0.label': 'Student', 'fees.1.label': 'student ' });
    expect(errors()).toBe(2);
    await fill({ 'fees.1.label': 'Professional' });
    expect(errors()).toBe(0); // also at the first fee, which did not change
    await press('Save');
    expect((await answer(`${url}/1`, adminWorkshop)).fees).toEqual([
      { label: 'Student', amount: 795, paymentUrl: '' },
      { label: 'Professional', amount: 495, paymentUrl: '' },
    ]);
  });

  it('adds, moves and removes rows', async () => {
    const { answer, page, fill, press, tap } = await edit();
    const confirm = vi.spyOn(TestBed.inject(Ask), 'confirm');
    await press('Add a topic');
    await fill({ 'agenda.1.topic': 'Second' });
    await press('Add a topic');
    await tap('[aria-label="Move up: Topic 2"]');
    await tap('[aria-label="Remove: Topic 3"]'); // empty, so no question
    expect(confirm).not.toHaveBeenCalled();

    confirm.mockResolvedValue(false);
    await tap('[aria-label="Remove: Point 1"]');
    expect(page.querySelector('[id="outcomes.0"]')).toBeTruthy();
    confirm.mockResolvedValue(true);
    await tap('[aria-label="Remove: Point 1"]');
    await press('Save');
    const sent = await answer(`${url}/1`, adminWorkshop);
    expect(sent.agenda).toEqual([{ topic: 'Second', time: '' }, body.agenda[0]]);
    expect(sent.outcomes).toEqual([]);
  });

  it('shows the time fields only when a topic has a time, or after a tap', async () => {
    const { field, press } = await edit({ agenda: [{ time: '', topic: 'Intro' }] });
    expect(field('[id="agenda.0.time"]')).toBeNull();
    await press('Write a time for the topics');
    expect(field('[id="agenda.0.time"]')).toBeTruthy();
  });

  it('a new workshop: suggests the web address, and saves it as a new one only once', async () => {
    const { answer, api, fill, press, texts } = await open(WorkshopForm, { workshop: null });
    await press('Save');
    api.expectNone(url);
    expect(texts('.now.error').length).toBe(5); // date, fee, first screen, instructor, address
    await fill({
      date: '2027-03-06',
      'fees.0.amount': '795',
      seatsTotal: '20',
      hook: 'Can AI read an X-ray?',
      title: 'AI & X-rays: a first look',
      summary: 'Short text',
      mode: 'Live on Zoom',
      level: 'No coding needed',
      'instructor.name': 'Teacher',
      'instructor.bio': 'Bio',
    });
    await press('Save');
    const saved = { ...adminWorkshop, id: 7, status: 'draft', publicState: 'not public' };
    const sent = await answer(url, saved, 201);
    expect(sent).toMatchObject({
      slug: 'ai-x-rays-a-first-look-mar-2027',
      status: 'draft',
      timezone: 'Asia/Kolkata',
      agenda: [],
    });
    expect(TestBed.inject(Location).path()).toBe('/admin/workshops/7');
    expect(texts('app-save-bar [role=status]')).toEqual(['Saved. Only you can see this draft.']);
    expect(texts('app-save-bar .open')).toEqual([]);

    await fill({ title: 'Better title' });
    await press('Save');
    expect((await answer(`${url}/7`, saved)).title).toBe('Better title');
  });

  it('changes the web address of a draft only', async () => {
    const draft = { slug: 'demo-copy', status: 'draft' } as const;
    const { answer, field, fill, press } = await edit(draft);
    await press('Save');
    await answer(`${url}/1`, { ...adminWorkshop, ...draft });
    await fill({ date: '2027-03-06' });
    expect(field('#slug').value).toBe('demo-title-mar-2027');
    await fill({ status: 'upcoming' });
    await press('Save');
    await answer(`${url}/1`, { ...adminWorkshop, slug: 'demo-title-mar-2027' });
    await fill({ date: '2027-04-03', title: 'Another title' }); // the link is already in an ad
    expect(field('#slug').value).toBe('demo-title-mar-2027');
  });

  it('keeps a web address that the admin wrote, and the address of an old workshop', async () => {
    const copy = await edit({ slug: 'demo-copy', status: 'draft' });
    await copy.fill({ date: '2027-03-06' });
    expect(copy.field('#slug').value).toBe('demo-title-mar-2027');
    await copy.fill({ slug: 'my-link' });
    await copy.press('Save');
    await copy.answer(`${url}/1`, { ...adminWorkshop, slug: 'my-link', status: 'draft' });
    await copy.fill({ title: 'Another title' });
    expect(copy.field('#slug').value).toBe('my-link');
    TestBed.resetTestingModule();
    const old = await edit();
    await old.fill({ title: 'Another title', date: '2027-03-06' });
    expect(old.field('#slug').value).toBe('demo');
  });

  it('warns when the date is over', async () => {
    const { fill, texts } = await edit();
    const warnings = () => texts('.pair + .error').length;
    expect(warnings()).toBe(0);
    await fill({ date: '2020-01-01' });
    expect(warnings()).toBe(1);
  });

  it('the preview shows the answers before they are saved', async () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    ); // not in jsdom
    const { api, fill, page, press, texts } = await edit({ status: 'draft' });
    await fill({ hook: 'A new headline' });
    await press('Preview');
    expect(texts('app-workshop-details h1')).toEqual(['A new headline']);
    expect(page.querySelector('[inert] > app-workshop-details')).toBeTruthy();
    expect(page.querySelector('form.page')!.hasAttribute('hidden')).toBe(true);
    await press('Back to the form');
    expect(page.querySelector('app-workshop-details')).toBeNull();
    api.verify(); // nothing went to the API
  });
});

it.each([
  ['How AI Predicts Risk', '2027-01-09', 'how-ai-predicts-risk-jan-2027'],
  ['  AI: "X-rays" & more!  ', '2027-12-31', 'ai-x-rays-more-dec-2027'],
  ['Only a title', '', 'only-a-title'],
  ['', '2027-01-09', 'jan-2027'],
  ['एआई', '2027-01-09', 'jan-2027'],
  ['a'.repeat(200), '2027-01-09', 'a'.repeat(80) + '-jan-2027'],
])('suggests a web address for "%s"', (title, date, slug) => {
  expect(suggestSlug(title, date)).toBe(slug);
});
