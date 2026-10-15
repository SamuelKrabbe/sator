import type { LogoPlate } from '@/utils/logoPlate';

export interface WatermarkData {
  partnerLogoUrl: string;
  partnerBrandLogoUrl: string;
  partnerLogoPlate: LogoPlate;
  partnerBrandLogoPlate: LogoPlate;
}

export interface WatermarkFallbacks {
  partnerLogo: string | null
  partnerBrandLogo: string | null
}
