/** The data the public API returns. All workshop text comes from here. */

export type WorkshopStatus = 'upcoming' | 'full' | 'completed';

export interface WorkshopCard {
  slug: string;
  status: WorkshopStatus;
  hook: string;
  title: string;
  summary: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, or empty when the time is not decided yet */
  startTime: string;
  timezone: string;
  durationMinutes: number;
  mode: string;
  level: string;
}

export interface Fee {
  label: string;
  /** Whole rupees */
  amount: number;
}

export interface Workshop extends WorkshopCard {
  audience: string[];
  outcomes: string[];
  agenda: { time: string; topic: string }[];
  fees: Fee[];
  seatsTotal: number;
  instructor: { name: string; bio: string; photoUrl: string | null };
  faqs: { question: string; answer: string }[];
}

export interface HomeData {
  hero: Workshop | null;
  upcoming: WorkshopCard[];
  past: WorkshopCard[];
}

export interface Site {
  contactEmail: string;
  refundPolicy: string;
}
