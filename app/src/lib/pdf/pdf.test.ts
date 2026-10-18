import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FormState, Result } from '@/features/calculator'

// The chrome needs canvas, which jsdom lacks; what is testable is the page and the text
// the builder lays out.
const { drawWatermarksAndFooter } = vi.hoisted(() => ({
  drawWatermarksAndFooter: vi.fn(async () => true),
}))

const written = vi.hoisted(() => [] as { text: string; y: number; left: number; right: number }[])

vi.mock('jspdf', async () => {
  const actual = await vi.importActual<typeof import('jspdf')>('jspdf')
  class RecordingPdf extends actual.jsPDF {
    constructor(...args: ConstructorParameters<typeof actual.jsPDF>) {
      super(...args)
      const original = this.text.bind(this)
      this.text = ((text: string | string[], x: number, y: number, ...rest: unknown[]) => {
        const align = (rest[0] as { align?: string } | undefined)?.align ?? 'left'
        ;[text].flat().forEach((line) => {
          const width = this.getTextWidth(String(line))
          const left = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x
          written.push({ text: String(line), y, left, right: left + width })
        })
        return (original as (...a: unknown[]) => unknown)(text, x, y, ...rest)
      }) as typeof this.text
    }
  }
  return { ...actual, default: RecordingPdf, jsPDF: RecordingPdf }
})

vi.mock('./chrome', () => ({
  PDF_COLORS: {
    primary: [0, 0, 0],
    primaryDark: [0, 0, 0],
    accent: [0, 0, 0],
    neutral: [0, 0, 0],
    neutralMedium: [0, 0, 0],
    text: [0, 0, 0],
    textLight: [0, 0, 0],
    white: [255, 255, 255],
  },
  drawHeader: () => ({ headerHeight: 50, dateStr: '15 de agosto de 2026', timeStr: '09:00', now: new Date() }),
  drawWatermarksAndFooter,
}))

import { buildPdfDocument } from './pdf'
import { pdfLayoutSpec, type PdfLayout } from './layout'

const watermark = { partnerLogoUrl: '', partnerBrandLogoUrl: '' }
const fallbacks = { partnerLogo: null, partnerBrandLogo: null }
const noClient = { clientName: '', farmName: '' }

function form(cultivarName: string, target?: string): FormState {
  return {
    quantityMode: target ? 'target' : 'weight',
    plantTarget: target ?? '',
    cultivarName,
    cultivarStandard: 'other',
    customPMS: '10',
    plantationMethod: 'throw',
    plantationLineSpacing: '',
    purityPoint: '98',
    viability: '95',
    germination: '90',
    weightPerHectare: '12',
    pricePerKg: '30',
  }
}

const result: Result = {
  pureAndViableSeedsPerM2: '800',
  pureAndViableSeedsPerLinearM: '80',
  establishedPlantsPerM2: '400',
  establishedPlantsPerLinearM: '40',
  investmentPerHectare: '360',
  pms: '10',
}

const area = { areaHa: 120, totalSeeds: 1440, totalInvestment: 43200 }

async function build(cultivarName: string, layout?: PdfLayout, target?: string) {
  written.length = 0
  return buildPdfDocument(result, form(cultivarName, target), noClient, watermark, fallbacks, 'pt', [], area, undefined, layout)
}

beforeEach(() => {
  drawWatermarksAndFooter.mockClear()
})

describe('buildPdfDocument page layout', () => {
  it('is a 105 x 187 mm phone page unless told otherwise', async () => {
    const built = await build('Marandu')

    expect(built?.doc.internal.pageSize.width).toBeCloseTo(105)
    expect(built?.doc.internal.pageSize.height).toBeCloseTo(187)
  })

  it('keeps A4 for printing', async () => {
    const built = await build('Marandu', 'a4')

    expect(built?.doc.internal.pageSize.width).toBeCloseTo(210)
    expect(built?.doc.internal.pageSize.height).toBeCloseTo(297)
    expect(built?.doc.getNumberOfPages()).toBe(1)
  })

  it('hands the chrome the layout it is drawn on', async () => {
    await build('Marandu')

    expect(drawWatermarksAndFooter.mock.calls[0]).toContainEqual(pdfLayoutSpec('mobile'))
  })

  it.each(['mobile', 'a4'] as const)('writes nothing past the content width in %s for a long cultivar name', async (layout) => {
    const spec = pdfLayoutSpec(layout)
    await build('Brachiaria brizantha cv. Marandu Premium Selecionada Especial', layout)

    expect(written.some((line) => line.text.includes('Marandu'))).toBe(true)
    for (const line of written) {
      expect(line.left, line.text).toBeGreaterThanOrEqual(spec.marginX - 0.5)
      expect(line.right, line.text).toBeLessThanOrEqual(spec.pageWidth - spec.marginX + 0.5)
    }
  })

  it('flows onto more pages on the phone and keeps every line clear of the footer', async () => {
    const spec = pdfLayoutSpec('mobile')
    const built = await build('Marandu')

    expect(built?.doc.getNumberOfPages()).toBeGreaterThan(1)
    for (const line of written) expect(line.y, line.text).toBeLessThanOrEqual(spec.pageHeight - spec.footer.top)
  })

  it('states the plant target a reverse calculation started from, and only then', async () => {
    await build('Marandu', undefined, '30')
    expect(written.map((line) => line.text)).toContain('30 plantas / m²')

    await build('Marandu')
    expect(written.map((line) => line.text)).not.toContain('Meta')
  })
})
