import { readUtm } from './utm';

describe('readUtm', () => {
  it('reads the ad values', () => {
    expect(readUtm('?utm_source=instagram&utm_medium=paid&utm_campaign=jan%20class&x=1')).toEqual({
      utmSource: 'instagram',
      utmMedium: 'paid',
      utmCampaign: 'jan class',
    });
  });

  it('gives empty values without an ad', () => {
    expect(readUtm('')).toEqual({ utmSource: '', utmMedium: '', utmCampaign: '' });
  });

  it('shortens very long values, because the API refuses more than 200 characters', () => {
    expect(readUtm(`?utm_source=${'a'.repeat(500)}`).utmSource).toHaveLength(200);
  });
});
