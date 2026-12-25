import { FormGroup } from '@angular/forms';

/**
 * On a slow phone, people can start typing before the app is ready. Angular would then delete
 * their text. Call this in the constructor of a form component: it copies the text into the form.
 *
 * The form also needs method="dialog". Then an early tap on the button does nothing.
 * Without it, the browser reloads the page, and the text and the ad values are lost.
 */
export function keepTyped(form: FormGroup, host: HTMLElement): void {
  for (const input of host.querySelectorAll<HTMLInputElement>('input[formcontrolname]')) {
    const value = input.type === 'checkbox' ? input.checked : input.value;
    form.get(input.getAttribute('formcontrolname') ?? '')?.setValue(value);
  }
}
