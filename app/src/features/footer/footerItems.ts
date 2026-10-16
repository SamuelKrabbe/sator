import { BASSO_WEBSITE_URL, MHM_WEBSITE_URL } from "@/constants/footer";
import { getLogoDataUrl } from "@/features/images/logos";
import { getAllFooterEntries } from "./storage";
import type { FooterEntry, FooterItem } from "./types";

// What the footer shows while staff have configured nothing, distributor first.
export const BUNDLED_FOOTER_ITEMS: FooterItem[] = [
  { id: "basso", name: "Basso Pancotte", logo: "/logos/basso/basso_160.png", plate: "light", link: BASSO_WEBSITE_URL, bundled: "basso" },
  { id: "mhm", name: "MHM", logo: "/logos/mhm/mhm_160.png", plate: "light", link: MHM_WEBSITE_URL, bundled: "mhm" },
];

// Logos through the report logo cache, so a footer seen online still draws offline.
// An entry whose logo cannot be had is left out; with none left the footer would be
// blank, so it falls back to the bundled pair.
export async function resolveFooterItems(entries: FooterEntry[], sessionBrandId: string): Promise<FooterItem[]> {
  const resolved = await Promise.all(entries.map(async (entry): Promise<FooterItem | null> => {
    try {
      const logo = await getLogoDataUrl(entry.logo_image_id, sessionBrandId);
      return { id: entry.id, name: entry.name, logo, plate: entry.logo_plate, link: entry.website_url ?? undefined };
    } catch (err) {
      console.warn(`[footer entries] Could not load the logo of ${entry.name}:`, err);
      return null;
    }
  }));
  const shown = resolved.filter((c): c is FooterItem => c !== null);
  return shown.length > 0 ? shown : BUNDLED_FOOTER_ITEMS;
}

// For a report: read straight from the store, which the provider keeps current.
export async function loadFooterItems(sessionBrandId: string): Promise<FooterItem[]> {
  let entries: FooterEntry[] = [];
  try {
    entries = await getAllFooterEntries();
  } catch (err) {
    console.warn("[entries] Could not read the cached entries:", err);
  }
  return resolveFooterItems(entries, sessionBrandId);
}
