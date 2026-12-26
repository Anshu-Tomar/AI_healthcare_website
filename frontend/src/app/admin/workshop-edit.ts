import { Component, computed, input } from '@angular/core';
import { of } from 'rxjs';
import { Loading, adminData } from './data';
import { AdminWorkshop } from './models';
import { WorkshopForm } from './workshop-form';

/** /admin/workshops/new and /admin/workshops/:id */
@Component({
  selector: 'app-workshop-edit',
  imports: [Loading, WorkshopForm],
  template: `
    @if (data.value() === undefined) {
      <section class="wrap page"><app-loading [data]="data" /></section>
    } @else {
      <app-workshop-form [workshop]="data.value()!" />
    }
  `,
})
export class WorkshopEdit {
  readonly id = input.required<string>();
  private readonly isNew = computed(() => this.id() === 'new');
  protected readonly data = adminData<AdminWorkshop | null>(
    (get) => (this.isNew() ? of(null) : get<AdminWorkshop>(`/api/admin/workshops/${this.id()}`)),
    { once: true },
  );
}
