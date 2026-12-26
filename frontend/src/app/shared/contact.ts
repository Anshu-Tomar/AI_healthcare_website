import { Validators } from '@angular/forms';
import { cleanPhone, phoneValidator } from './phone';
import { readUtm } from './utm';

/** The questions that the registration form and "Notify me" share. */
export const contactQuestions = {
  fullName: ['', [Validators.required, Validators.pattern(/\S.*\S/)]],
  phone: ['', [Validators.required, phoneValidator]],
  consent: [false, Validators.requiredTrue],
  website: [''],
};

/** The answers for the API: a clean phone number, and the ad values from the page address. */
export function contactAnswers<T extends { phone: string }>(answers: T, search: string) {
  return { ...answers, phone: cleanPhone(answers.phone), ...readUtm(search) };
}
