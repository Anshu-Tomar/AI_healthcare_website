import type { IncomingMessage } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

/** The address of the person who opens the website. */
export function visitorAddress(req: IncomingMessage, realIpHeader?: string): string {
  // If there are several values, the server next to us wrote the last one. The others can be fake.
  const value = realIpHeader ? String(req.headers[realIpHeader] ?? '') : '';
  return value.split(',').at(-1)?.trim() || req.socket.remoteAddress || '';
}

/** Ends when the API answers, or after a minute. */
export async function apiAnswers(apiUrl: string, tries = 240): Promise<void> {
  for (let i = 0; i < tries; i++) {
    const answer = await fetch(`${apiUrl}/api/health`).catch(() => null);
    if (answer?.ok) return;
    await sleep(250);
  }
}
