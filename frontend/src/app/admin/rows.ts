import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  Injector,
  TemplateRef,
  afterNextRender,
  contentChild,
  inject,
  input,
} from '@angular/core';
import { AbstractControl, FormArray } from '@angular/forms';
import { Ask } from './ask';

/** A list in the workshop form: add, move and remove rows. The page gives the fields of one row:
 *  <ng-template let-path let-number="number"> with a path like "faqs.0". */
@Component({
  selector: 'app-rows',
  imports: [NgTemplateOutlet],
  template: `
    @for (row of list().controls; track row; let i = $index, first = $first, last = $last) {
      <div class="row" role="group" [attr.aria-label]="item() + ' ' + (i + 1)">
        <div class="tools">
          <b>{{ item() }} {{ i + 1 }}</b>
          @if (!first || !last) {
            <button
              type="button"
              [attr.aria-label]="'Move up: ' + item() + ' ' + (i + 1)"
              [attr.aria-disabled]="first"
              (click)="move(i, i - 1, $event)"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 17V4M4 10l6-6 6 6" /></svg>
            </button>
            <button
              type="button"
              [attr.aria-label]="'Move down: ' + item() + ' ' + (i + 1)"
              [attr.aria-disabled]="last"
              (click)="move(i, i + 1, $event)"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v13M4 10l6 6 6-6" /></svg>
            </button>
          }
          @if (list().length > min()) {
            <button
              type="button"
              [attr.aria-label]="'Remove: ' + item() + ' ' + (i + 1)"
              (click)="remove(i)"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16" /></svg>
            </button>
          }
        </div>
        <ng-container
          [ngTemplateOutlet]="fields()"
          [ngTemplateOutletContext]="{ $implicit: name() + '.' + i, number: i + 1 }"
        />
      </div>
    }
    <button class="button second" type="button" (click)="add()">{{ addLabel() }}</button>
  `,
  styles: `
    .row {
      display: flow-root;
      margin-bottom: 0.5rem;
      border-bottom: 2px dashed var(--dash);
    }
    .button {
      margin-top: 0.5rem;
    }
    .tools {
      display: flex;
      align-items: center;
      min-height: 2.75rem;
    }
    b {
      margin-right: auto;
    }
    .tools button {
      display: grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      cursor: pointer;
    }
    .tools button:last-child {
      margin-right: -0.75rem;
    }
    .tools button:hover {
      background: #c9b8f447;
    }
    .tools button[aria-disabled='true'] {
      opacity: 0.3;
      cursor: default;
    }
    svg {
      width: 1.25rem;
      fill: none;
      stroke: var(--purple);
      stroke-width: 2.5;
    }
  `,
})
export class Rows {
  private readonly ask = inject(Ask);
  private readonly injector = inject(Injector);
  private readonly view = inject(ChangeDetectorRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly list = input.required<FormArray>();
  /** The place in the form, like "faqs" */
  readonly name = input.required<string>();
  /** One row, like "Question" */
  readonly item = input.required<string>();
  readonly addLabel = input.required<string>();
  /** Makes an empty row */
  readonly make = input.required<() => AbstractControl>();
  readonly min = input(0);
  protected readonly fields = contentChild.required(TemplateRef);

  protected add(): void {
    this.list().push(this.make()());
    this.list().markAsDirty();
    this.afterRender(() =>
      [...this.host.querySelectorAll('.row')]
        .at(-1)
        ?.querySelector<HTMLElement>('input, textarea')
        ?.focus(),
    );
  }

  protected move(from: number, to: number, event: Event): void {
    const button = event.currentTarget as HTMLElement;
    if (to < 0 || to >= this.list().length) return;
    const row = this.list().at(from);
    this.list().removeAt(from);
    this.list().insert(to, row);
    this.list().markAsDirty();
    this.afterRender(() => button.focus()); // so people can press it again
  }

  protected async remove(i: number): Promise<void> {
    const empty = !textOf(this.list().at(i).value);
    const question = {
      title: `Remove ${this.item()} ${i + 1}?`,
      text: 'It goes away from the website when you save.',
      yes: 'Remove',
      danger: true,
    };
    if (!empty && !(await this.ask.confirm(question))) return;
    this.list().removeAt(i);
    this.list().markAsDirty();
    this.afterRender(() => this.host.querySelector<HTMLElement>(':scope > .button')?.focus());
  }

  private afterRender(run: () => void): void {
    this.view.markForCheck(); // the question before "remove" is not a part of this view
    afterNextRender(run, { injector: this.injector });
  }
}

/** All text in one row. The row is one text, or a group of texts. */
function textOf(row: unknown): string {
  return (typeof row === 'string' ? row : Object.values(row as object).join('')).trim();
}
