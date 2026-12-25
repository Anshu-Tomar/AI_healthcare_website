import { Component } from '@angular/core';

/** The one illustration: a blood sample tube. Labs use the purple cap for the HbA1c (diabetes) test. */
@Component({
  selector: 'app-tube',
  template: `
    <svg viewBox="0 0 108 330" role="img" aria-label="Blood sample tube with an HbA1c label">
      <path fill="#fff" d="M14 56v226a40 40 0 0 0 80 0V56z" />
      <path fill="#CF1434" d="M14 118q20-7 40 0t40 0v164a40 40 0 0 1-80 0z" />
      <path fill="none" stroke="#1E1033" stroke-width="7" d="M14 56v226a40 40 0 0 0 80 0V56" />
      <path fill="#fff" stroke="#1E1033" stroke-width="5" d="M8 146h92v104H8z" />
      <text x="54" y="181" text-anchor="middle" fill="#1E1033">HbA1c</text>
      <path
        fill="#1E1033"
        d="M20 197h5v38h-5zm9 0h3v38h-3zm7 0h7v38h-7zm11 0h3v38h-3zm8 0h3v38h-3zm6 0h7v38h-7zm11 0h3v38h-3zm7 0h5v38h-5zm9 0h3v38h-3z"
      />
      <path
        fill="#6A41C6"
        d="M12 4h84a8 8 0 0 1 8 8v44a8 8 0 0 1-8 8H12a8 8 0 0 1-8-8V12a8 8 0 0 1 8-8z"
      />
      <path stroke="#1E1033" stroke-width="4" d="M24 18v32M39 18v32M54 18v32M69 18v32M84 18v32" />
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
      font: 500 25px var(--mono);
      letter-spacing: -0.03em;
    }
  `,
})
export class Tube {}
