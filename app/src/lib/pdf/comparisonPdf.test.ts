import { describe, it, expect, vi, beforeEach } from 'vitest'
import { buildCalculationTrace } from '@/features/calculator/utils/calculationTrace'
import { dictionaries, lookup, LOCALE_BY_LANGUAGE } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

// The chrome needs canvas, which jsdom lacks; what is testable is the assembled
// prose — filename, share text and refusal.
const { drawWatermarksAndFooter } = vi.hoisted(() => ({
  drawWatermarksAndFooter: vi.fn(async () => true),
}))

// jsPDF binds its methods per instance, so a prototype spy sees nothing: wrap the
// instance's own `text`, which autoTable also writes through.
const written = vi.hoisted(() => [] as { text: string; x: number; y: number }[])

vi.mock('jspdf', async () => {
  const actual = await vi.importActual<typeof import('jspdf')>('jspdf')
  class RecordingPdf extends actual.jsPDF {
    constructor(...args: ConstructorParameters<typeof actual.jsPDF>) {
      super(...args)
      const original = this.text.bind(this)
      this.text = ((text: string | string[], x: number, y: number, ...rest: unknown[]) => {
        ;[text].flat().forEach((line) => written.push({ text: String(line), x, y }))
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

import { buildComparisonPdf } from './comparisonPdf'

function entry(cultivarName: string, weightPerHectare: string, germination = '100'): ComparisonEntry {
  return {
    id: cultivarName,
    addedAt: 1,
    cultivarName,
    standardName: 'Revestida',
    form: {
      cultivarName,
      cultivarStandard: 'other',
      customPMS: '10',
      plantationMethod: 'throw',
      plantationLineSpacing: '',
      purityPoint: '100',
      viability: '100',
      germination,
      weightPerHectare,
      pricePerKg: '30',
    },
    result: { pms: '10' },
  } as unknown as ComparisonEntry
}

const watermark = { partnerLogoUrl: '', partnerBrandLogoUrl: '' }
const fallbacks = { partnerLogo: null, partnerBrandLogo: null }

const a = entry('Marandu', '4')
const b = entry('Mombaça', '4', '50')

beforeEach(() => {
  drawWatermarksAndFooter.mockClear()
  drawWatermarksAndFooter.mockResolvedValue(true)
})

describe('buildComparisonPdf', () => {
  it('right-aligns each subject header over its right-aligned column', async () => {
    written.length = 0
    await buildComparisonPdf(a, b, { clientName: '', farmName: '' }, watermark, fallbacks, 'pt')
    const head = written.find((line) => line.text === 'Marandu Revestida')
    // Margin, label column and head padding: where a left-aligned header would start.
    const leftAligned = 14 + 82 + 2.5
    expect(head!.x).toBeGreaterThan(leftAligned + 1)
  })

  it('names the file after both subjects when no client was given', async () => {
    const built = await buildComparisonPdf(a, b, { clientName: '', farmName: '' }, watermark, fallbacks, 'pt')

    expect(built?.filename).toContain('comparacao')
    expect(built?.filename).toContain('Marandu-x-Mombaca')
    expect(built?.filename.endsWith('.pdf')).toBe(true)
  })

  it('prefers the client and farm over the subjects in the filename', async () => {
    const built = await buildComparisonPdf(
      a,
      b,
      { clientName: 'João Silva', farmName: 'Fazenda Boa Vista' },
      watermark,
      fallbacks,
      'pt',
    )

    expect(built?.filename).toContain('Joao-Silva')
    expect(built?.filename).toContain('Fazenda-Boa-Vista')
    expect(built?.filename).not.toContain('Marandu')
  })

  it('drops a client or farm name that sanitizes to nothing instead of leaving an empty segment', async () => {
    const onlyFarm = await buildComparisonPdf(a, b, { clientName: '!!!', farmName: 'Fazenda Boa Vista' }, watermark, fallbacks, 'pt')
    const onlyClient = await buildComparisonPdf(a, b, { clientName: 'João Silva', farmName: '???' }, watermark, fallbacks, 'pt')
    const neither = await buildComparisonPdf(a, b, { clientName: '!!!', farmName: '' }, watermark, fallbacks, 'pt')

    expect(onlyFarm?.filename).toMatch(/_comparacao_Fazenda-Boa-Vista_\d{2}-\d{2}-\d{4}\.pdf$/)
    expect(onlyClient?.filename).toMatch(/_comparacao_Joao-Silva_\d{2}-\d{2}-\d{4}\.pdf$/)
    expect(neither?.filename).toContain('Marandu-x-Mombaca')
    for (const built of [onlyFarm, onlyClient, neither]) expect(built?.filename).not.toMatch(/__/)
  })

  it('interpolates the share text in every language', async () => {
    for (const language of ['pt', 'en', 'es'] as const) {
      const built = await buildComparisonPdf(a, b, { clientName: '', farmName: '' }, watermark, fallbacks, language)

      expect(built?.shareText).toContain('Marandu')
      expect(built?.shareText).toContain('Mombaça')
      expect(built?.shareText).not.toContain('{{')
    }
  })

  it('returns null rather than a mis-branded document when the watermark is refused', async () => {
    drawWatermarksAndFooter.mockResolvedValue(false)

    const built = await buildComparisonPdf(a, b, { clientName: '', farmName: '' }, watermark, fallbacks, 'pt')

    expect(built).toBeNull()
  })

  describe('calculation trace appendix', () => {
    async function writtenText(language: 'pt' | 'en' | 'es') {
      written.length = 0
      const built = await buildComparisonPdf(a, b, { clientName: '', farmName: '' }, watermark, fallbacks, language)
      return {
        written: [...written],
        pages: built?.doc.getNumberOfPages() ?? 0,
        height: built?.doc.internal.pageSize.height ?? 0,
      }
    }

    it.each(['pt', 'en', 'es'] as const)('derives both entries step by step in %s', async (language) => {
      const { written } = await writtenText(language)
      const all = written.map((line) => line.text)
      // The indicator table above already prints some of the same labels.
      const text = all.slice(all.lastIndexOf(lookup(dictionaries[language], 'trace.title')))
      const dict = dictionaries[language]
      const locale = LOCALE_BY_LANGUAGE[language]

      expect(text.length).toBeGreaterThan(1)
      for (const entryUnderTest of [a, b]) {
        const trace = buildCalculationTrace(entryUnderTest, locale, language)
        for (const step of trace.steps) {
          expect(text).toContain(lookup(dict, step.labelKey))
          // autoTable wraps a long sentence over several written lines.
          expect(text.join(' ')).toContain(lookup(dict, step.helpKey))
          expect(text).toContain(step.expression)
        }
      }
      // One block per entry: each step appears once for A and once for B.
      const plantsPerM2 = lookup(dict, 'trace.plantsPerM2')
      expect(text.filter((line) => line === plantsPerM2)).toHaveLength(2)
    })

    it('puts the appendix after the report and keeps every line on the page', async () => {
      const { written, pages, height } = await writtenText('pt')
      const titleAt = written.map((line) => line.text).lastIndexOf(lookup(dictionaries.pt, 'trace.title'))
      const reportAt = written.map((line) => line.text).indexOf(lookup(dictionaries.pt, 'comparison.reportTitle'))

      expect(reportAt).toBeGreaterThanOrEqual(0)
      expect(titleAt).toBeGreaterThan(reportAt)
      expect(pages).toBeGreaterThan(1)
      for (const line of written) expect(line.y).toBeLessThan(height - 10)
    })

    it('keeps a subject name that wraps clear of its first step', async () => {
      const firstLabel = lookup(dictionaries.pt, buildCalculationTrace(a, LOCALE_BY_LANGUAGE.pt, 'pt').steps[0].labelKey)
      // Space from the name's last line to the step below it, assuming jsPDF's 1.15 leading at 11pt.
      async function gapBelowName(subject: ComparisonEntry) {
        written.length = 0
        await buildComparisonPdf(subject, b, { clientName: '', farmName: '' }, watermark, fallbacks, 'pt')
        const titleAt = written.map((line) => line.text).lastIndexOf(lookup(dictionaries.pt, 'trace.title'))
        const labelAt = written.findIndex((line, i) => i > titleAt && line.text === firstLabel)
        let nameAt = labelAt - 1
        while (written[nameAt - 1].y === written[labelAt - 1].y) nameAt--
        const nameLines = labelAt - nameAt
        return written[labelAt].y - (written[nameAt].y + (nameLines - 1) * 11 * 1.15 * (25.4 / 72))
      }

      const short = await gapBelowName(a)
      const long = await gapBelowName(entry('Brachiaria brizantha cv. Marandu '.repeat(4).trim(), '4'))

      expect(long).toBeGreaterThanOrEqual(short - 0.5)
    })
  })
})
