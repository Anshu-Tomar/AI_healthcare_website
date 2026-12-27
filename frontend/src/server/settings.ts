/** Settings from environment variables. Only code that runs on the server may import this file. */

/** Hosting services give addresses in different forms: "www.example.com", "https://www.example.com/". */
export function parseAddress(value: string | undefined, protocol: 'http' | 'https'): URL | null {
  const text = value?.trim();
  if (!text) return null;
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `${protocol}://${text}`);
  } catch {
    throw new Error(`"${text}" is not an address. An example: https://www.example.com`);
  }
}

function address(name: string, protocol: 'http' | 'https'): URL | null {
  try {
    return parseAddress(process.env[name], protocol);
  } catch (error) {
    console.error(`${name}: ${(error as Error).message}`);
    process.exit(1);
  }
}

/** The Python API, seen from this server. */
export const apiUrl = address('API_URL', 'http')?.origin ?? 'http://localhost:8000';

/** The public address of this website. Without it, the website works only on your own computer, and
 *  on Railway with the free address. */
export const siteUrl = address('SITE_URL', 'https');

/** Railway sets this variable. Its free addresses look like "something.up.railway.app". The owner can
 *  make or change such an address at any time, so we do not ask for it: every visit tells us. */
export const onRailway = !!process.env['RAILWAY_ENVIRONMENT_ID'];

/** On a hosting service, all visits come through its own server. It writes the real address of the
 *  visitor into a header with this name. */
export const realIpHeader = (
  process.env['REAL_IP_HEADER']?.trim() || (onRailway ? 'X-Real-IP' : '')
).toLowerCase();

const isLocal = (host: string) => /^(localhost|127\.0\.0\.1)(:|$)/.test(host);

/** Is this a name of our website? */
export function isOurs(host: string): boolean {
  if (isLocal(host) || host === siteUrl?.host) return true;
  return !siteUrl && onRailway && host.endsWith('.up.railway.app');
}

/** The public address of the website, for a visitor who opened it with this name. */
export function siteOrigin(host: string): string {
  return siteUrl?.origin ?? `${isLocal(host) ? 'http' : 'https'}://${host}`;
}
