import { RenderMode, ServerRoute } from '@angular/ssr';

// Pages are built for every visit, so a change in admin shows at once.
const headers = { 'Cache-Control': 'no-cache' };
// Search engines must not show these pages.
const noindex = { 'X-Robots-Tag': 'noindex' };
// Only the browser builds the admin pages. This server never sees the login or the data of people.
const admin = {
  renderMode: RenderMode.Client,
  headers: { 'Cache-Control': 'no-store', ...noindex },
} as const;

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Server, headers },
  { path: 'workshops/:slug', renderMode: RenderMode.Server, headers },
  // The address has a secret token.
  {
    path: 'payment/:token',
    renderMode: RenderMode.Server,
    headers: { ...headers, ...noindex },
  },
  { path: 'continue-payment', renderMode: RenderMode.Server, headers },
  { path: 'privacy', renderMode: RenderMode.Server, headers },
  { path: 'admin', ...admin },
  { path: 'admin/**', ...admin },
  { path: '**', renderMode: RenderMode.Server, headers, status: 404 },
];
