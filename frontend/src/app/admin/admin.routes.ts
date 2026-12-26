import {
  provideHttpClient,
  withInterceptors,
  withRequestsMadeViaParent,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { NotFound } from '../layout/problem';
import { AdminFrame } from './frame';
import { NotifyList } from './notify-list';
import { People } from './people';
import { askForLogin } from './session';
import { SettingsPage } from './settings-page';
import { Unsaved } from './unsaved';
import { WorkshopEdit } from './workshop-edit';
import { WorkshopsPage } from './workshops-page';

const canLeave = () => inject(Unsaved).canLeave();

export default [
  {
    path: '',
    component: AdminFrame,
    providers: [provideHttpClient(withInterceptors([askForLogin]), withRequestsMadeViaParent())],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'workshops' },
      { path: 'workshops', component: WorkshopsPage, title: 'Workshops | Admin' },
      {
        path: 'workshops/:id', // a number or "new"
        component: WorkshopEdit,
        title: 'Edit a workshop | Admin',
        canDeactivate: [canLeave],
      },
      { path: 'workshops/:id/people', component: People, title: 'People | Admin' },
      { path: 'notify', component: NotifyList, title: 'Notify me list | Admin' },
      {
        path: 'settings',
        component: SettingsPage,
        title: 'Settings | Admin',
        canDeactivate: [canLeave],
      },
      { path: '**', component: NotFound, title: 'Page not found | Admin' },
    ],
  },
] satisfies Routes;
