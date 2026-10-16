import { BASSO_WEBSITE_URL, MHM_WEBSITE_URL } from "@/constants/credits";
import { getLogoDataUrl } from "@/features/images/logos";
import { getAllCredits } from "./storage";
import type { Credit, FooterCredit } from "./types";

// What the footer shows while staff have configured nothing, distributor first.
export const BUNDLED_CREDITS: FooterCredit[] = [
  { id: "basso", name: "Basso Pancotte", logo: "/logos/basso/basso_160.png", plate: "light", link: BASSO_WEBSITE_URL, bundled: "basso" },
  { id: "mhm", name: "MHM", logo: "/logos/mhm/mhm_160.png", plate: "light", link: MHM_WEBSITE_URL, bundled: "mhm" },
];

// Logos through the report logo cache, so a footer seen online still draws offline.
// A credit whose logo cannot be had is left out; with none left the footer would be
// blank, so it falls back to the bundled pair.
export async function resolveFooterCredits(credits: Credit[], sessionBrandId: string): Promise<FooterCredit[]> {
  const resolved = await Promise.all(credits.map(async (credit): Promise<FooterCredit | null> => {
    try {
      const logo = await getLogoDataUrl(credit.logo_image_id, sessionBrandId);
      return { id: credit.id, name: credit.name, logo, plate: credit.logo_plate, link: credit.website_url ?? undefined };
    } catch (err) {
      console.warn(`[credits] Could not load the logo of ${credit.name}:`, err);
      return null;
    }
  }));
  const shown = resolved.filter((c): c is FooterCredit => c !== null);
  return shown.length > 0 ? shown : BUNDLED_CREDITS;
}

// For a report: read straight from the store, which the provider keeps current.
export async function loadFooterCredits(sessionBrandId: string): Promise<FooterCredit[]> {
  let credits: Credit[] = [];
  try {
    credits = await getAllCredits();
  } catch (err) {
    console.warn("[credits] Could not read the cached credits:", err);
  }
  return resolveFooterCredits(credits, sessionBrandId);
}
