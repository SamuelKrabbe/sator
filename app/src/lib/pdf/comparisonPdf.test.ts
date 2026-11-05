import { describe, it, expect, vi, beforeEach } from 'vitest'
import { buildCalculationTrace } from '@/features/calculator/utils/calculationTrace'
import { dictionaries, interpolate, lookup, LOCALE_BY_LANGUAGE, type DictKey } from '@/i18n'
import { buildComparisonPdfMessage } from '@/features/calculator/utils/shareText'
import { computeComparisonMetrics } from '@/features/calculator/utils/comparisonMetrics'
import { comparisonLabelsById } from '@/features/calculator/utils/entryLabel'
import type { ComparisonEntry } from '@/features/calculator'

// A moldura precisa de canvas, que o jsdom não tem; o testável é o texto montado:
// nome do arquivo, texto de compartilhamento e recusa.
const { drawWatermarksAndFooter } = vi.hoisted(() => ({
  drawWatermarksAndFooter: vi.fn(async () => true),
}))

// O jsPDF liga os métodos por instância, então um spy no protótipo não vê nada: envolve
// o `text` da própria instância, por onde o autoTable também escreve.
const written = vi.hoisted(() => [] as { text: string; y: number; left: number; right: number; page: number }[])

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
          written.push({ text: String(line), y, left, right: left + width, page: this.getCurrentPageInfo().pageNumber })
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

import { buildComparisonPdf } from './comparisonPdf'
import { pdfLayoutSpec } from './layout'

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
  it.each(['mobile', 'a4'] as const)('right-aligns each subject header over its column (%s)', async (layout) => {
    written.length = 0
    await buildComparisonPdf(a, b, { clientName: '', farmName: '' }, watermark, fallbacks, 'pt', undefined, layout)
    const headA = written.find((line) => line.text === 'Marandu' || line.text === 'Marandu Revestida')
    const costA = written.find((line) => line.text.startsWith('R$'))
    expect(headA!.right).toBeCloseTo(costA!.right, 0)
  })

  it('states the plant target only for the entry calculated from one', async () => {
    written.length = 0
    const targeted = { ...a, form: { ...a.form, quantityMode: 'target', plantTarget: '30' } } as ComparisonEntry
    await buildComparisonPdf(targeted, b, { clientName: '', farmName: '' }, watermark, fallbacks, 'pt')
    const texts = written.map((line) => line.text)

    expect(texts).toContain('30 plantas / m²')
    expect(texts.filter((text) => text === 'Meta')).toHaveLength(1)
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
      // A tabela de indicadores acima já imprime alguns dos mesmos rótulos.
      const text = all.slice(all.lastIndexOf(lookup(dictionaries[language], 'trace.title')))
      const dict = dictionaries[language]
      const locale = LOCALE_BY_LANGUAGE[language]

      expect(text.length).toBeGreaterThan(1)
      for (const entryUnderTest of [a, b]) {
        const trace = buildCalculationTrace(entryUnderTest, locale, language)
        for (const step of trace.steps) {
          // O autoTable quebra um rótulo, frase ou expressão longa em várias linhas escritas.
          const joined = text.join(' ')
          expect(joined).toContain(lookup(dict, step.labelKey))
          expect(joined).toContain(lookup(dict, step.helpKey))
          expect(joined).toContain(step.expression)
        }
      }
      // Um bloco por entrada: cada passo aparece uma vez para A e uma para B.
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
      // Espaço da última linha do nome ao passo abaixo, supondo a entrelinha 1,15 do jsPDF em 11pt.
      async function gapBelowName(subject: ComparisonEntry) {
        written.length = 0
        await buildComparisonPdf(subject, b, { clientName: '', farmName: '' }, watermark, fallbacks, 'pt', undefined, 'a4')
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

  describe('page layout', () => {
    const noClient = { clientName: '', farmName: '' }
    const longName = 'Brachiaria brizantha cv. Marandu '.repeat(4).trim()

    it('is a 105 x 187 mm phone page unless told otherwise', async () => {
      const built = await buildComparisonPdf(a, b, noClient, watermark, fallbacks, 'pt')

      expect(built?.doc.internal.pageSize.width).toBeCloseTo(105)
      expect(built?.doc.internal.pageSize.height).toBeCloseTo(187)
    })

    it('keeps A4 for printing', async () => {
      const built = await buildComparisonPdf(a, b, noClient, watermark, fallbacks, 'pt', undefined, 'a4')

      expect(built?.doc.internal.pageSize.width).toBeCloseTo(210)
      expect(built?.doc.internal.pageSize.height).toBeCloseTo(297)
    })

    it('starts the indicator table on page 1 when its head and first row fit, even if the whole table does not', async () => {
      written.length = 0
      await buildComparisonPdf(entry('Brachiaria brizantha cv. Marandu Premium', '4'), b, noClient, watermark, fallbacks, 'pt')

      const title = lookup(dictionaries.pt, 'comparison.indicatorsTitle')
      expect(written.find((line) => line.text === title)?.page).toBe(1)
      expect(written.find((line) => line.text.startsWith('Custo por'))?.page).toBe(1)
    })

    it.each(['mobile', 'a4'] as const)('names the indicator table once, in its section title and not again in its head (%s)', async (layout) => {
      written.length = 0
      await buildComparisonPdf(a, b, noClient, watermark, fallbacks, 'pt', undefined, layout)

      const title = lookup(dictionaries.pt, 'comparison.indicatorsTitle')
      expect(written.filter((line) => line.text === title)).toHaveLength(1)
    })

    it.each(['mobile', 'a4'] as const)('writes nothing past the content width in %s for a long cultivar name', async (layout) => {
      const spec = pdfLayoutSpec(layout)
      written.length = 0
      await buildComparisonPdf(entry(longName, '4'), b, noClient, watermark, fallbacks, 'pt', undefined, layout)

      expect(written.some((line) => line.text.includes('Marandu'))).toBe(true)
      for (const line of written) {
        expect(line.left, line.text).toBeGreaterThanOrEqual(spec.marginX - 0.5)
        expect(line.right, line.text).toBeLessThanOrEqual(spec.pageWidth - spec.marginX + 0.5)
      }
    })

    it('breaks a hyphenated name that has no space to wrap at', async () => {
      const spec = pdfLayoutSpec('mobile')
      written.length = 0
      await buildComparisonPdf(entry('Brachiaria-brizantha-cv-Marandu-Premium-Selecionada', '4'), b, noClient, watermark, fallbacks, 'pt')

      for (const line of written) expect(line.right, line.text).toBeLessThanOrEqual(spec.pageWidth - spec.marginX + 0.5)
    })

    it('paginates by the phone page: no line sits in the footer zone', async () => {
      const spec = pdfLayoutSpec('mobile')
      written.length = 0
      await buildComparisonPdf(a, b, noClient, watermark, fallbacks, 'pt')

      for (const line of written) expect(line.y, line.text).toBeLessThanOrEqual(spec.pageHeight - spec.footer.top)
    })
  })
})

describe('buildComparisonPdf share message', () => {
  it('is the client message built from the same two entries', async () => {
    const t = (key: DictKey, params?: Record<string, string | number>) => interpolate(lookup(dictionaries.pt, key), params)
    const built = await buildComparisonPdf(a, b, { clientName: 'Ana', farmName: '' }, watermark, fallbacks, 'pt')
    expect(built?.shareText).toBe(
      buildComparisonPdfMessage({
        a,
        b,
        metrics: computeComparisonMetrics(a, b, 'pt'),
        labels: comparisonLabelsById([a, b], t, 'pt'),
        t,
        language: 'pt',
        locale: LOCALE_BY_LANGUAGE.pt,
        clientName: 'Ana',
      }),
    )
  })
})

describe('buildComparisonPdf client notice', () => {
  const footerSpec = () => drawWatermarksAndFooter.mock.calls[0] as unknown as [unknown, unknown, unknown, unknown, ReturnType<typeof pdfLayoutSpec>]

  it.each(['mobile', 'a4'] as const)('asks the footer for the privacy notice in %s when the report names a client or farm', async (layout) => {
    for (const client of [{ clientName: 'João', farmName: '' }, { clientName: '', farmName: 'Boa Vista' }]) {
      drawWatermarksAndFooter.mockClear()
      await buildComparisonPdf(a, b, client, watermark, fallbacks, 'pt', undefined, layout)

      expect(footerSpec()[4].footer.clientNotice).toBe(true)
      expect(footerSpec()[4].bottomReserve).toBeGreaterThan(pdfLayoutSpec(layout).bottomReserve)
    }
  })

  it.each(['mobile', 'a4'] as const)('adds no notice in %s to a report with no client and no farm', async (layout) => {
    await buildComparisonPdf(a, b, { clientName: '', farmName: ' ' }, watermark, fallbacks, 'pt', undefined, layout)

    expect(footerSpec()[4]).toEqual(pdfLayoutSpec(layout))
  })
})
