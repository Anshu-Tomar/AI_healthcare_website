import { AbstractControl, ValidationErrors } from '@angular/forms';

/** "+91 98765 43210" -> "9876543210". Null if it is not an Indian mobile number.
 *  Same rule as clean_phone in backend/app/schemas.py. */
export function cleanPhone(value: string): string | null {
  const digits = value.replace(/[\s\-()]/g, '').replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, '');
  return /^[6-9][0-9]{9}$/.test(digits) ? digits : null;
}

export function phoneValidator(control: AbstractControl<string>): ValidationErrors | null {
  return !control.value || cleanPhone(control.value) ? null : { phone: true };
}
