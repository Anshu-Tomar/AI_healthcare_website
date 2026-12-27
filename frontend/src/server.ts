import { AngularNodeAppEngine, createNodeRequestHandler, isMainModule } from '@angular/ssr/node';
import compression from 'compression';
import express, { NextFunction, Request, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { join } from 'node:path';
import { robotsTxt, sitemapXml } from './server/search';
import { protectPage, safeHeaders } from './server/security';
import { apiUrl, isOurs, onRailway, realIpHeader, siteOrigin, siteUrl } from './server/settings';
import { apiAnswers, visitorAddress } from './server/visits';

const browserDistFolder = join(import.meta.dirname, '../browser');
const port = process.env['PORT'] || 4000;
const hostOf = (req: Request) => req.headers.host?.toLowerCase() ?? '';
const siteOf = (req: Request) => siteOrigin(hostOf(req));

const app = express();
const angularApp = new AngularNodeAppEngine({
  allowedHosts: [siteUrl?.host ?? '*.up.railway.app'],
});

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
  if (isOurs(hostOf(req)) || req.path === '/api/health') return next();
  if (!siteUrl) {
    const help =
      'This website does not know its address yet. Add this setting, and start it again:';
    return void res
      .status(400)
      .type('text')
      .send(`${help}\n\nSITE_URL=${siteOf(req)}`);
  }
  if (!['GET', 'HEAD'].includes(req.method)) return next();
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.redirect(301, siteUrl.origin + req.originalUrl);
});

app.use(compression());

app.use((req, res, next) => {
  res.set(safeHeaders(siteOf(req).startsWith('https:')));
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

app.get('/robots.txt', (req, res) => {
  res.type('text').send(robotsTxt(siteOf(req)));
});
app.get('/sitemap.xml', async (req, res) => {
  const home = await fetch(`${apiUrl}/api/home`, { signal: AbortSignal.timeout(20_000) });
  res.type('xml').send(sitemapXml(siteOf(req), await home.json()));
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
  // Hosting services add these. The pages do not need them, and Angular warns about them in the log.
  for (const name in req.headers) if (name.startsWith('x-forwarded-')) delete req.headers[name];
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
    const address = onRailway ? 'your free address on Railway' : `http://localhost:${port}`;
    console.log(`Website: ${siteUrl?.origin ?? address}  API: ${apiUrl}`);
    if (!siteUrl && !onRailway)
      console.log('SITE_URL is not set: the website opens only on this computer.');
  });
  // Hosting services send this before they replace the server: finish the open requests first.
  process.on('SIGTERM', () => server.close(() => process.exit()));
}

/** Used by the Angular CLI (ng serve and ng build). */
export const reqHandler = createNodeRequestHandler(app);
