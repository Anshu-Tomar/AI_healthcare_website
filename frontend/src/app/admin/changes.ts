import { inject, signal } from '@angular/core';
import { Observable, finalize } from 'rxjs';
import { Ask } from './ask';

/** Sends small changes, like "Mark as paid": one at a time, and with a message if one fails. */
export class Changes {
  private readonly ask = inject(Ask);
  readonly busy = signal(false);

  send<T>(request: Observable<T>, done: (answer: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: done,
      error: () => this.ask.failed(),
    });
  }
}
