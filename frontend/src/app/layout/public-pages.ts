import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Footer } from './footer';

/** The frame of all pages for visitors. The admin pages have their own frame. */
@Component({
  selector: 'app-public-pages',
  imports: [Footer, RouterLink, RouterOutlet],
  template: `
    <header class="wrap">
      <a routerLink="/">
        <img src="/brand/logo-light.svg" alt="AI Healthcare Workshops" width="176" height="45" />
      </a>
    </header>
    <main id="main" tabindex="-1"><router-outlet /></main>
    <app-footer />
  `,
  styles: `
    header {
      display: flex;
      align-items: center;
      height: var(--header);
    }
    img {
      width: var(--logo);
      height: auto;
    }
  `,
})
export class PublicPages {}
