import { HttpClient } from '@angular/common/http';
import { Component, DOCUMENT, inject } from '@angular/core';
import { forkJoin } from 'rxjs';
import { HomeData } from '../api/models';
import { Ask } from './ask';
import { Changes } from './changes';
import { chat, invitation } from './chat';
import { Loading, adminData } from './data';
import { Contact } from './models';
import { Person } from './person';

/** /admin/notify: people who want a message when the next workshop opens. */
@Component({
  selector: 'app-notify-list',
  imports: [Loading, Person],
  template: `
    <section class="wrap page">
      <h1>Notify me</h1>
      <p class="lead">
        These people want a WhatsApp message when the next workshop opens. They used the form that
        visitors see when no workshop is open.
      </p>
      <app-loading [data]="data" />
      @if (data.value(); as d) {
        <h2>People: {{ d.people.length }}</h2>
        @if (d.people.length) {
          <div class="people rows">
            @for (p of d.people; track p.id) {
              <app-person [person]="p" joined="Joined">
                <div class="buttons" main>
                  <a class="button second" [href]="chat(p)" target="_blank" rel="noreferrer"
                    >WhatsApp</a
                  >
                </div>
                <button class="remove" type="button" (click)="remove(p)">Delete this person</button>
              </app-person>
            }
          </div>
        } @else {
          <p>Nobody is on this list yet.</p>
        }
      }
    </section>
  `,
  styleUrl: './people.css',
  styles: `
    .lead,
    .people {
      max-width: 44rem;
    }
  `,
})
export class NotifyList {
  private readonly http = inject(HttpClient);
  private readonly ask = inject(Ask);
  private readonly changes = new Changes();
  private readonly site = inject(DOCUMENT).location.origin;
  protected readonly data = adminData((get) =>
    forkJoin({ people: get<Contact[]>('/api/admin/notify'), home: get<HomeData>('/api/home') }),
  );

  /** With an open workshop, the text already has its name, date and link. */
  protected chat(p: Contact): string {
    const w = this.data.value()?.home.hero;
    const isOpen = w?.status === 'upcoming';
    return chat(p, isOpen ? invitation(w, 'The next workshop is open.', this.site) : '');
  }

  protected async remove(p: Contact): Promise<void> {
    const question = {
      title: `Delete ${p.fullName}?`,
      text: 'This person does not get a message about the next workshop. You cannot undo it.',
      yes: 'Delete',
      danger: true,
    };
    if (!(await this.ask.confirm(question))) return;
    this.changes.send(this.http.delete(`/api/admin/notify/${p.id}`), () =>
      this.data.value.update((d) => d && { ...d, people: d.people.filter((x) => x.id !== p.id) }),
    );
  }
}
