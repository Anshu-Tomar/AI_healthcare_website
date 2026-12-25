export interface Utm {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
}

/** Reads which ad the visitor came from: "?utm_source=instagram&utm_campaign=jan" */
export function readUtm(search: string): Utm {
  const query = new URLSearchParams(search);
  const read = (name: string) => (query.get(name) ?? '').trim().slice(0, 200); // API limit
  return {
    utmSource: read('utm_source'),
    utmMedium: read('utm_medium'),
    utmCampaign: read('utm_campaign'),
  };
}
