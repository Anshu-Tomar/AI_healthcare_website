import { workshop } from '../app/testing';
import { robotsTxt, sitemapXml } from './search';
import { protectPage, safeHeaders } from './security';
import { parseAddress } from './settings';

describe('parseAddress', () => {
  it.each([
    ['www.example.com', 'https://www.example.com'],
    [' https://www.example.com/ ', 'https://www.example.com'],
    ['http://localhost:4000', 'http://localhost:4000'],
    ['WWW.Example.com', 'https://www.example.com'],
  ])('understands "%s"', (given, origin) => {
    expect(parseAddress(given, 'https')?.origin).toBe(origin);
  });

  it('uses http inside the private network of the hosting', () => {
    expect(parseAddress('api:8000', 'http')?.origin).toBe('http://api:8000');
  });

  it('accepts that there is no address, but not a wrong one', () => {
    expect(parseAddress(undefined, 'https')).toBeNull();
    expect(parseAddress('  ', 'https')).toBeNull();
    expect(() => parseAddress('my website', 'https')).toThrow('"my website" is not an address');
  });
});

describe('search engines', () => {
  const site = 'https://www.example.com';

  it('get the address of the sitemap', () => {
    expect(robotsTxt(site)).toContain('\nSitemap: https://www.example.com/sitemap.xml\n');
    expect(robotsTxt(site)).not.toContain('Disallow');
  });

  it('get the addresses of all pages', () => {
    const pages = (home: Parameters<typeof sitemapXml>[1]) =>
      [...sitemapXml(site, home).matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
    const next = { ...workshop, slug: 'next' };
    const old = { ...workshop, slug: 'old' };
    expect(pages({ hero: workshop, upcoming: [next], past: [old] })).toEqual([
      `${site}/`,
      `${site}/workshops/demo`,
      `${site}/workshops/next`,
      `${site}/workshops/old`,
      `${site}/privacy`,
    ]);
    expect(pages({ hero: null, upcoming: [], past: [] })).toEqual([`${site}/`, `${site}/privacy`]);
  });
});

describe('security', () => {
  it('gives every visit a new secret number, and writes it into our scripts', () => {
    const visit = () => protectPage('<script nonce="nonce-of-this-visit">ours</script>');
    const { html, policy } = visit();
    const nonce = /'nonce-(.+?)'/.exec(policy)![1];
    expect(nonce.length).toBeGreaterThan(20);
    expect(html).toBe(`<script nonce="${nonce}">ours</script>`);
    expect(visit().policy).not.toBe(policy);
    expect(policy).not.toMatch(/script-src[^;]*unsafe/);
  });

  it('asks for https only on a website that has it', () => {
    expect(safeHeaders(true)).toHaveProperty('Strict-Transport-Security');
    expect(safeHeaders(false)).not.toHaveProperty('Strict-Transport-Security');
  });
});
