import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ElementRef, Injector, afterNextRender, inject, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { applyApiError, fieldError } from './form-errors';
import { keepTyped } from './keep-typed';

/** What every form does: keep early typing, check the answers, send them once, show the errors. */
export class FormSender {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Changes with every try, so all fields show their errors. */
  private readonly tries = signal(0);
  readonly sending = signal(false);
  readonly problem = signal('');

  constructor(readonly form: FormGroup) {
    keepTyped(form, this.host);
  }

  /** All fields show their newest errors. */
  refresh(): void {
    this.tries.update((n) => n + 1);
  }

  error(name: string): string {
    this.tries();
    return fieldError(this.form, name);
  }

  /** Is one of these fields wrong? Only after the admin saw the error once. */
  hasError(...names: string[]): boolean {
    this.tries();
    return names.some((name) => this.form.get(name)?.invalid && this.form.get(name)?.touched);
  }

  /** Are all answers correct? If not, it shows the errors. */
  check(): boolean {
    this.problem.set('');
    this.form.markAllAsTouched();
    this.refresh();
    if (this.form.invalid) this.showFirstError();
    return this.form.valid;
  }

  /** Calls `body` only when all answers are correct. `refused` gets the error code of the API. */
  send<T>(
    url: string,
    body: () => object,
    done: (answer: T) => void,
    refused: (code: string) => void = () => {},
    method: 'POST' | 'PUT' = 'POST',
  ): void {
    if (this.sending() || !this.check()) return;
    this.sending.set(true);
    this.http.request<T>(method, url, { body: body(), timeout: 20_000 }).subscribe({
      next: done,
      error: (error: HttpErrorResponse) => {
        this.problem.set(applyApiError(this.form, error));
        this.refresh();
        this.sending.set(false);
        refused(error.error?.detail?.code ?? '');
        afterNextRender(() => this.showFirstError(), { injector: this.injector });
      },
    });
  }

  /** Moves to the first wrong answer. Long forms have parts that can be closed. */
  private showFirstError(): void {
    const field = this.host.querySelector<HTMLElement>(':is(input, textarea).ng-invalid');
    field?.closest('details')?.setAttribute('open', '');
    field?.focus();
  }
}
