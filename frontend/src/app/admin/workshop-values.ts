import { AbstractControl, FormArray, FormControl, FormGroup, ValidatorFn } from '@angular/forms';
import { formatDate } from '../shared/format';
import { AdminWorkshop } from './models';
import { filled, link, must, wholeNumber } from './rules';

const text = (value = '', rule: ValidatorFn = filled) =>
  new FormControl(value, { nonNullable: true, validators: rule });
const optional = (value = '', rule?: ValidatorFn) =>
  new FormControl(value, { nonNullable: true, validators: rule });

/** One fee needs no name. With more fees, each one needs its own name. */
const feeName: ValidatorFn = (control) => {
  const fees = control.parent?.parent;
  if (!(fees instanceof FormArray) || fees.length < 2) return null;
  const clean = (value: unknown) => String(value).trim().toLowerCase();
  const name = clean(control.value);
  const same = fees.controls.filter((fee) => clean(fee.get('label')?.value) === name);
  return name && same.length === 1
    ? null
    : { text: 'With two or more fees, each fee needs its own name.' };
};

const timeZone = must((v) => {
  try {
    return !!new Intl.DateTimeFormat('en', { timeZone: v || 'no' });
  } catch {
    return false;
  }
}, 'Write it like this: Asia/Kolkata.');

const slug = must(
  (v) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v),
  'Use only small letters, numbers and single hyphens, like ai-class-march.',
);

// One new row for each list. The "Add" buttons use these too.
export const textRow = (value?: string) => text(value);
export const feeRow = (fee?: AdminWorkshop['fees'][number]) =>
  new FormGroup({
    amount: text(fee ? String(fee.amount) : '', wholeNumber(100_000)),
    label: optional(fee?.label, feeName),
    paymentUrl: optional(fee?.paymentUrl ?? '', link),
  });
export const agendaRow = (item?: AdminWorkshop['agenda'][number]) =>
  new FormGroup({ topic: text(item?.topic), time: optional(item?.time) });
export const faqRow = (faq?: AdminWorkshop['faqs'][number]) =>
  new FormGroup({ question: text(faq?.question), answer: text(faq?.answer) });

/** The form for a workshop, or an empty form. The names are the same as in the API. */
export function workshopForm(w: AdminWorkshop | null) {
  const list = <T, C extends AbstractControl>(
    items: (T | undefined)[] | undefined,
    row: (item?: T) => C,
  ) => new FormArray((items ?? []).map((item) => row(item)));
  return new FormGroup({
    status: new FormControl(w?.status ?? 'draft', { nonNullable: true }),
    date: text(w?.date),
    startTime: optional(w?.startTime),
    durationMinutes: text(String(w?.durationMinutes ?? 120), wholeNumber(1440)),
    timezone: text(w?.timezone ?? 'Asia/Kolkata', timeZone),
    fees: list(w?.fees.length ? w.fees : [undefined], feeRow),
    seatsTotal: text(w ? String(w.seatsTotal) : '', wholeNumber(10_000)),
    hook: text(w?.hook),
    title: text(w?.title),
    summary: text(w?.summary),
    mode: text(w?.mode),
    level: text(w?.level),
    outcomes: list(w?.outcomes, textRow),
    agenda: list(w?.agenda, agendaRow),
    audience: list(w?.audience, textRow),
    instructor: new FormGroup({
      name: text(w?.instructor.name),
      bio: text(w?.instructor.bio),
      photoUrl: optional(w?.instructor.photoUrl ?? '', link),
    }),
    faqs: list(w?.faqs, faqRow),
    slug: text(w?.slug, slug),
  });
}

export type WorkshopFormGroup = ReturnType<typeof workshopForm>;

/** The answers for the API */
export function workshopBody(form: WorkshopFormGroup) {
  const v = form.getRawValue();
  return {
    ...v,
    durationMinutes: Number(v.durationMinutes),
    seatsTotal: Number(v.seatsTotal),
    fees: v.fees.map((fee) => ({ ...fee, amount: Number(fee.amount) })),
  };
}

/** "How AI Predicts Risk" and 2027-01-09 -> "how-ai-predicts-risk-jan-2027" */
export function suggestSlug(title: string, date: string): string {
  const month = date && formatDate(date).split(' ').slice(2).join('-'); // "Jan-2027"
  return `${title.slice(0, 80)}-${month}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
