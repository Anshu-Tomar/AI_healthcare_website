import { formatAmount } from '../shared/format';
import { AdminWorkshop, Contact, Registration } from './models';
import { Time, when } from './text';

/** A link that opens the WhatsApp chat with a text in it. Nothing is sent: the admin reads the text,
 *  can change it, and presses "send" in WhatsApp. */
export function chat(person: Contact, text: string): string {
  const message = `Hello ${person.fullName.trim()},\n${text}`;
  return `https://wa.me/91${person.phone}?text=${encodeURIComponent(message)}`;
}

export function registrationText(w: AdminWorkshop, p: Registration, site: string): string {
  const seat = `${w.title}\n${when(w)}\nYour code: ${p.code}`;
  if (p.status === 'paid')
    return `We checked your payment. Your seat is confirmed.\n\n${seat}\n\nI will send you the link for the class here.`;
  if (p.status === 'payment_submitted' || w.publicState !== 'upcoming')
    return `This is about your registration.\n\n${seat}\n\n`;
  const pay = p.utr
    ? `I could not find your payment with the number ${p.utr}. Please check the number and send it again here:`
    : `You are registered, but your seat is not confirmed yet. Please pay ${formatAmount(p.amount)} here:`;
  return `${pay}\n${site}/payment/${p.paymentToken}\n\n${seat}`;
}

/** For the waiting list and for the "Notify me" list */
export function invitation(
  w: Time & { title: string; slug: string },
  news: string,
  site: string,
): string {
  return `${news}\n\n${w.title}\n${when(w)}\n\nRegister here: ${site}/workshops/${w.slug}`;
}
