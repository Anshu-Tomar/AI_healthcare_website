import { AngularNodeAppEngine, createNodeRequestHandler, isMainModule } from '@angular/ssr/node';
import compression from 'compression';
import express, { NextFunction, Request, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { join } from 'node:path';
import { robotsTxt, sitemapXml } from './server/search';
import { protectPage, safeHeaders } from './server/security';
import { apiUrl, realIpHeader, siteUrl } from './server/settings';
import { apiAnswers, visitorAddress } from './server/visits';

const browserDistFolder = join(import.meta.dirname, '../browser');
const port = process.env['PORT'] || 4000;
const site = siteUrl?.origin ?? `http://localhost:${port}`;

const app = express();
const angularApp = new AngularNodeAppEngine({ allowedHosts: siteUrl ? [siteUrl.host] : [] });

app.disable('x-powered-by');

// start.sh starts the API in the same moment as this server, but the API needs some seconds more.
// Visitors of these seconds wait, and do not see an error.
if (process.env['WAIT_FOR_API']) {
  const ready = apiAnswers(apiUrl);
  app.use((_req, _res, next) => void ready.then(() => next()));
}

// Some people open "example.com" or the address of the hosting service. They get to SITE_URL, so
// search engines and link previews know only one address. The hosting service itself must get an
// answer from /api/health: does everything work?
app.use((req, res, next) => {
  const host = req.headers.host?.toLowerCase() ?? '';
  const known =
    host === siteUrl?.host ||
    /^(localhost|127\.0\.0\.1)(:|$)/.test(host) ||
    req.path === '/api/health';
  if (!siteUrl && !known) {
    const help = 'This website does not know its public address yet. Set SITE_URL.';
    return void res.status(400).type('text').send(`${help} On Railway: deploy it again.`);
  }
  if (known || !['GET', 'HEAD'].includes(req.method)) return next();
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.redirect(301, site + req.originalUrl);
});

app.use(compression());

const headers = safeHeaders(site.startsWith('https:'));
app.use((_req, res, next) => {
  res.set(headers);
  next();
});

// The browser calls /api on this address, and we pass it to the Python API.
// The API counts how often each visitor sends a form, so it needs the visitor's real address.
// A visitor can send a fake X-Forwarded-For header. We always write our own.
app.use('/api', (req, _res, next) => {
  req.headers['x-forwarded-for'] = visitorAddress(req, realIpHeader);
  next();
});
app.use(createProxyMiddleware({ target: apiUrl, pathFilter: '/api', changeOrigin: true }));

app.get('/robots.txt', (_req, res) => {
  res.type('text').send(robotsTxt(site));
});
app.get('/sitemap.xml', async (_req, res) => {
  const home = await fetch(`${apiUrl}/api/home`, { signal: AbortSignal.timeout(20_000) });
  res.type('xml').send(sitemapXml(site, await home.json()));
});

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

app.use(async (req, res, next) => {
  const page = await angularApp.handle(req);
  if (!page) return next();
  const { html, policy } = protectPage(await page.text());
  res.status(page.status).setHeaders(page.headers);
  res.setHeader('Content-Security-Policy', policy);
  res.send(html);
});

// Some people leave before their page is ready. That is normal: it does not go into the log.
app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (!res.destroyed) next(error);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const server = app.listen(port, (error) => {
    if (error) throw error;
    console.log(`Website: ${site}  API: ${apiUrl}`);
    if (!siteUrl) console.log('SITE_URL is not set: the website opens only on this computer.');
  });
  // Hosting services send this before they replace the server: finish the open requests first.
  process.on('SIGTERM', () => server.close(() => process.exit()));
}

/** Used by the Angular CLI (ng serve and ng build). */
export const reqHandler = createNodeRequestHandler(app);
