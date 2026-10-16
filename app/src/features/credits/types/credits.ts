import type { LogoPlate } from "@/utils/logoPlate";

// GET /credits, already resolved: a partner credit carries its partner's live name,
// logo, plate and site.
export interface Credit {
  id: string;
  position: number;
  partner_id: string | null;
  name: string;
  logo_image_id: string;
  logo_plate: LogoPlate;
  website_url: string | null;
}

// One logo in the footer, on screen and in the PDF.
export interface FooterCredit {
  id: string;
  name: string;
  // A data url from the logo cache, or a bundled PNG path.
  logo: string;
  plate: LogoPlate;
  link?: string;
  // The /logos folder of a bundled credit, whose responsive SVGs the screen uses instead.
  bundled?: "basso" | "mhm";
}
