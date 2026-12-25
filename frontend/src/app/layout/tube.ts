import { Component } from '@angular/core';

/** The blood in the tube turns into data: every column of dots is smaller than the one before. */
const SIZES = [14.2, 12.6, 10.9, 9.2, 7.6, 6.1, 4.8, 3.7, 2.8];
const COLUMNS = SIZES.map((r, column) => {
  const rows = column % 2 ? [48, 76, 104, 132] : [34, 62, 90, 118, 146];
  const atTheGlass = column % 2 && column < 6 ? [20, 160] : [];
  return { x: 324 + column * 25, r, rows: [...atTheGlass, ...rows] };
});

/** The one illustration: a blood sample tube. Labs use the purple cap for the HbA1c (diabetes) test.
 *  It lies on phones and stands on computers (see hero.css). */
@Component({
  selector: 'app-tube',
  template: `
    <svg
      viewBox="0 0 668 180"
      role="img"
      aria-label="Blood sample tube with an HbA1c label. The blood turns into data points."
    >
      <path fill="var(--panel)" d="M556 18H80a72 72 0 0 0 0 144h476z" />
      <path fill="var(--red)" d="M324 18H80a72 72 0 0 0 0 144h244z" />
      @for (column of columns; track column.x) {
        <g class="dots" fill="var(--red)" [style.animation-delay.ms]="$index * 70">
          @for (y of column.rows; track y) {
            <circle [attr.cx]="column.x" [attr.cy]="y" [attr.r]="column.r" />
          }
        </g>
      }
      <circle class="dots answer" cx="524" cy="90" r="9" fill="var(--yellow)" />
      <!-- Hides the half dots outside the glass -->
      <path fill="var(--ink)" d="M310 0h250v18H310zm0 162h250v18H310z" />
      <path
        fill="none"
        stroke="var(--lavender)"
        stroke-width="6"
        d="M556 18H80a72 72 0 0 0 0 144h476"
      />
      <path fill="var(--white)" d="M138 8h150v164H138z" />
      <text x="213" y="80" text-anchor="middle" fill="var(--ink)">HbA1c</text>
      <path
        fill="var(--ink)"
        d="M156 100h7v50h-7zm12 0h4v50h-4zm9 0h10v50h-10zm15 0h4v50h-4zm10 0h4v50h-4zm9 0h10v50h-10zm15 0h4v50h-4zm9 0h7v50h-7zm12 0h4v50h-4zm9 0h10v50h-10zm15 0h4v50h-4z"
      />
      <path
        fill="var(--violet)"
        d="M560 0h92a16 16 0 0 1 16 16v148a16 16 0 0 1-16 16h-92a12 12 0 0 1-12-12V12a12 12 0 0 1 12-12z"
      />
      <path stroke="var(--ink)" stroke-width="6" d="M572 36h74M572 72h74M572 108h74M572 144h74" />
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      width: 100%;
      height: auto;
    }
    text {
      font: 500 42px var(--mono);
      letter-spacing: -0.03em;
    }
    @media (prefers-reduced-motion: no-preference) {
      .dots {
        animation: arrive 0.45s ease-out backwards;
      }
      .answer {
        animation-delay: 0.9s;
      }
    }
    @keyframes arrive {
      from {
        opacity: 0;
        transform: translateX(-24px);
      }
    }
  `,
})
export class Tube {
  protected readonly columns = COLUMNS;
}
