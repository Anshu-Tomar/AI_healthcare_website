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
  /** Only a number when half of the seats or fewer are free */
  seatsLeft: number | null;
  /** The address of the picture for WhatsApp and other apps. It changes when the picture changes. */
  linkPicture: string;
  instructor: { name: string; bio: string; photoUrl: string | null };
  faqs: { question: string; answer: string }[];
}

export interface HomeData {
  hero: Workshop | null;
  upcoming: WorkshopCard[];
  past: WorkshopCard[];
}

/** The answer after a registration. The token opens the payment screen. */
export interface Registered {
  registrationCode: string;
  paymentToken: string;
}

/** The payment screen of one person. It has no name, email or phone number. */
export interface Payment {
  registrationCode: string;
  workshopSlug: string;
  workshopTitle: string;
  feeLabel: string;
  amount: number;
  /** The transaction number that the person sent */
  utr: string | null;
  screen: 'pay' | 'submitted' | 'paid' | 'waiting_list' | 'closed' | 'not_ready';
  /** Only on the "pay" screen */
  upi: { id: string; name: string; link: string } | null;
  paymentUrl: string | null;
}

export interface Site {
  contactEmail: string;
  refundPolicy: string;
}
