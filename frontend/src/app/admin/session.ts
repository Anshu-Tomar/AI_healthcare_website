import {
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpResponse,
} from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, Subject, catchError, switchMap, take, tap, throwError } from 'rxjs';

/** Is the admin logged in? The login itself is in a cookie that this code cannot read. */
@Injectable({ providedIn: 'root' })
export class Session {
  /** "unknown" until the API answers for the first time */
  readonly state = signal<'unknown' | 'in' | 'out'>('unknown');
  private readonly logins = new Subject<void>();

  start(): void {
    this.state.set('in');
    this.logins.next();
  }

  /** Shows the login form, and waits until the admin is logged in again. */
  waitForLogin(): Observable<void> {
    this.state.set('out');
    return this.logins.pipe(take(1));
  }
}

/** A login ends after 12 hours. A request then waits for a new login and goes out a second time,
 *  so the admin never loses what they typed. */
export const askForLogin: HttpInterceptorFn = (request, next) => {
  const session = inject(Session);
  if (/\/(login|me)$/.test(request.url)) return next(request); // the login form uses these
  const send = (): Observable<HttpEvent<unknown>> =>
    next(request).pipe(
      tap({
        // The login works. It can also be a new login in another tab.
        next: (event) => event instanceof HttpResponse && session.start(),
        // Another problem: the page tells it.
        error: (e: HttpErrorResponse) =>
          e.status !== 401 && session.state.update((state) => (state === 'unknown' ? 'in' : state)),
      }),
      catchError((e: HttpErrorResponse) =>
        e.status === 401 ? session.waitForLogin().pipe(switchMap(send)) : throwError(() => e),
      ),
    );
  return send();
};
