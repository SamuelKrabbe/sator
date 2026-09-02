import type { ImageSummary } from "@/features/images";
import type { LogoPlate } from "@/utils/logoPlate";

export interface PartnerResponse {
  id: string;
  name: string;
  slug: string;
  logo_image_id: string;
  logo_image?: ImageSummary;
  logo_plate?: LogoPlate;
  website_url?: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  metadata?: Record<string, unknown>;
}

export interface ListPartnersRequest {
  is_active?: boolean;
}
