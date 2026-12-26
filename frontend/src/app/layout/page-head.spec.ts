import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Routes, TitleStrategy, provideRouter } from '@angular/router';
import { HomeData } from '../api/models';
import { workshop } from '../testing';
import { PageHead, SITE_ORIGIN, homeHead, workshopHead } from './page-head';

describe('texts for Google and link previews', () => {
  const home = (hero: HomeData['hero']) => homeHead({ hero, upcoming: [], past: [] });
  const zoom = {
    ...workshop,
    startTime: '17:00',
    mode: 'Live on Zoom',
    fees: [{ label: '', amount: 795 }],
  };

  it('a workshop', () => {
    const { title, description, link } = workshopHead(zoom);
    expect(title).toBe('Demo title, 17 Jan 2027 | AI Healthcare Workshops');
    expect(link).toEqual({
      title: 'Demo title',
      text: 'Sun, 17 Jan 2027, 5:00 PM to 7:00 PM IST. ₹795. Live on Zoom.',
      picture: '/api/workshops/demo/link-picture.png?v=1',
      pictureText: 'Can AI predict risk?',
    });
    expect(description).toBe(`${link!.text} Demo summary`);
    expect(link!.text.length).toBeLessThanOrEqual(80); // WhatsApp cuts longer texts
  });

  it.each([
    [{}, 'Sun, 17 Jan 2027. Time will be announced soon. from ₹299. Live online.'],
    [
      { status: 'full', startTime: '17:00' },
      'Sun, 17 Jan 2027, 5:00 PM to 7:00 PM IST. Full. Join the waiting list.',
    ],
    [{ status: 'completed' }, 'Sun, 17 Jan 2027. This workshop is over.'],
  ] as const)('%o', (changes, text) => {
    expect(workshopHead({ ...workshop, ...changes }).link!.text).toBe(text);
  });

  it('the home page shows the next workshop', () => {
    const { title, description, link } = home(zoom);
    expect(title).toBe('AI Healthcare Workshops: Demo title');
    expect(description).toBe(
      'Live online workshops about AI in healthcare. Next workshop: ' +
        'Sun, 17 Jan 2027, 5:00 PM to 7:00 PM IST. ₹795. Live on Zoom.',
    );
    expect(link).toEqual(workshopHead(zoom).link);
  });

  it('the home page without a workshop', () => {
    expect(home(null)).toEqual({
      title: 'AI Healthcare Workshops',
      description: 'Live online workshops about AI in healthcare. Next workshop coming soon.',
    });
  });
});

@Component({ template: '' })
class Page {}

describe('PageHead', () => {
  const site = 'https://www.example.com';
  const hero = { data: { hero: workshop, upcoming: [], past: [] }, problem: null };
  const routes: Routes = [
    { path: '', pathMatch: 'full', component: Page, data: { head: homeHead, result: hero } },
    {
      path: 'workshops/none',
      component: Page,
      data: { head: workshopHead, result: { data: null, problem: 'missing' } },
    },
    { path: 'payment/:token', component: Page, title: 'Your payment' },
    { path: 'privacy', component: Page, title: 'Privacy', data: { description: 'What we save.' } },
  ];

  async function open(address: string) {
    await TestBed.inject(Router).navigateByUrl(address);
    const content = (name: string) =>
      document.head
        .querySelector(`meta[name="${name}"], meta[property="${name}"]`)
        ?.getAttribute('content');
    return {
      title: document.title,
      canonical: document.head.querySelector('link[rel=canonical]')?.getAttribute('href'),
      url: content('og:url'),
      description: content('description'),
      link: [content('og:title'), content('og:description'), content('og:image')],
    };
  }

  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: TitleStrategy, useExisting: PageHead },
        { provide: SITE_ORIGIN, useValue: site },
      ],
    }),
  );

  it('knows one address for each page, without the ad and the place on the page', async () => {
    const page = await open('/?utm_source=instagram#register');
    expect([page.canonical, page.url]).toEqual([`${site}/`, `${site}/`]);
    expect(page.link).toEqual([
      'Demo title',
      'Sun, 17 Jan 2027. Time will be announced soon. from ₹299. Live online.',
      `${site}/api/workshops/demo/link-picture.png?v=1`,
    ]);
    expect(JSON.parse(document.getElementById('site-name')!.textContent!)).toMatchObject({
      name: 'AI Healthcare Workshops',
      url: `${site}/`,
    });
  });

  it('changes everything when the next page opens', async () => {
    await open('/');
    expect(await open('/privacy')).toEqual({
      title: 'Privacy',
      canonical: `${site}/privacy`,
      url: `${site}/privacy`,
      description: 'What we save.',
      link: ['Privacy', 'What we save.', `${site}/api/link-picture.png`],
    });
  });

  it('never writes the secret address of a payment', async () => {
    await open('/privacy');
    const page = await open('/payment/secret-token');
    expect(page.title).toBe('Your payment');
    expect([page.canonical, page.url, page.description]).toEqual([undefined, undefined, undefined]);
    expect(document.head.innerHTML).not.toContain('secret-token');
  });

  it('a workshop that does not exist', async () => {
    const page = await open('/workshops/none');
    expect([page.title, page.canonical]).toEqual(['Page not found', undefined]);
  });
});
