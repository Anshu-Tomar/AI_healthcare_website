import { randomBytes } from 'node:crypto';

/** For every answer. The browser then refuses some tricks of attackers. */
export function safeHeaders(https: boolean): Record<string, string> {
  return {
    'X-Content-Type-Options': 'nosniff',
    // The address of a payment page is secret. Other websites see only our name.
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    // From now on the browser opens this website only with https.
    ...(https && { 'Strict-Transport-Security': 'max-age=31536000' }),
  };
}

/**
 * Only our own scripts run. A script that someone else puts into a page does not know the secret
 * number (nonce) of this visit, so the browser does not run it.
 * Angular writes the text from "ngCspNonce" in index.html into its own scripts.
 */
export function protectPage(html: string): { html: string; policy: string } {
  const nonce = randomBytes(16).toString('base64');
  return {
    html: html.replaceAll('"nonce-of-this-visit"', `"${nonce}"`),
    policy: [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}'`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:", // https: the photo of the instructor
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  };
}
