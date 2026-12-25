import {
  actionLabel,
  formatAmount,
  formatDate,
  formatDayMonth,
  formatDuration,
  formatLowestFee,
  formatTime,
  splitHook,
} from './format';

const fees = (...amounts: number[]) => amounts.map((amount) => ({ label: String(amount), amount }));
const time = (startTime: string, durationMinutes = 120, timezone = 'Asia/Kolkata') =>
  formatTime({ startTime, durationMinutes, timezone });

describe('format', () => {
  it('writes dates with the correct weekday', () => {
    expect(formatDate('2027-01-17')).toBe('Sun, 17 Jan 2027');
    expect(formatDate('2028-02-29')).toBe('Tue, 29 Feb 2028');
    expect(formatDayMonth('2027-12-01')).toBe('1 Dec');
  });

  it('writes the time, or says that it is not decided', () => {
    expect(time('')).toBe('Time will be announced soon');
    expect(time('18:30')).toBe('6:30 PM to 8:30 PM IST');
    expect(time('00:00', 60)).toBe('12:00 AM to 1:00 AM IST');
    expect(time('11:15', 45)).toBe('11:15 AM to 12:00 PM IST');
    expect(time('23:00')).toBe('11:00 PM to 1:00 AM IST');
    expect(time('09:05', 60, 'America/New_York')).toBe('9:05 AM to 10:05 AM (America/New York)');
  });

  it('writes the length', () => {
    expect(formatDuration(120)).toBe('2 hours');
    expect(formatDuration(60)).toBe('1 hour');
    expect(formatDuration(90)).toBe('1 hour 30 minutes');
    expect(formatDuration(45)).toBe('45 minutes');
    expect(formatDuration(61)).toBe('1 hour 1 minute');
  });

  it('writes fees the Indian way', () => {
    expect(formatAmount(299)).toBe('₹299');
    expect(formatAmount(1499)).toBe('₹1,499');
    expect(formatAmount(100000)).toBe('₹1,00,000');
    expect(formatLowestFee(fees(499, 299))).toBe('from ₹299');
    expect(formatLowestFee(fees(299))).toBe('₹299');
    expect(formatLowestFee(fees(299, 299))).toBe('₹299');
    expect(formatLowestFee([])).toBe('');
  });

  it('highlights the key words at the end of the hook', () => {
    expect(splitHook('Can AI predict diabetes risk?')).toEqual({
      start: 'Can AI predict ',
      key: 'diabetes risk?',
    });
    expect(splitHook('What is AI in healthcare?')).toEqual({
      start: 'What is AI in ',
      key: 'healthcare?',
    });
    expect(splitHook(' Learn  AI ')).toEqual({ start: '', key: 'Learn AI' });
    expect(splitHook('AI')).toEqual({ start: '', key: 'AI' });
  });

  it('chooses the text of the main button', () => {
    expect(actionLabel('upcoming')).toBe('Register now');
    expect(actionLabel('full')).toBe('Join the waiting list');
    expect(actionLabel('completed')).toBe('');
  });
});
