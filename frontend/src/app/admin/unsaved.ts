import { DOCUMENT, Injectable, inject } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { Ask } from './ask';

/** Asks before the admin leaves a form with changes that are not saved. */
@Injectable({ providedIn: 'root' })
export class Unsaved {
  private readonly ask = inject(Ask);
  private form?: FormGroup;

  constructor() {
    // Before the tab closes, the browser asks with its own words.
    inject(DOCUMENT).defaultView?.addEventListener('beforeunload', (event) => {
      if (this.form?.dirty) event.preventDefault();
    });
  }

  watch(form: FormGroup): void {
    this.form = form;
  }

  /** The router asks this before it opens another page. */
  async canLeave(): Promise<boolean> {
    const question = {
      title: 'Leave without saving?',
      text: 'Your changes on this page are not saved.',
      yes: 'Leave',
      danger: true,
    };
    const leave = !this.form?.dirty || (await this.ask.confirm(question));
    if (leave) this.form = undefined;
    return leave;
  }
}
