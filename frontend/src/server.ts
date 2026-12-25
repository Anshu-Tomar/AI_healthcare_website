import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import compression from 'compression';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { join } from 'node:path';
import { apiUrl } from './app/api/server-api';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.disable('x-powered-by');

// For the hosting service: is the website server running?
app.get('/healthz', (_req, res) => {
  res.type('text').send('ok');
});

app.use(compression());

// The browser calls /api on this address, and we pass it to the Python API.
// The API needs the visitor's real IP address for rate limiting. A visitor can send a fake
// X-Forwarded-For header, so we always add the real address at the end. (The proxy package's own
// "xfwd" option does not do this: it keeps the fake one.)
app.use('/api', (req, _res, next) => {
  const chain = [req.headers['x-forwarded-for'], req.socket.remoteAddress];
  req.headers['x-forwarded-for'] = chain.filter(Boolean).join(', ');
  next();
});
app.use(createProxyMiddleware({ target: apiUrl, pathFilter: '/api', changeOrigin: true }));

app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, path) => {
      // Angular puts a new code in these file names when the content changes.
      const neverChanges = /-[A-Z0-9]{8}\.(js|css)$/.test(path) || path.endsWith('.woff2');
      res.setHeader(
        'Cache-Control',
        neverChanges ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
      );
    },
  }),
);

app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  const server = app.listen(port, (error) => {
    if (error) throw error;
    console.log(`Website: http://localhost:${port}  API: ${apiUrl}`);
  });
  // Hosting services send this before they replace the server: finish the open requests first.
  process.on('SIGTERM', () => server.close(() => process.exit()));
}

/** Used by the Angular CLI (ng serve and ng build). */
export const reqHandler = createNodeRequestHandler(app);
