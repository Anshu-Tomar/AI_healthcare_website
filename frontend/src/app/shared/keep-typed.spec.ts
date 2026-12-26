import { FormControl, FormGroup } from '@angular/forms';
import { keepTyped } from './keep-typed';

it('keeps the answers that people typed before the app was ready', () => {
  const page = document.createElement('form');
  page.innerHTML = `
    <input name="fullName">
    <input name="consent" type="checkbox">
    <input name="feeLabel" type="radio" value="Student">
    <input name="feeLabel" type="radio" value="Professional">
    <input name="other">`;
  const form = new FormGroup({
    fullName: new FormControl(''),
    consent: new FormControl(false),
    feeLabel: new FormControl(''),
  });
  keepTyped(form, page);
  expect(form.value).toEqual({ fullName: '', consent: false, feeLabel: '' });

  const [name, consent, student] = page.querySelectorAll('input');
  name.value = 'Asha Rao';
  consent.checked = true;
  student.checked = true;
  keepTyped(form, page);
  expect(form.value).toEqual({ fullName: 'Asha Rao', consent: true, feeLabel: 'Student' });
});
