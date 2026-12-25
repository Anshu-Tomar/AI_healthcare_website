import { Routes } from '@angular/router';
import { loadHome, loadWorkshop } from './api/load';
import { Home } from './home/home';
import { NotFound } from './layout/problem';
import { WorkshopPage } from './workshop/workshop-page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: Home, resolve: { result: loadHome } },
  { path: 'workshops/:slug', component: WorkshopPage, resolve: { result: loadWorkshop } },
  { path: '**', component: NotFound, title: 'Page not found' },
];
