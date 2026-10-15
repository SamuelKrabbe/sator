import { describe, it, expect } from 'vitest';
import { resolveWatermark } from './watermark';

const session = { partnerLogoUrl: 'session-partner', partnerLogoPlate: 'light' as const, partnerBrandLogoUrl: 'session-brand', partnerBrandLogoPlate: 'light' as const };
const brs = { partnerLogoUrl: 'brs-partner', partnerLogoPlate: 'light' as const, partnerBrandLogoUrl: 'brs-brand', partnerBrandLogoPlate: 'light' as const };

describe('resolveWatermark', () => {
  it('uses the session watermark for a normal cultivar', () => {
    expect(resolveWatermark(false, session, brs)).toEqual(session);
  });

  it('pairs the session partner logo with the licensed brand logo for a BRS cultivar', () => {
    expect(resolveWatermark(true, session, brs)).toEqual({
      partnerLogoUrl: session.partnerLogoUrl,
      partnerLogoPlate: session.partnerLogoPlate,
      partnerBrandLogoUrl: brs.partnerBrandLogoUrl,
      partnerBrandLogoPlate: brs.partnerBrandLogoPlate,
    });
  });

  it('pairs the session partner with the licensed brand, each with its own plate', () => {
    const s = { partnerLogoUrl: 'p', partnerLogoPlate: 'dark' as const, partnerBrandLogoUrl: 'b', partnerBrandLogoPlate: 'light' as const };
    const b = { partnerLogoUrl: '', partnerLogoPlate: 'light' as const, partnerBrandLogoUrl: 'lic', partnerBrandLogoPlate: 'dark' as const };
    expect(resolveWatermark(true, s, b)).toEqual({
      partnerLogoUrl: 'p', partnerLogoPlate: 'dark', partnerBrandLogoUrl: 'lic', partnerBrandLogoPlate: 'dark',
    });
  });

  it('still uses the session watermark for a normal cultivar with no BRS brand', () => {
    expect(resolveWatermark(false, session, null)).toEqual(session);
  });

  it('blocks generation for a BRS cultivar with no BRS brand', () => {
    expect(resolveWatermark(true, session, null)).toBeNull();
  });

  it('keeps the session partner’s website on a BRS report', () => {
    const s = { ...session, partnerWebsiteUrl: 'https://store.com.br' };
    expect(resolveWatermark(true, s, brs)?.partnerWebsiteUrl).toBe('https://store.com.br');
  });
});
