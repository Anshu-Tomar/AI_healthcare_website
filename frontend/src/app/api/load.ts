import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, RESPONSE_INIT, inject, signal } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { HomeData, Site, Workshop } from './models';

export type Problem = 'missing' | 'offline';

export interface Loaded<T> {
  data: T | null;
  problem: Problem | null;
}

const TIMEOUT = 8000;

/** Gets data before a page opens. A failure becomes a friendly page with the correct status code. */
function load<T>(url: string): Observable<Loaded<T>> {
  const response = inject(RESPONSE_INIT, { optional: true }); // only exists on the server
  return inject(HttpClient)
    .get<T>(url, { timeout: TIMEOUT })
    .pipe(
      map((data) => ({ data, problem: null })),
      catchError((error: HttpErrorResponse) => {
        const problem: Problem = error.status === 404 ? 'missing' : 'offline';
        if (response) response.status = problem === 'missing' ? 404 : 503;
        return of({ data: null, problem });
      }),
    );
}

export const loadHome: ResolveFn<Loaded<HomeData>> = () => load('/api/home');

export const loadWorkshop: ResolveFn<Loaded<Workshop>> = (route) =>
  load(`/api/workshops/${encodeURIComponent(route.paramMap.get('slug') ?? '')}`);

/** Contact email and refund rule. The admin edits them, and every page uses them. */
@Injectable({ providedIn: 'root' })
export class SiteStore {
  private readonly http = inject(HttpClient);
  readonly site = signal<Site>({ contactEmail: '', refundPolicy: '' });

  load(): Observable<unknown> {
    return this.http.get<Site>('/api/site', { timeout: TIMEOUT }).pipe(
      tap((site) => this.site.set(site)),
      catchError(() => of(null)), // the page still works without them
    );
  }
}
