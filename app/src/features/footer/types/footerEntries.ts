import type { LogoPlate } from "@/utils/logoPlate";

// GET /footer-entries, already resolved: a partner entry carries its partner's live name,
// logo, plate and site.
export interface FooterEntry {
  id: string;
  position: number;
  partner_id: string | null;
  name: string;
  logo_image_id: string;
  logo_plate: LogoPlate;
  website_url: string | null;
}

// One logo in the footer, on screen and in the PDF.
export interface FooterItem {
  id: string;
  name: string;
  // A data url from the logo cache, or a bundled PNG path.
  logo: string;
  plate: LogoPlate;
  link?: string;
  // The /logos folder of a bundled entry, whose responsive SVGs the screen uses instead.
  bundled?: "basso" | "mhm";
}
