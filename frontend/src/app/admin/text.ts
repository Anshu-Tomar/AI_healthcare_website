import { WorkshopCard } from '../api/models';
import { formatDate, formatTime } from '../shared/format';
import { Contact } from './models';

export type Time = Pick<WorkshopCard, 'date' | 'startTime' | 'durationMinutes' | 'timezone'>;

/** "Sat, 9 Jan 2027, 5:00 PM to 7:00 PM IST" */
export function when(w: Time): string {
  return formatDate(w.date) + (w.startTime ? `, ${formatTime(w)}` : '');
}

const moment = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

/** When something happened, in the time zone of the admin: "25 Dec, 4:30 PM" */
export function formatMoment(time: string): string {
  return moment.format(new Date(time)).replace(/[ap]m$/, (half) => half.toUpperCase());
}

/** The ad that brought a person: "instagram / paid / jan". Empty without an ad link. */
export function adOf(person: Contact): string {
  return [person.utmSource, person.utmMedium, person.utmCampaign].filter(Boolean).join(' / ');
}
