import { Component, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Loaded } from '../api/load';
import { Workshop } from '../api/models';
import { ProblemPage } from '../layout/problem';
import { WorkshopDetails } from './workshop-details';

/** /workshops/:slug */
@Component({
  selector: 'app-workshop-page',
  imports: [WorkshopDetails, ProblemPage],
  template: `
    @if (result().data; as workshop) {
      <app-workshop-details [workshop]="workshop" />
    } @else {
      <app-problem [kind]="result().problem ?? 'offline'" />
    }
  `,
})
export class WorkshopPage {
  readonly result = input.required<Loaded<Workshop>>();

  constructor() {
    const title = inject(Title);
    effect(() => title.setTitle(this.result().data?.title ?? 'AI Healthcare Workshops'));
  }
}
