import { HttpClient } from '@angular/common/http';
import { Component, DOCUMENT, ViewEncapsulation, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Ask, AskBox } from './ask';
import { Login } from './login';
import { Session } from './session';

/** The frame of all admin pages: the menu, the login, and the questions before a risky step. */
@Component({
  selector: 'app-admin',
  imports: [AskBox, Login, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <header class="wrap">
      <a routerLink="/admin/workshops">
        <img
          src="/brand/logo-light.svg"
          alt="AI Healthcare Workshops, admin"
          width="156"
          height="40"
        />
      </a>
      @if (session.state() === 'in') {
        <nav aria-label="Admin">
          @for (page of pages; track page.path) {
            <a [routerLink]="page.path" routerLinkActive="here" ariaCurrentWhenActive="page">{{
              page.name
            }}</a>
          }
        </nav>
        <button class="log-out" type="button" (click)="logOut()">Log out</button>
      }
    </header>
    <main id="main" tabindex="-1">
      @if (session.state() === 'out') {
        <app-login />
      }
      <!-- The page stays here during a new login, with everything the admin typed. -->
      <div [hidden]="session.state() === 'out'"><router-outlet /></div>
    </main>
    <app-ask />
  `,
  styleUrl: './admin.css',
  encapsulation: ViewEncapsulation.None, // these styles are for all admin pages
})
export class AdminFrame {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly ask = inject(Ask);
  protected readonly session = inject(Session);
  protected readonly pages = [
    { path: '/admin/workshops', name: 'Workshops' },
    { path: '/admin/notify', name: 'Notify me' },
    { path: '/admin/settings', name: 'Settings' },
  ];

  protected async logOut(): Promise<void> {
    // A form with changes that are not saved asks first, and the admin can stay there.
    const list = '/admin/workshops';
    await this.router.navigateByUrl(list);
    if (this.router.url !== list) return;
    this.http.post('/api/admin/logout', null).subscribe({
      // A new start of the website, so no name or phone number stays in the browser.
      next: () => this.document.location.replace('/admin'),
      error: () => this.ask.failed(),
    });
  }
}
