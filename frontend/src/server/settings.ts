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

/** The public address of this website. Without it, the website works only on your own computer. */
export const siteUrl = address('SITE_URL', 'https');

/** On a hosting service, all visits come through its own server. It writes the real address of the
 *  visitor into a header with this name, for example "X-Real-IP". */
export const realIpHeader = process.env['REAL_IP_HEADER']?.trim().toLowerCase();
