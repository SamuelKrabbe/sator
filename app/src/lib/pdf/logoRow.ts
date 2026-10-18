import type { PdfLayoutSpec } from './layout'

export interface LogoSlot {
  url: string | null
  // null: nothing may stand in for this logo (a BRS licence holder's), so the report is refused.
  fallback: string | null
  // Where clicking the stamp leads; the stand-in has its own site.
  link?: string
  fallbackLink?: string
}

export interface LoadedLogo {
  dataUrl: string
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
        loaded.push({ dataUrl: await fetchImage(slot.url), source: slot.url, link: slot.link })
        continue
      } catch (e) {
        console.warn(`Could not load logo ${slot.url}:`, e)
      }
    }
    if (slot.fallback === null) return null
    try {
      loaded.push({ dataUrl: await fetchImage(slot.fallback), source: slot.fallback, link: slot.fallbackLink })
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

export interface FooterSlot {
  x: number
  width: number
  height: number
}

// One height for every footer logo, a wide wordmark capped so it cannot crowd the row,
// and the whole row shrunk to the content width when a narrow page cannot hold it.
export function layoutFooterLogos(aspects: number[], layout: PdfLayoutSpec): FooterSlot[] {
  const { logoHeight, logoMaxWidth, logoGap } = layout.footer
  const widths = aspects.map((a) => Math.min(logoHeight * a, logoMaxWidth))
  const gaps = Math.max(0, widths.length - 1) * logoGap
  const natural = widths.reduce((sum, w) => sum + w, 0) + gaps
  const scale = Math.min(1, layout.contentWidth / natural)
  const total = natural * scale
  let x = (layout.pageWidth - total) / 2
  return widths.map((naturalWidth, i) => {
    const width = naturalWidth * scale
    const slot = { x, width, height: width / aspects[i] }
    x += width + logoGap * scale
    return slot
  })
}
