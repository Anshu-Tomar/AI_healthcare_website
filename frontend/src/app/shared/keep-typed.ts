import { FormGroup } from '@angular/forms';

/**
 * On a slow phone, people can start typing before the app is ready. Angular would then delete
 * their answers. FormSender calls this first: it copies the answers from the page into the form.
 *
 * The form also needs method="dialog". Then an early tap on the button does nothing.
 * Without it, the browser reloads the page, and the answers and the ad values are lost.
 */
export function keepTyped(form: FormGroup, host: HTMLElement): void {
  for (const input of host.querySelectorAll<HTMLInputElement>('input[name]')) {
    if (input.type === 'radio' && !input.checked) continue;
    form.get(input.name)?.setValue(input.type === 'checkbox' ? input.checked : input.value);
  }
}
