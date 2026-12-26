import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormGroup } from '@angular/forms';

const MESSAGES: Record<string, Record<string, string>> = {
  fullName: { required: 'Enter your full name.', pattern: 'Enter your full name.' },
  phone: {
    required: 'Enter your WhatsApp number.',
    phone: 'Enter a 10-digit Indian mobile number.',
  },
  consent: { required: 'Please tick this box, so we can message you.' },
  email: { required: 'Enter your email.', pattern: 'Enter a full email, like name@example.com.' },
  feeLabel: { required: 'Choose one.' },
  registrationCode: {
    required: 'Enter your registration code.',
    pattern: 'Enter the number after AI-. It looks like 1042.',
  },
  utr: {
    required: 'Enter the 12-digit number.',
    pattern: 'This number must have 12 digits. Please check it.',
  },
};

/** The text under a field. Empty until the person has left the field or tried to send the form. */
export function fieldError(form: FormGroup, name: string): string {
  const control: AbstractControl | null = form.get(name);
  if (!control?.errors || !control.touched) return '';
  const [code, value] = Object.entries(control.errors)[0];
  // "text": the API or the rule already wrote the message.
  return code === 'text' ? value : (MESSAGES[name]?.[code] ?? 'Please check this.');
}

/** Puts the API's field errors on the form, and returns one message for the top of the form. */
export function applyApiError(form: FormGroup, error: HttpErrorResponse): string {
  const detail = error.error?.detail;
  for (const { field, message } of detail?.errors ?? []) {
    form.get(field)?.setErrors({ text: message });
  }
  if (typeof detail === 'string') return detail;
  return detail?.message ?? 'We could not send the form. Check your internet and try again.';
}
