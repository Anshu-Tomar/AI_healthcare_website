import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Workshop } from '../api/models';
import { Tube } from '../layout/tube';
import { RegisterForm } from '../register/register-form';
import { actionLabel, splitHook } from '../shared/format';
import { Agenda } from './agenda';
import { RegisterBar } from './register-bar';
import { SeatsBadge } from './seats-badge';
import { WorkshopFacts } from './workshop-facts';

/** All sections of one workshop. The home page and the workshop page both use this. */
@Component({
  selector: 'app-workshop-details',
  imports: [Agenda, RegisterBar, RegisterForm, RouterLink, SeatsBadge, Tube, WorkshopFacts],
  templateUrl: './workshop-details.html',
  styleUrls: ['../layout/hero.css', './workshop-details.css'],
})
export class WorkshopDetails {
  readonly workshop = input.required<Workshop>();
  protected readonly hook = computed(() => splitHook(this.workshop().hook));
  protected readonly label = computed(() => actionLabel(this.workshop().status));
}
