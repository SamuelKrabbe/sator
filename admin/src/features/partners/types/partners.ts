import type { ImageSummary } from "@/features/images";
import type { LogoPlate } from "@/utils/logoPlate";

export interface PartnerMetadata {
  brandsCount?: number;
  codesCount?: number;
  [key: string]: unknown;
}

export interface PartnerResponse {
  id: string;
  name: string;
  slug: string;
  logo_image_id: string;
  logo_image?: ImageSummary;
  // Which plate the logo is painted on. Absent on records cached before the
  // field existed, which is exactly the light default.
  logo_plate?: LogoPlate;
  website_url?: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  metadata?: PartnerMetadata;
}

export interface CreatePartnerRequest {
  name: string;
  slug: string;
  logo: File;
  logo_plate?: LogoPlate;
  website_url?: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

export interface UpdatePartnerRequest {
  name?: string;
  slug?: string;
  logo?: File;
  logo_plate?: LogoPlate;
  website_url?: string;
  description?: string;
  is_active?: boolean;
  metadata?: Record<string, unknown>;
}

export interface ListPartnersRequest {
  is_active?: boolean;
}
