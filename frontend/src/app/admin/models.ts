import { Fee, Site, Workshop, WorkshopStatus } from '../api/models';

/** The data of the admin API. It needs a login. */

export interface AdminWorkshop extends Omit<
  Workshop,
  'status' | 'fees' | 'seatsLeft' | 'linkPicture'
> {
  id: number;
  status: 'draft' | WorkshopStatus;
  fees: (Fee & { paymentUrl: string | null })[];
  isHidden: boolean;
  /** What visitors see now. The date and the seats can change it. */
  publicState: WorkshopStatus | 'not public';
  /** toCheck and paid together */
  seatsTaken: number;
  toCheck: number;
  notPaid: number;
  waiting: number;
}

/** Someone on the "Notify me" list */
export interface Contact {
  id: number;
  fullName: string;
  /** 10 digits */
  phone: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  createdAt: string;
}

/** Someone on the waiting list of a workshop */
export interface Waiting extends Contact {
  email: string;
  feeLabel: string;
}

export interface Registration extends Waiting {
  code: string;
  /** The secret part of the address of this person's payment screen */
  paymentToken: string;
  amount: number;
  status: 'registered' | 'payment_submitted' | 'paid';
  /** With the status "registered", this is a number that the admin did not find. */
  utr: string | null;
  utrSubmittedAt: string | null;
  paidAt: string | null;
}

export interface Settings extends Site {
  upiId: string;
  upiName: string;
}

/** The daily copy of the database */
export interface Backup {
  on: boolean;
  lastAt: string | null;
  /** Why the last try did not work */
  problem: string;
}
