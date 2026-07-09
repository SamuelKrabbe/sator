export interface PartnerMetadata {
  brandsCount?: number;
  [key: string]: unknown;
}

export interface PartnerResponse {
  id: string;
  name: string;
  slug: string;
  logo_url: string;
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
  logo_url: string;
  website_url?: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

export interface UpdatePartnerRequest {
  name?: string;
  slug?: string;
  logo_url?: string;
  website_url?: string;
  description?: string;
  is_active?: boolean;
  metadata?: Record<string, unknown>;
}

export interface ListPartnersRequest {
  is_active?: boolean;
}
