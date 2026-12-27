import { Component } from '@angular/core';
import { Loading, adminData } from './data';
import { Backup } from './models';
import { formatMoment } from './text';

/** On the page "Settings": does the daily copy of the database work? */
@Component({
  selector: 'app-backup-card',
  imports: [Loading],
  template: `
    <section class="card">
      <h2>Backup</h2>
      <app-loading [data]="data" />
      @if (data.value(); as backup) {
        @if (!backup.on) {
          <p class="error">There is no daily copy of your data.</p>
          <p>How to turn it on: see "Put the website online" in the README.</p>
        } @else {
          @if (backup.problem) {
            <p class="error">The last try did not work: {{ backup.problem }}</p>
            <p>The website tries again every hour.</p>
          }
          @if (backup.lastAt) {
            <p>
              Last copy of all your data: <b>{{ formatMoment(backup.lastAt) }}</b>
            </p>
          }
          @if (!backup.problem) {
            <p>The website makes a new copy every day, and keeps the newest 30.</p>
          }
        }
      }
    </section>
  `,
  styles: `
    .card {
      max-width: 44rem;
      margin-block: 1.25rem 3rem;
    }
    h2 {
      margin-bottom: 0.75rem;
    }
    p + p {
      margin-top: 0.5rem;
    }
    b {
      white-space: nowrap;
    }
  `,
})
export class BackupCard {
  protected readonly formatMoment = formatMoment;
  protected readonly data = adminData((get) => get<Backup>('/api/admin/backup'));
}
