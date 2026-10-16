import type { LogoPlate } from "@/utils/logoPlate";

// A partner entry arrives already resolved: name, logo, plate and site are its
// partner's live values, so only an own entry carries fields of its own.
export interface FooterEntry {
  id: string;
  position: number;
  partner_id: string | null;
  name: string;
  logo_image_id: string;
  logo_plate: LogoPlate;
  website_url: string | null;
}

export interface CreateOwnFooterEntryRequest {
  name: string;
  logo: File;
  logo_plate: LogoPlate;
  website_url?: string;
}

export type CreateFooterEntryRequest = { partner_id: string } | CreateOwnFooterEntryRequest;

export interface UpdateFooterEntryRequest {
  name?: string;
  logo?: File;
  logo_plate?: LogoPlate;
  /** An empty string clears the site. */
  website_url?: string;
}

// The API's cap: four logos is what a 360px footer row holds.
export const MAX_FOOTER_ENTRIES = 4;
