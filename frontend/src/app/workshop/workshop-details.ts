import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteStore } from '../api/load';
import { Workshop } from '../api/models';
import { Tube } from '../layout/tube';
import { actionLabel, formatAmount, splitHook } from '../shared/format';
import { RegisterBar } from './register-bar';
import { WorkshopFacts } from './workshop-facts';

/** All sections of one workshop. The home page and the workshop page both use this. */
@Component({
  selector: 'app-workshop-details',
  imports: [RouterLink, Tube, WorkshopFacts, RegisterBar],
  templateUrl: './workshop-details.html',
  styleUrls: ['../layout/hero.css', './workshop-details.css'],
})
export class WorkshopDetails {
  readonly workshop = input.required<Workshop>();
  protected readonly site = inject(SiteStore).site;
  protected readonly amount = formatAmount;
  protected readonly hook = computed(() => splitHook(this.workshop().hook));
  protected readonly label = computed(() => actionLabel(this.workshop().status));
}
