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

/** The Python API, seen from this server. */
export const apiUrl =
  parseAddress(process.env['API_URL'], 'http')?.origin ?? 'http://localhost:8000';

/** The public address of this website. Without it, the website works only on your own computer. */
export const siteUrl = parseAddress(process.env['SITE_URL'], 'https');
