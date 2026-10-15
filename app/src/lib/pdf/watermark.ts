import type { WatermarkData } from './types';

export function resolveWatermark(
  cultivarIsBrs: boolean,
  sessionWatermark: WatermarkData,
  brsWatermark: WatermarkData | null
): WatermarkData | null {
  if (!cultivarIsBrs) return sessionWatermark;
  if (!brsWatermark) return null;
  // A BRS report carries the licensed brand's mark, but it is still issued
  // by the logged-in user's own partner — only the brand logo is swapped.
  return {
    partnerLogoUrl: sessionWatermark.partnerLogoUrl,
    partnerLogoPlate: sessionWatermark.partnerLogoPlate,
    partnerWebsiteUrl: sessionWatermark.partnerWebsiteUrl,
    partnerBrandLogoUrl: brsWatermark.partnerBrandLogoUrl,
    partnerBrandLogoPlate: brsWatermark.partnerBrandLogoPlate,
  };
}
