import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DOCUMENT,
  DestroyRef,
  WritableSignal,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Observable, Subscription } from 'rxjs';

export interface AdminData<T> {
  /** undefined until the first answer */
  readonly value: WritableSignal<T | undefined>;
  readonly problem: WritableSignal<string>;
  load(): void;
}

type Get = <A>(url: string) => Observable<A>;

/** Gets data for an admin page. It gets the newest data again when the admin comes back to this tab,
 *  for example from the UPI app. The old data stays on the page until then.
 *  Forms use "once", because the admin may be typing. */
export function adminData<T>(
  request: (get: Get) => Observable<T>,
  { onLoad = () => {}, once = false } = {},
): AdminData<T> {
  const http = inject(HttpClient);
  const document = inject(DOCUMENT);
  const value = signal<T | undefined>(undefined);
  const problem = signal('');
  const get: Get = (url) => http.get<never>(url, { timeout: 20_000 });
  let running: Subscription | undefined;

  const start = (answers: Observable<T>) => {
    running?.unsubscribe();
    running = answers.subscribe({
      next: (answer) => {
        value.set(answer);
        problem.set('');
        onLoad();
      },
      error: (e: HttpErrorResponse) =>
        problem.set(
          e.status === 404
            ? 'We could not find this. The link may be wrong.'
            : 'The newest data did not load. Check your internet.',
        ),
    });
  };
  const load = () => start(untracked(() => request(get)));
  // Also loads when the page gets another address, for example another workshop.
  effect(() => {
    const answers = request(get);
    untracked(() => {
      value.set(undefined);
      start(answers);
    });
  });

  const comeBack = () => document.visibilityState === 'visible' && load();
  if (!once) document.addEventListener('visibilitychange', comeBack);
  inject(DestroyRef).onDestroy(() => {
    document.removeEventListener('visibilitychange', comeBack);
    running?.unsubscribe();
  });
  return { value, problem, load };
}

/** "Loading...", or what went wrong and a button to try again. Nothing when the data is there. */
@Component({
  selector: 'app-loading',
  template: `
    @if (data().problem(); as problem) {
      <div class="panel" role="alert">
        <p>{{ problem }}</p>
        <button class="button light" type="button" (click)="data().load()">Try again</button>
      </div>
    } @else if (data().value() === undefined) {
      <p>Loading...</p>
    }
  `,
  styles: `
    .panel {
      margin-bottom: 1.25rem;
    }
    .button {
      margin-top: 0.75rem;
    }
  `,
})
export class Loading {
  readonly data = input.required<AdminData<unknown>>();
}
