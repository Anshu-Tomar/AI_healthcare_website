import { DOCUMENT, Injectable, InjectionToken, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { Loaded } from '../api/load';
import { HomeData, Workshop } from '../api/models';
import { formatDate, formatDayMonth, formatLowestFee, formatTime } from '../shared/format';

/** What Google and link previews (WhatsApp, Instagram and others) show for a page. */
export interface Head {
  title: string;
  /** Under the title in Google */
  description?: string;
  /** Under the picture of a link. Apps cut long text, so it is short. */
  link?: { title: string; text: string; picture: string; pictureText: string };
}

const NAME = 'AI Healthcare Workshops';
const ABOUT = 'Live online workshops about AI in healthcare.';

/** "Sun, 17 Jan 2027, 5:00 PM to 7:00 PM IST. ₹795. Live on Zoom." */
function facts(w: Workshop): string {
  const date = formatDate(w.date);
  if (w.status === 'completed') return `${date}. This workshop is over.`;
  const when = `${date}${w.startTime ? ', ' : '. '}${formatTime(w)}.`;
  if (w.status === 'full') return `${when} Full. Join the waiting list.`;
  return [when, ...[formatLowestFee(w.fees), w.mode].filter(Boolean).map((s) => `${s}.`)].join(' ');
}

const link = (w: Workshop) => ({
  title: w.title,
  text: facts(w),
  picture: w.linkPicture,
  pictureText: w.hook,
});

export function homeHead({ hero }: HomeData): Head {
  if (!hero) return { title: NAME, description: `${ABOUT} Next workshop coming soon.` };
  return {
    title: `${NAME}: ${hero.title}`,
    description: `${ABOUT} Next workshop: ${facts(hero)}`,
    link: link(hero),
  };
}

export function workshopHead(w: Workshop): Head {
  const day = `${formatDayMonth(w.date)} ${w.date.slice(0, 4)}`;
  return {
    title: `${w.title}, ${day} | ${NAME}`,
    description: `${facts(w)} ${w.summary}`,
    link: link(w),
  };
}

/** The first part of every address, for example "https://www.example.com". */
export const SITE_ORIGIN = new InjectionToken('site origin', {
  factory: () => inject(DOCUMENT).location.origin,
});

/**
 * Writes the title, the description and the link preview when a page opens.
 * A page with data has "head" in app.routes.ts. The other pages have a title and a description there.
 */
@Injectable({ providedIn: 'root' })
export class PageHead extends TitleStrategy {
  private readonly document = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly origin = inject(SITE_ORIGIN);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    let route = snapshot.root;
    while (route.firstChild) route = route.firstChild;
    const { head, result, description } = route.data as {
      head?: (data: unknown) => Head;
      result?: Loaded<unknown>;
      description?: string;
    };
    const failed = result?.problem === 'missing' ? 'Page not found' : NAME;
    const page: Head =
      head && result?.data
        ? head(result.data)
        : { title: this.buildTitle(snapshot) ?? failed, description };
    const path = snapshot.url.split(/[?#]/)[0];
    // Only pages with a description are for search engines. A payment address is secret.
    this.write(page, page.description ? this.origin + path : '');
    if (path === '/') this.tellGoogleOurName();
  }

  private write({ title, description = '', link }: Head, address: string): void {
    this.title.setTitle(title);
    this.setTag('name', 'description', description);
    this.setTag('property', 'og:site_name', NAME);
    this.setTag('property', 'og:type', 'website');
    this.setTag('property', 'og:url', address);
    this.setTag('property', 'og:title', link?.title ?? title);
    this.setTag('property', 'og:description', link?.text ?? (description || ABOUT));
    this.setTag('property', 'og:image', this.origin + (link?.picture ?? '/api/link-picture.png'));
    this.setTag('property', 'og:image:width', '1200');
    this.setTag('property', 'og:image:height', '630');
    this.setTag('property', 'og:image:alt', link?.pictureText ?? NAME);
    this.setTag('name', 'twitter:card', 'summary_large_image');

    // One page can have many addresses, for example with "?utm_source=...". Google shows only this one.
    // Phones also use it when a visitor shares the page.
    let canonical = this.document.head.querySelector<HTMLLinkElement>('link[rel=canonical]');
    if (!address) return canonical?.remove();
    if (!canonical) {
      canonical = this.document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      this.document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', address);
  }

  private setTag(kind: 'name' | 'property', name: string, content: string): void {
    if (content) this.meta.updateTag({ [kind]: name, content });
    else this.meta.removeTag(`${kind}="${name}"`);
  }

  /** https://developers.google.com/search/docs/appearance/site-names */
  private tellGoogleOurName(): void {
    if (this.document.getElementById('site-name')) return;
    const script = this.document.createElement('script');
    script.id = 'site-name';
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: NAME,
      url: `${this.origin}/`,
    });
    this.document.head.appendChild(script);
  }
}
