import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ElementRef, inject, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { applyApiError, fieldError } from './form-errors';
import { keepTyped } from './keep-typed';

/** What every form does: keep early typing, check the answers, send them once, show the errors. */
export class FormSender {
  private readonly http = inject(HttpClient);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Changes with every try, so all fields show their errors. */
  private readonly tries = signal(0);
  readonly sending = signal(false);
  readonly problem = signal('');

  constructor(readonly form: FormGroup) {
    keepTyped(form, this.host);
  }

  error(name: string): string {
    this.tries();
    return fieldError(this.form, name);
  }

  /** Calls `body` only when all answers are correct. `refused` gets the error code of the API. */
  send<T>(
    url: string,
    body: () => object,
    done: (answer: T) => void,
    refused: (code: string) => void = () => {},
  ): void {
    if (this.sending()) return;
    this.problem.set('');
    this.form.markAllAsTouched();
    this.tries.update((n) => n + 1);
    if (this.form.invalid) {
      this.host.querySelector<HTMLElement>('input.ng-invalid')?.focus();
      return;
    }
    this.sending.set(true);
    this.http.post<T>(url, body(), { timeout: 20_000 }).subscribe({
      next: done,
      error: (error: HttpErrorResponse) => {
        this.problem.set(applyApiError(this.form, error));
        this.tries.update((n) => n + 1);
        this.sending.set(false);
        refused(error.error?.detail?.code ?? '');
      },
    });
  }
}
