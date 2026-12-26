import {
  Component,
  ElementRef,
  Injectable,
  afterRenderEffect,
  inject,
  signal,
  viewChild,
} from '@angular/core';

interface Question {
  title: string;
  text: string;
  /** The text of the "yes" button. Without it, the box only tells something. */
  yes?: string;
  /** Red button, for something that cannot come back */
  danger?: boolean;
}

/** Asks the admin before a risky step, or tells what went wrong. */
@Injectable({ providedIn: 'root' })
export class Ask {
  readonly question = signal<Question | null>(null);
  private answer: (yes: boolean) => void = () => {};

  confirm(question: Question): Promise<boolean> {
    this.close(false); // only one question at a time
    this.question.set(question);
    return new Promise((resolve) => (this.answer = resolve));
  }

  /** For a change that did not work. */
  failed(): void {
    const text = 'Check your internet and try again.';
    void this.confirm({ title: 'This did not work', text });
  }

  close(yes: boolean): void {
    this.question.set(null);
    this.answer(yes);
  }
}

@Component({
  selector: 'app-ask',
  template: `
    <dialog #box class="card" aria-labelledby="ask-title" (close)="close()">
      @if (ask.question(); as q) {
        <form method="dialog">
          <h2 id="ask-title">{{ q.title }}</h2>
          <p>{{ q.text }}</p>
          <div class="buttons">
            @if (q.yes) {
              <button class="button" [class.delete]="q.danger" value="yes">{{ q.yes }}</button>
            }
            <button class="button second" value="no" autofocus>
              {{ q.yes ? 'Cancel' : 'OK' }}
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
  styles: `
    dialog {
      width: min(100% - 2rem, 28rem);
      border: 0;
    }
    dialog::backdrop {
      background: #140a24cc;
    }
    p {
      margin-block: 0.75rem 1.25rem;
      white-space: pre-line;
    }
  `,
})
export class AskBox {
  protected readonly ask = inject(Ask);
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box');

  constructor() {
    afterRenderEffect(() => {
      const box = this.box().nativeElement;
      if (this.ask.question() && !box.open) {
        box.returnValue = ''; // or the Esc key would repeat the last answer
        box.showModal();
      }
    });
  }

  protected close(): void {
    this.ask.close(this.box().nativeElement.returnValue === 'yes');
  }
}
