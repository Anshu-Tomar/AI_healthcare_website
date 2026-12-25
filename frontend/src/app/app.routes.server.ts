import { RenderMode, ServerRoute } from '@angular/ssr';

// Pages are built for every visit, so a change in admin shows at once.
const headers = { 'Cache-Control': 'no-cache' };

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Server, headers },
  { path: 'workshops/:slug', renderMode: RenderMode.Server, headers },
  { path: '**', renderMode: RenderMode.Server, headers, status: 404 },
];
