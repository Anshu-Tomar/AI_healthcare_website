import { Component, computed, input } from '@angular/core';
import { Workshop } from '../api/models';

/** The blood turns into data points, like in the big tube of the first screen. */
const DOTS = [
  { r: 9.5, y: 0, columns: [0, 19, 38] },
  { r: 6.6, y: -10.5, columns: [9.5, 28.5] },
  { r: 4.6, y: -19.5, columns: [0, 19, 38] },
  { r: 2.8, y: -26.5, columns: [9.5, 28.5] },
].flatMap(({ columns, ...dot }) => columns.map((x) => ({ ...dot, x })));

/** The parts of the class, as sample tubes in a rack. The tubes get fuller from card to card. */
@Component({
  selector: 'app-agenda',
  template: `
    <ol [style.--medium]="columns().medium" [style.--wide]="columns().wide">
      @for (item of items(); track $index) {
        <li [style.--part]="$index / items().length">
          <svg viewBox="0 0 56 142" aria-hidden="true">
            <path fill="var(--ink)" d="M9 20h38v100H9z" />
            <path fill="var(--red)" d="M9 119v1a19 19 0 0 0 38 0v-1z" />
            <!-- The inner svg cuts the dots at the glass -->
            <svg x="9" y="20" width="38" height="100" fill="var(--red)">
              <g [attr.transform]="'translate(0 ' + level($index) + ')'">
                <g class="blood">
                  <path d="M0-5h38v110H0z" />
                  @for (dot of dots; track $index) {
                    <circle [attr.cx]="dot.x" [attr.cy]="dot.y" [attr.r]="dot.r" />
                  }
                </g>
              </g>
            </svg>
            <path
              fill="none"
              stroke="var(--lavender)"
              stroke-width="3"
              d="M9 20v100a19 19 0 0 0 38 0V20"
            />
            <path fill="var(--white)" d="M4 90h48v32H4z" />
            <text x="28" y="115.5" text-anchor="middle" fill="var(--ink)">{{ $index + 1 }}</text>
            <rect x="2" width="52" height="24" rx="5" fill="var(--violet)" />
            <path stroke="var(--ink)" stroke-width="2.6" d="M14 6v12M23.3 6v12m9.4-12v12M42 6v12" />
          </svg>
          <p>
            @if (item.time) {
              <span class="mono">{{ item.time }}</span>
            }
            {{ item.topic }}
          </p>
        </li>
      }
    </ol>
  `,
  styles: `
    ol {
      display: grid;
      gap: 0.875rem;
      margin-top: 1.75rem;
    }
    li {
      display: flex;
      align-items: center;
      gap: 1.125rem;
      padding: 0 1.25rem 0 1rem;
      border-radius: var(--radius);
      background: var(--panel);
    }
    /* The cap is above the edge of the card, as if the tube hangs in a rack */
    li > svg {
      flex: none;
      align-self: flex-start;
      width: 2.375rem;
      margin-block: -0.5rem 0.625rem;
      transform-origin: top;
    }
    text {
      font: 500 27px var(--mono);
    }
    p {
      padding-block: 0.75rem;
      font-size: 1.1875rem;
      font-weight: 800;
      line-height: 1.25;
      letter-spacing: -0.01em;
      text-wrap: balance;
    }
    .mono {
      display: block;
      color: var(--lavender);
      font-size: 1rem;
    }
    @media (min-width: 48rem) {
      ol {
        --columns: var(--medium);
        display: flex;
        flex-wrap: wrap;
        gap: 1.75rem 0.75rem;
        margin-top: 2.5rem;
      }
      li {
        flex: 1 1 calc(100% / var(--columns) - 0.75rem);
        flex-direction: column;
        align-items: flex-start;
        gap: 1.25rem;
        padding: 0 0.875rem 1.375rem;
      }
      li > svg {
        width: 4.25rem;
        margin-block: -1rem 0;
      }
      p {
        padding: 0;
        font-size: 1.125rem;
        text-wrap: pretty;
      }
    }
    /* Here the page has its full width, also next to a wide scroll bar */
    @media (min-width: 78rem) {
      ol {
        --columns: var(--wide);
      }
    }
    /* The blood rises while people scroll, first in the first tube. Browsers that cannot do this
       show it at its level. */
    @media (prefers-reduced-motion: no-preference) {
      li > svg {
        transition: rotate 0.3s;
      }
      li:hover > svg {
        rotate: 5deg;
      }
      @supports (animation-timeline: --card) {
        li {
          view-timeline: --card;
        }
        .blood {
          animation: rise 1s linear backwards; /* Firefox needs a time */
          animation-timeline: --card;
          animation-range: entry 30% cover calc(30% + 16% * var(--part));
        }
      }
    }
    @keyframes rise {
      from {
        transform: translateY(100px);
      }
    }
  `,
})
export class Agenda {
  readonly items = input.required<Workshop['agenda']>();
  protected readonly dots = DOTS;

  /** Cards in one row, on tablets and on computers. A long word needs a wider card. */
  protected readonly columns = computed(() => {
    const longWord = this.items().some((item) => /\S{14}/.test(item.topic));
    return { medium: this.inRow(longWord ? 3 : 4), wide: this.inRow(longWord ? 4 : 7) };
  });

  /** From 0 (full) to 100 (empty). The first tube has only a little, and only the last one is full. */
  protected level(index: number): number {
    const last = this.items().length - 1;
    return index === last ? 0 : 68 - (50 * index) / last;
  }

  /** As many as possible, but rows of about the same length: 4 + 3, not 6 + 1. */
  private inRow(max: number): number {
    const all = this.items().length;
    return Math.ceil(all / Math.ceil(all / max));
  }
}
