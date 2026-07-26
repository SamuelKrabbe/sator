import { describe, it, expect } from 'vitest';
import { resolveWatermark } from './watermark';

const session = { partnerLogoUrl: 'session-partner', partnerBrandLogoUrl: 'session-brand' };
const brs = { partnerLogoUrl: 'brs-partner', partnerBrandLogoUrl: 'brs-brand' };

describe('resolveWatermark', () => {
  it('uses the session watermark for a normal cultivar', () => {
    expect(resolveWatermark(false, session, brs)).toEqual(session);
  });

  it('replaces both halves for a BRS cultivar', () => {
    expect(resolveWatermark(true, session, brs)).toEqual(brs);
  });

  it('still uses the session watermark for a normal cultivar with no BRS brand', () => {
    expect(resolveWatermark(false, session, null)).toEqual(session);
  });

  it('blocks generation for a BRS cultivar with no BRS brand', () => {
    expect(resolveWatermark(true, session, null)).toBeNull();
  });
});
