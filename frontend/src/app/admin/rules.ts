import { ValidatorFn } from '@angular/forms';

/** A rule for an answer, together with the text that people see. The API checks the rules again. */
export function must(test: (value: string) => boolean, text: string): ValidatorFn {
  return (control) => (test(String(control.value).trim()) ? null : { text });
}

export const filled = must((v) => v !== '', 'Please fill this in.');

export const link = must((v) => !v || /^https:\/\/\S+$/.test(v), 'It must start with https://');

export const wholeNumber = (max: number) =>
  must(
    (v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= max,
    `Write a number from 1 to ${max}.`,
  );
