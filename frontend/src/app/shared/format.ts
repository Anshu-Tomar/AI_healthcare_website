import { Fee, WorkshopCard } from '../api/models';

// Dates are written by hand and not with Intl: the server and every phone must show the same text.
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parts(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const weekday = DAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return { year, month: MONTHS[month - 1], day, weekday };
}

/** 2027-01-17 -> "Sun, 17 Jan 2027" */
export function formatDate(isoDate: string): string {
  const { year, month, day, weekday } = parts(isoDate);
  return `${weekday.slice(0, 3)}, ${day} ${month.slice(0, 3)} ${year}`;
}

/** 2027-01-17 -> "17 Jan" */
export function formatDayMonth(isoDate: string): string {
  const { month, day } = parts(isoDate);
  return `${day} ${month.slice(0, 3)}`;
}

function clock(minutes: number): string {
  const inDay = minutes % 1440;
  const hour = Math.floor(inDay / 60);
  const minute = String(inDay % 60).padStart(2, '0');
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** 18:30 and 120 minutes -> "6:30 PM to 8:30 PM IST" */
export function formatTime(w: Pick<WorkshopCard, 'startTime' | 'durationMinutes' | 'timezone'>) {
  if (!w.startTime) return 'Time will be announced soon';
  const [hour, minute] = w.startTime.split(':').map(Number);
  const start = hour * 60 + minute;
  const zone = w.timezone === 'Asia/Kolkata' ? 'IST' : `(${w.timezone.replaceAll('_', ' ')})`;
  return `${clock(start)} to ${clock(start + w.durationMinutes)} ${zone}`;
}

/** 7 and "seat" -> "7 seats" */
export function formatCount(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** 90 -> "1 hour 30 minutes" */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && formatCount(hours, 'hour'), rest && formatCount(rest, 'minute')]
    .filter(Boolean)
    .join(' ');
}

/** 1499 -> "₹1,499" */
export function formatAmount(rupees: number): string {
  return `₹${rupees.toLocaleString('en-IN')}`;
}

/** One fee: "₹299". Different fees: "from ₹299". */
export function formatLowestFee(fees: Fee[]): string {
  if (!fees.length) return '';
  const amounts = fees.map((fee) => fee.amount);
  const lowest = Math.min(...amounts);
  return (lowest === Math.max(...amounts) ? '' : 'from ') + formatAmount(lowest);
}

/** Splits the key words from the end of the hook. The page puts the yellow highlighter behind them.
 *  Two words, or only the last one if the word before it is short, like "in" or "an". */
export function splitHook(hook: string): { start: string; key: string } {
  const words = hook.trim().split(/\s+/);
  const count = (words.at(-2)?.length ?? 0) > 3 ? 2 : 1;
  const start = words.slice(0, -count).join(' ');
  return { start: start && `${start} `, key: words.slice(-count).join(' ') };
}

/** Text on the main button. A past workshop has no button. */
export function actionLabel(status: WorkshopCard['status']): string {
  return { upcoming: 'Register now', full: 'Join the waiting list', completed: '' }[status];
}
