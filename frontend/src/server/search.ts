import { HomeData } from '../app/api/models';

/** Google must also open /api: the pictures for links are there. */
export function robotsTxt(site: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`;
}

/** The list of all pages for search engines. */
export function sitemapXml(site: string, { hero, upcoming, past }: HomeData): string {
  const workshops = [...(hero ? [hero] : []), ...upcoming, ...past];
  const paths = ['/', ...workshops.map((w) => `/workshops/${w.slug}`), '/privacy'];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `  <url><loc>${site}${path}</loc></url>`).join('\n')}
</urlset>
`;
}
