import type { LogoPlate } from '@/utils/logoPlate';

export interface WatermarkData {
  partnerLogoUrl: string;
  partnerBrandLogoUrl: string;
  partnerLogoPlate: LogoPlate;
  partnerBrandLogoPlate: LogoPlate;
  partnerWebsiteUrl?: string;
}

export interface WatermarkFallbacks {
  partnerLogo: string | null
  partnerBrandLogo: string | null
}
