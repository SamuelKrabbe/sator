import type { LogoPlate } from "@/utils/logoPlate";

/**
 * GET /footer-entries já resolvido: uma entrada de parceiro traz nome, logo, placa e site
 * atuais do parceiro.
 */
export interface FooterEntry {
  id: string;
  position: number;
  partner_id: string | null;
  name: string;
  logo_image_id: string;
  logo_plate: LogoPlate;
  website_url: string | null;
}

/** Um logo no rodapé, na tela e no PDF. */
export interface FooterItem {
  id: string;
  name: string;
  /** Data URL do cache de logos, ou o caminho de um PNG embutido. */
  logo: string;
  plate: LogoPlate;
  link?: string;
  /** A pasta /logos de uma entrada embutida, cujos SVGs responsivos a tela usa no lugar. */
  bundled?: "basso" | "mhm";
}
