import { HttpClient } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { formatCount } from '../shared/format';
import { Ask } from './ask';
import { Changes } from './changes';
import { Loading, adminData } from './data';
import { AdminWorkshop } from './models';
import { Seats } from './seats';
import { when } from './text';

/** The first admin page: all workshops, how full they are, and which payments wait. */
@Component({
  selector: 'app-workshops-page',
  imports: [Loading, RouterLink, Seats],
  template: `
    <section class="wrap page">
      <div class="top">
        <h1>Workshops</h1>
        <a class="button light" routerLink="/admin/workshops/new">Add a workshop</a>
      </div>
      <app-loading [data]="workshops" />
      @for (group of groups(); track group.title) {
        <h2>{{ group.title }}</h2>
        @if (!group.workshops.length) {
          <p>No workshop is open now. Visitors see the "Notify me" form.</p>
        }
        <ul>
          @for (w of group.workshops; track w.id) {
            <li class="panel">
              <div>
                <p class="mono">
                  <span class="state">{{ state(w) }}</span> {{ when(w) }}
                </p>
                <h3>{{ w.title }}</h3>
              </div>
              <div>
                <app-seats
                  [total]="w.seatsTotal"
                  [paid]="w.seatsTaken - w.toCheck"
                  [toCheck]="w.toCheck"
                />
                @if (w.notPaid || w.waiting) {
                  <p>{{ others(w) }}</p>
                }
              </div>
              <div class="buttons">
                <a
                  class="button"
                  [class]="w.toCheck ? 'light' : 'quiet'"
                  [routerLink]="['/admin/workshops', w.id, 'people']"
                  >{{ w.toCheck ? 'Check ' + count(w.toCheck, 'payment') : 'People' }}</a
                >
                <a class="button quiet" [routerLink]="['/admin/workshops', w.id]">Edit</a>
                <button class="button quiet" type="button" (click)="duplicate(w)">Duplicate</button>
                <button class="button quiet" type="button" (click)="hide(w)">
                  {{ w.isHidden ? 'Show' : 'Hide' }}
                </button>
                @if (w.publicState !== 'not public') {
                  <a class="open" [routerLink]="['/workshops', w.slug]" target="_blank"
                    >Open the page<span class="hidden-text"> (new tab)</span></a
                  >
                }
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .top {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem 1.5rem;
      margin-bottom: 1.25rem;
    }
    h2 {
      margin-block: 2rem 0.75rem;
    }
    ul {
      display: grid;
      gap: 1rem;
    }
    li {
      display: grid;
      gap: 1.25rem;
    }
    h3 {
      margin-top: 0.625rem;
    }
    .state {
      display: inline-block;
      margin-right: 0.375rem;
      padding: 0.0625rem 0.625rem;
      border-radius: 9rem;
      background: var(--lavender);
      color: var(--ink);
    }
    @media (min-width: 60rem) {
      li {
        grid-template-columns: minmax(0, 1fr) 25rem;
        padding: 1.5rem;
      }
      .buttons {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class WorkshopsPage {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly ask = inject(Ask);
  private readonly changes = new Changes();
  protected readonly workshops = adminData((get) => get<AdminWorkshop[]>('/api/admin/workshops'));
  protected readonly count = formatCount;
  protected readonly when = when;

  protected readonly groups = computed(() => {
    const all = this.workshops.value();
    if (!all) return [];
    const inGroup = (...states: string[]) => all.filter((w) => states.includes(w.publicState));
    // The nearest workshop first, like on the home page. The API gives the newest first.
    const time = (w: AdminWorkshop) => w.date + w.startTime;
    const open = inGroup('upcoming', 'full').sort(
      (a, b) => time(a).localeCompare(time(b)) || a.id - b.id,
    );
    const others = [
      { title: 'Only you can see these', workshops: inGroup('not public') },
      { title: 'Past workshops', workshops: inGroup('completed') },
    ];
    return [
      { title: 'On the website now', workshops: open },
      ...others.filter((group) => group.workshops.length),
    ];
  });

  protected state(w: AdminWorkshop): string {
    if (w.isHidden) return 'Hidden';
    return { upcoming: 'Open', full: 'Full', completed: 'Past', 'not public': 'Draft' }[
      w.publicState
    ];
  }

  protected others(w: AdminWorkshop): string {
    return [
      w.notPaid && `${w.notPaid} not paid yet`,
      w.waiting && `${w.waiting} on the waiting list`,
    ]
      .filter(Boolean)
      .join(', ');
  }

  protected duplicate(w: AdminWorkshop): void {
    this.changes.send(
      this.http.post<AdminWorkshop>(`/api/admin/workshops/${w.id}/duplicate`, null),
      (copy) => this.router.navigate(['/admin/workshops', copy.id]),
    );
  }

  protected async hide(w: AdminWorkshop): Promise<void> {
    const isOpen = w.publicState === 'upcoming' || w.publicState === 'full';
    const question = {
      title: 'Hide this workshop?',
      text: 'Visitors cannot open it, and nobody can register or pay. You can show it again later.',
      yes: 'Hide it',
    };
    if (isOpen && !(await this.ask.confirm(question))) return;
    this.changes.send(
      this.http.put<AdminWorkshop>(`/api/admin/workshops/${w.id}/hidden`, { hidden: !w.isHidden }),
      (changed) =>
        this.workshops.value.update((all) => all?.map((x) => (x.id === changed.id ? changed : x))),
    );
  }
}
