import { RenderMode, ServerRoute } from '@angular/ssr';

// Pages are built for every visit, so a change in admin shows at once.
const headers = { 'Cache-Control': 'no-cache' };

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Server, headers },
  { path: 'workshops/:slug', renderMode: RenderMode.Server, headers },
  // The address has a secret token: search engines must not show it.
  {
    path: 'payment/:token',
    renderMode: RenderMode.Server,
    headers: { ...headers, 'X-Robots-Tag': 'noindex' },
  },
  { path: 'continue-payment', renderMode: RenderMode.Server, headers },
  { path: 'privacy', renderMode: RenderMode.Server, headers },
  { path: '**', renderMode: RenderMode.Server, headers, status: 404 },
];
