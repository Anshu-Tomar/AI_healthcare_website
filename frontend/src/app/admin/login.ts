import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Submit } from '../shared/form-parts';
import { FormSender } from '../shared/form-sender';
import { AdminField } from './admin-field';
import { must } from './rules';
import { Session } from './session';

@Component({
  selector: 'app-login',
  imports: [AdminField, ReactiveFormsModule, Submit],
  template: `
    <section class="wrap page">
      <h1 #title tabindex="-1">Log in</h1>
      <div class="card">
        <form method="dialog" [formGroup]="form" (ngSubmit)="send()" novalidate>
          <app-admin-field
            [sender]="sender"
            name="email"
            label="Email"
            type="email"
            autocomplete="username"
            [max]="254"
          />
          <app-admin-field
            [sender]="sender"
            name="password"
            label="Password"
            [type]="visible() ? 'text' : 'password'"
            autocomplete="current-password"
          />
          <div class="field">
            <label class="check">
              <input type="checkbox" (change)="visible.set(!visible())" />
              Show the password
            </label>
          </div>
          <app-submit [sender]="sender" label="Log in" />
        </form>
      </div>
    </section>
  `,
  styles: `
    .card {
      max-width: 28rem;
      margin-top: 1rem;
    }
  `,
})
export class Login {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  protected readonly visible = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', must((v) => !!v, 'Enter your email.')],
    password: ['', must((v) => !!v, 'Enter your password.')],
  });
  protected readonly sender = new FormSender(this.form);

  constructor() {
    // The form can take the place of a page, so tell people where they are now.
    afterNextRender(() => this.title().nativeElement.focus());
  }

  protected send(): void {
    this.sender.send(
      '/api/admin/login',
      () => this.form.getRawValue(),
      () => this.checkCookie(),
    );
  }

  /** The password was correct. But did the browser keep the login? */
  private checkCookie(): void {
    this.http.get('/api/admin/me').subscribe({
      next: () => this.session.start(),
      error: (e: HttpErrorResponse) => {
        this.sender.sending.set(false);
        this.sender.problem.set(
          e.status === 401
            ? 'Your browser did not keep the login. Open this page with https:// and allow cookies.'
            : 'Please try again.',
        );
      },
    });
  }
}
