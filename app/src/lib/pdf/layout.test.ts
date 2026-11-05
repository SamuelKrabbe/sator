import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_PDF_LAYOUT,
  PDF_LAYOUT_STORAGE_KEY,
  pdfLayoutSpec,
  readPdfLayout,
  withClientNotice,
  writePdfLayout,
} from './layout'

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
})

describe('readPdfLayout', () => {
  it('defaults to the phone page when nothing is stored', () => {
    expect(DEFAULT_PDF_LAYOUT).toBe('mobile')
    expect(readPdfLayout()).toBe('mobile')
  })

  it('falls back to the phone page for a stored value that is not a layout', () => {
    window.localStorage.setItem(PDF_LAYOUT_STORAGE_KEY, 'letter')

    expect(readPdfLayout()).toBe('mobile')
  })

  it('falls back to the phone page, and says so, when storage throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })

    expect(readPdfLayout()).toBe('mobile')
    expect(warn).toHaveBeenCalledOnce()
  })
})

describe('writePdfLayout', () => {
  it('keeps the choice on the device under sator-pdf-layout', () => {
    writePdfLayout('a4')

    expect(PDF_LAYOUT_STORAGE_KEY).toBe('sator-pdf-layout')
    expect(window.localStorage.getItem('sator-pdf-layout')).toBe('a4')
    expect(readPdfLayout()).toBe('a4')

    writePdfLayout('mobile')
    expect(readPdfLayout()).toBe('mobile')
  })

  it('reports a storage failure instead of swallowing it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })

    expect(() => writePdfLayout('a4')).not.toThrow()
    expect(warn).toHaveBeenCalledOnce()
  })
})

describe('pdfLayoutSpec', () => {
  it('is 105 x 187 mm for the phone, 9:16, with 8 mm side margins', () => {
    const spec = pdfLayoutSpec('mobile')

    expect(spec.format).toEqual([105, 187])
    expect(spec.pageWidth).toBe(105)
    expect(spec.pageHeight).toBe(187)
    expect(spec.marginX).toBe(8)
    expect(spec.contentWidth).toBe(89)
  })

  it('keeps A4 at 210 x 297 with its 14 mm margins', () => {
    const spec = pdfLayoutSpec('a4')

    expect(spec.format).toEqual([210, 297])
    expect(spec.marginX).toBe(14)
    expect(spec.contentWidth).toBe(182)
    expect(spec.watermark.targetArea).toBe(2200)
  })

  it('scales the watermark ink area by the ratio of the page areas and caps it to the content width', () => {
    const a4 = pdfLayoutSpec('a4')
    const mobile = pdfLayoutSpec('mobile')

    expect(mobile.watermark.targetArea).toBeCloseTo((a4.watermark.targetArea * (105 * 187)) / (210 * 297), 5)
    expect(mobile.watermark.maxWidth).toBeLessThanOrEqual(mobile.contentWidth)
  })

  it('sets no text on the phone below the M3 body-small size', () => {
    // 12sp na escala da página de celular (cerca de 1,2dp por pt) é 10pt.
    const sizes = Object.values(pdfLayoutSpec('mobile').font)

    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(10)
  })
})

describe('withClientNotice', () => {
  it.each(['mobile', 'a4'] as const)('leaves the %s page as it is when the report carries no client', (layout) => {
    const base = pdfLayoutSpec(layout)

    expect(base.footer.clientNotice).toBe(false)
    expect(withClientNotice(base, false)).toBe(base)
  })

  it.each(['mobile', 'a4'] as const)('grows the %s footer and its reserve by the notice lines, without touching the base spec', (layout) => {
    const base = pdfLayoutSpec(layout)
    const grown = withClientNotice(base, true)
    const extra = base.footer.noticeLines * base.leading.footer

    expect(base.footer.noticeLines).toBeGreaterThan(0)
    expect(grown.footer.clientNotice).toBe(true)
    expect(grown.footer.top).toBeCloseTo(base.footer.top + extra, 5)
    expect(grown.bottomReserve).toBeCloseTo(base.bottomReserve + extra, 5)
    expect(base.footer.clientNotice).toBe(false)
    expect(pdfLayoutSpec(layout).footer.top).toBe(base.footer.top)
  })
})
