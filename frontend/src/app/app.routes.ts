import { Routes } from '@angular/router';
import { loadHome, loadPayment, loadWorkshop } from './api/load';
import { Home } from './home/home';
import { Privacy } from './layout/privacy';
import { NotFound } from './layout/problem';
import { PublicPages } from './layout/public-pages';
import { ContinuePage } from './payment/continue-page';
import { PaymentPage } from './payment/payment-page';
import { WorkshopPage } from './workshop/workshop-page';

export const routes: Routes = [
  // Loaded only when someone opens /admin, so visitors do not download it.
  { path: 'admin', loadChildren: () => import('./admin/admin.routes') },
  {
    path: '',
    component: PublicPages,
    children: [
      { path: '', pathMatch: 'full', component: Home, resolve: { result: loadHome } },
      { path: 'workshops/:slug', component: WorkshopPage, resolve: { result: loadWorkshop } },
      {
        path: 'payment/:token',
        component: PaymentPage,
        resolve: { result: loadPayment },
        title: 'Your payment',
      },
      { path: 'continue-payment', component: ContinuePage, title: 'Continue my payment' },
      { path: 'privacy', component: Privacy, title: 'Your data and privacy' },
      { path: '**', component: NotFound, title: 'Page not found' },
    ],
  },
];
