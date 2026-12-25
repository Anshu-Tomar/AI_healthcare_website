import { Component, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Loaded } from '../api/load';
import { HomeData } from '../api/models';
import { ProblemPage } from '../layout/problem';
import { ComingSoon } from '../notify/coming-soon';
import { WorkshopDetails } from '../workshop/workshop-details';
import { WorkshopList } from '../workshop/workshop-list';

@Component({
  selector: 'app-home',
  imports: [ComingSoon, ProblemPage, WorkshopDetails, WorkshopList],
  template: `
    @if (result().data; as home) {
      @if (home.hero; as hero) {
        <app-workshop-details [workshop]="hero" />
      } @else {
        <app-coming-soon />
      }
      @if (home.upcoming.length) {
        <app-workshop-list heading="More workshops" [workshops]="home.upcoming" />
      }
      @if (home.past.length) {
        <app-workshop-list heading="Past workshops" [workshops]="home.past" />
      }
    } @else {
      <app-problem kind="offline" />
    }
  `,
})
export class Home {
  readonly result = input.required<Loaded<HomeData>>();

  constructor() {
    const title = inject(Title);
    effect(() => {
      const hero = this.result().data?.hero;
      title.setTitle(`${hero ? hero.title + ' | ' : ''}AI Healthcare Workshops`);
    });
  }
}
