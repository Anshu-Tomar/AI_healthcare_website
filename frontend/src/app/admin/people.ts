import { HttpClient } from '@angular/common/http';
import { Component, DOCUMENT, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { formatAmount } from '../shared/format';
import { cleanPhone } from '../shared/phone';
import { Ads } from './ads';
import { Ask } from './ask';
import { Changes } from './changes';
import { chat, invitation, registrationText } from './chat';
import { Loading, adminData } from './data';
import { AdminWorkshop, Contact, Registration, Waiting } from './models';
import { Person } from './person';
import { Seats } from './seats';
import { formatMoment, when } from './text';

type Status = Registration['status'];

const DAY = 24 * 60 * 60 * 1000;

/** /admin/workshops/:id/people: check payments, confirm seats, waiting list, ads. */
@Component({
  selector: 'app-people',
  imports: [Ads, Loading, Person, RouterLink, Seats],
  templateUrl: './people.html',
  styleUrl: './people.css',
})
export class People {
  private readonly http = inject(HttpClient);
  private readonly ask = inject(Ask);
  private readonly changes = new Changes();
  private readonly site = inject(DOCUMENT).location.origin;
  readonly id = input.required<string>();

  protected readonly data = adminData(
    (get) => {
      const url = `/api/admin/workshops/${this.id()}`;
      return forkJoin({
        workshop: get<AdminWorkshop>(url),
        people: get<Registration[]>(`${url}/registrations`),
        waiting: get<Waiting[]>(`${url}/waitlist`),
      });
    },
    { onLoad: () => this.places.set(new Map()) },
  );
  /** A person who changed stays in the old group until the list loads again. If the card jumped away
   *  after "Mark as paid", the admin would forget to write to the person. */
  private readonly places = signal(new Map<number, Status>());

  protected readonly find = signal('');
  protected readonly groups = computed(() => {
    const people = this.found(this.data.value()?.people);
    const inGroup = (status: Status) =>
      people.filter((p) => (this.places().get(p.id) ?? p.status) === status);
    const time = (p: Registration) => p.utrSubmittedAt ?? '';
    const groups = [
      {
        status: 'payment_submitted' as const,
        title: 'Payments to check',
        // The person who waits the longest is first.
        people: inGroup('payment_submitted').sort((a, b) => time(a).localeCompare(time(b))),
      },
      {
        status: 'registered' as const,
        title: 'Not paid yet',
        people: inGroup('registered').reverse(),
      },
      { status: 'paid' as const, title: 'Paid', people: inGroup('paid').reverse() },
    ];
    return this.find() ? groups.filter((group) => group.people.length) : groups;
  });
  protected readonly waiting = computed(() => this.found(this.data.value()?.waiting));
  protected readonly toCheck = computed(() => this.count('payment_submitted'));
  protected readonly tooMany = computed(() => {
    const seats = this.data.value()?.workshop.seatsTotal ?? 0;
    return Math.max(0, this.count('paid') + this.toCheck() - seats);
  });

  protected readonly when = when;
  protected readonly amount = formatAmount;

  protected count(status: Status): number {
    return this.data.value()?.people.filter((p) => p.status === status).length ?? 0;
  }

  /** Search in the name, email, code, phone number and UTR. */
  private found<P extends Waiting & Partial<Registration>>(people: P[] = []): P[] {
    const text = this.find().trim().toLowerCase();
    const number = text.replace(/\s/g, ''); // "4268 7135" finds 42687135
    return people.filter(
      (p) =>
        p.fullName.toLowerCase().includes(text) ||
        p.phone === cleanPhone(text) || // "+91 98765 43210", copied from WhatsApp
        [p.email, p.code, p.phone, p.utr].some((data) => data?.toLowerCase().includes(number)),
    );
  }

  protected story(p: Registration): string {
    if (p.paidAt) return `marked as paid ${formatMoment(p.paidAt)}`;
    const sent = p.status === 'payment_submitted' && p.utrSubmittedAt;
    return sent ? `number sent ${formatMoment(sent)}` : '';
  }

  protected isLate(p: Registration): boolean {
    const sent = p.status === 'payment_submitted' && p.utrSubmittedAt;
    return !!sent && Date.now() - Date.parse(sent) > DAY;
  }

  /** What the admin should do next, after a change on this page */
  protected news(p: Registration): string {
    if (!this.places().has(p.id)) return '';
    return {
      paid: 'Paid. Now confirm the seat on WhatsApp.',
      registered: 'Not paid. The seat is free again. Please write to this person.',
      payment_submitted: 'Back to "Payments to check".',
    }[p.status];
  }

  protected chat(p: Registration): string {
    return chat(p, registrationText(this.data.value()!.workshop, p, this.site));
  }

  protected chatWaiting(p: Waiting): string {
    const w = this.data.value()!.workshop;
    return chat(
      p,
      w.publicState === 'upcoming'
        ? invitation(w, 'A seat is free again.', this.site)
        : `You are on the waiting list.\n\n${w.title}\n${when(w)}\n\n`,
    );
  }

  protected async markPaid(p: Registration): Promise<void> {
    const seats = this.data.value()!.workshop.seatsTotal;
    const taken = this.count('paid') + this.toCheck();
    const question = {
      title: `All ${seats} seats are taken`,
      text: `If you mark ${p.fullName} as paid, you have ${taken + 1} people.`,
      yes: 'Mark as paid',
    };
    // A person with the status "payment submitted" already has a seat.
    if (p.status === 'registered' && taken >= seats && !(await this.ask.confirm(question))) return;
    this.setStatus(p, 'paid');
  }

  protected async notFound(p: Registration): Promise<void> {
    const question = {
      title: 'Payment not found?',
      text: `The seat of ${p.fullName} is free again, and they can send a new number. Please write to them on WhatsApp too.`,
      yes: 'Not found',
    };
    if (await this.ask.confirm(question)) this.setStatus(p, 'registered');
  }

  protected undoPaid(p: Registration): void {
    this.setStatus(p, p.utr ? 'payment_submitted' : 'registered');
  }

  private setStatus(p: Registration, status: Status): void {
    this.changes.send(
      this.http.put<Registration>(`/api/admin/registrations/${p.id}/status`, { status }),
      (changed) => {
        this.places.update((places) => new Map([[p.id, p.status], ...places]));
        this.data.value.update(
          (d) => d && { ...d, people: d.people.map((x) => (x.id === p.id ? changed : x)) },
        );
      },
    );
  }

  protected async remove(list: 'registrations' | 'waitlist', p: Contact): Promise<void> {
    const question = {
      title: `Delete ${p.fullName}?`,
      text: 'This deletes all data of this person for this workshop. You cannot undo it.',
      yes: 'Delete',
      danger: true,
    };
    if (!(await this.ask.confirm(question))) return;
    this.changes.send(this.http.delete(`/api/admin/${list}/${p.id}`), () =>
      this.data.value.update(
        (d) =>
          d && {
            ...d,
            people: d.people.filter((x) => list === 'waitlist' || x.id !== p.id),
            waiting: d.waiting.filter((x) => list === 'registrations' || x.id !== p.id),
          },
      ),
    );
  }
}
