import type { LogoPlate } from "@/utils/logoPlate";

/** Uma entrada de parceiro chega resolvida: nome, logo, placa e site são os valores atuais do
    parceiro, então só a entrada própria tem campos seus. */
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
  /** String vazia limpa o site. */
  website_url?: string;
}

/** O limite da API: quatro logos é o que cabe numa linha de rodapé de 360px. */
export const MAX_FOOTER_ENTRIES = 4;
