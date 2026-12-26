import { workshop } from '../testing';
import { AdminWorkshop, Registration } from './models';

/** Only for the unit tests. */
const { seatsLeft: _, linkPicture: __, ...content } = workshop;

export const adminWorkshop: AdminWorkshop = {
  ...content,
  id: 1,
  fees: [{ label: '', amount: 795, paymentUrl: null }],
  isHidden: false,
  publicState: 'upcoming',
  seatsTaken: 0,
  toCheck: 0,
  notPaid: 0,
  waiting: 0,
};

export const person = (id: number, changes: Partial<Registration> = {}): Registration => ({
  id,
  code: `AI-${1000 + id}`,
  fullName: `Person ${id}`,
  email: `person${id}@example.com`,
  phone: `98765000${String(id).padStart(2, '0')}`,
  feeLabel: '',
  amount: 795,
  status: 'registered',
  paymentToken: `token-${id}`,
  utr: null,
  utrSubmittedAt: null,
  paidAt: null,
  utmSource: '',
  utmMedium: '',
  utmCampaign: '',
  createdAt: '2026-12-25T10:00:00Z',
  ...changes,
});
