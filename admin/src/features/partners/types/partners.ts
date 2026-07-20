import type { ImageSummary } from "@/features/images";

export interface PartnerMetadata {
  brandsCount?: number;
  [key: string]: unknown;
}

export interface PartnerResponse {
  id: string;
  name: string;
  slug: string;
  logo_image_id: string;
  logo_image?: ImageSummary;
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
  website_url?: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

export interface UpdatePartnerRequest {
  name?: string;
  slug?: string;
  logo?: File;
  website_url?: string;
  description?: string;
  is_active?: boolean;
  metadata?: Record<string, unknown>;
}

export interface ListPartnersRequest {
  is_active?: boolean;
}
