import { Component, computed, input } from '@angular/core';

/** The seats of a workshop as cells in a sample tube: full = paid, ring = the admin must check the
 *  payment, small dot = free. The text next to it says the same. */
@Component({
  selector: 'app-seats',
  template: `
    <div class="tube" aria-hidden="true" [style.--columns]="columns()">
      @for (cell of cells(); track $index) {
        <i [class]="cell"></i>
      }
    </div>
    <p>
      <b>{{ paid() + toCheck() }} of {{ total() }}</b> seats taken
    </p>
    @if (paid() || toCheck()) {
      <p class="key">
        @if (paid()) {
          <span><i class="paid"></i> {{ paid() }} paid</span>
        }
        @if (toCheck()) {
          <span><i class="check"></i> {{ toCheck() }} to check</span>
        }
      </p>
    }
  `,
  styles: `
    .tube {
      position: relative;
      display: grid;
      grid-template-columns: repeat(var(--columns), minmax(0, 1rem));
      gap: 3px;
      width: fit-content;
      max-width: calc(100% - 1rem);
      margin-bottom: 0.5rem;
      padding: 0.375rem 0.5rem 0.375rem 0.75rem;
      border: 2px solid var(--accent);
      border-right: 0;
      border-radius: 9rem 0 0 9rem;
    }
    .tube::after {
      content: '';
      position: absolute;
      inset: -6px -0.875rem -6px auto;
      width: 0.875rem;
      border-radius: 4px;
      background: var(--violet);
    }
    i {
      display: block;
      aspect-ratio: 1;
      border-radius: 50%;
    }
    .paid {
      background: var(--red);
    }
    .check {
      border: 3px solid var(--red);
    }
    .free {
      transform: scale(0.35);
      background: var(--accent);
    }
    .key {
      display: flex;
      flex-wrap: wrap;
      column-gap: 1rem;
    }
    .key span {
      display: flex;
      align-items: center;
      gap: 0.375rem;
    }
    .key i {
      width: 0.875rem;
    }
  `,
})
export class Seats {
  readonly total = input.required<number>();
  readonly paid = input.required<number>();
  readonly toCheck = input.required<number>();

  /** One cell for each seat. A very big class gets 100 cells. */
  protected readonly cells = computed(() => {
    const count = Math.min(this.total(), 100);
    const cellsFor = (people: number) => Math.ceil((people * count) / this.total());
    const paid = Math.min(count, cellsFor(this.paid()));
    const check = Math.min(count - paid, cellsFor(this.toCheck()));
    return [
      ...Array<string>(paid).fill('paid'),
      ...Array<string>(check).fill('check'),
      ...Array<string>(count - paid - check).fill('free'),
    ];
  });
  protected readonly columns = computed(() => {
    const count = this.cells().length;
    return Math.ceil(count / Math.ceil(count / 25)); // up to 25 in one line
  });
}
