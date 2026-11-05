import type { PdfLayoutSpec } from './layout'

export interface LogoSlot {
  url: string | null
  // null: nada pode substituir este logo (o de um licenciado BRS), então o relatório é recusado.
  fallback: string | null
  // Para onde leva o clique no carimbo; o substituto tem site próprio.
  link?: string
  fallbackLink?: string
}

export interface LoadedLogo {
  dataUrl: string
  // De onde vieram os bytes: dois slots que caíram no substituto dividem uma fonte.
  source: string
  link?: string
}

/** Os logos que um relatório carimba, em ordem, ou null quando um sem substituto falhou. */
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

// Um carimbo por fonte distinta, em ordem: dois logos falhos não podem imprimir a Basso duas vezes.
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

// Uma altura para todo logo do rodapé, um logotipo largo limitado para não apertar a
// fileira, e a fileira encolhida à largura do conteúdo quando a página estreita não a comporta.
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
