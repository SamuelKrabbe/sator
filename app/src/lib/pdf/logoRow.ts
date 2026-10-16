import { BASSO_WEBSITE_URL, MHM_WEBSITE_URL } from '@/constants/credits'
import type { LogoPlate } from '@/utils/logoPlate'

export interface LogoSlot {
  url: string | null
  plate: LogoPlate
  // null: nothing may stand in for this logo (a BRS licence holder's), so the report is refused.
  fallback: string | null
  // Where clicking the stamp leads; the stand-in has its own site.
  link?: string
  fallbackLink?: string
}

export interface LoadedLogo {
  dataUrl: string
  plate: LogoPlate
  // Where the bytes came from: two slots that fell back share one source.
  source: string
  link?: string
}

// The logos a report stamps, in order, or null when one with no stand-in failed.
export async function loadLogos(
  slots: LogoSlot[],
  fetchImage: (url: string) => Promise<string>,
): Promise<LoadedLogo[] | null> {
  const loaded: LoadedLogo[] = []
  for (const slot of slots) {
    if (slot.url) {
      try {
        loaded.push({ dataUrl: await fetchImage(slot.url), plate: slot.plate, source: slot.url, link: slot.link })
        continue
      } catch (e) {
        console.warn(`Could not load logo ${slot.url}:`, e)
      }
    }
    if (slot.fallback === null) return null
    try {
      // Bundled artwork is drawn for the light plate.
      loaded.push({ dataUrl: await fetchImage(slot.fallback), plate: 'light', source: slot.fallback, link: slot.fallbackLink })
    } catch (e) {
      console.warn(`Could not load fallback logo (${slot.fallback}):`, e)
    }
  }
  return distinctLogos(loaded)
}

// One stamp per distinct source, in order: two failed logos must not print Basso twice.
export function distinctLogos(logos: LoadedLogo[]): LoadedLogo[] {
  const seen = new Set<string>()
  return logos.filter((logo) => {
    if (seen.has(logo.source)) return false
    seen.add(logo.source)
    return true
  })
}

// The footer credits the distributor, then the producer, on every report; the seller
// and the brand belong to the watermark (the commercial manager's call, 2026-10-16).
export const FOOTER_CREDITS: { source: string; link: string }[] = [
  { source: '/logos/basso/basso_160.png', link: BASSO_WEBSITE_URL },
  { source: '/logos/mhm/mhm_160.png', link: MHM_WEBSITE_URL },
]

export const FOOTER_LOGO_HEIGHT_MM = 10
export const FOOTER_LOGO_MAX_WIDTH_MM = 36
export const FOOTER_LOGO_GAP_MM = 7

export interface FooterSlot {
  x: number
  width: number
  height: number
}

// One height for every footer logo, a wide wordmark capped so it cannot crowd the row.
export function layoutFooterLogos(aspects: number[], pageWidth: number): FooterSlot[] {
  const widths = aspects.map((a) => Math.min(FOOTER_LOGO_HEIGHT_MM * a, FOOTER_LOGO_MAX_WIDTH_MM))
  const total = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, widths.length - 1) * FOOTER_LOGO_GAP_MM
  let x = (pageWidth - total) / 2
  return widths.map((width, i) => {
    const slot = { x, width, height: width / aspects[i] }
    x += width + FOOTER_LOGO_GAP_MM
    return slot
  })
}
