import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FormState, Result } from '@/features/calculator'
import type { CultivarDetailsResponse } from '@/features/cultivars'

// A moldura precisa de canvas, que o jsdom não tem; o testável é a página e o texto
// que o builder monta.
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

import { dictionaries, interpolate, lookup, LOCALE_BY_LANGUAGE, type DictKey } from '@/i18n'
import { buildResultPdfMessage } from '@/features/calculator/utils/shareText'
import { copyShareMessage, downloadPdfWithMessage, shareOrDownloadPdf, standardLabel, buildPdfDocument, type BuiltPdf } from './pdf'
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

describe('buildPdfDocument cultivar profile', () => {
  const details: CultivarDetailsResponse = {
    id: 'details-1',
    cultivar_id: 'cultivar-1',
    uses: ['pastejo', 'feno'],
    growth_cycle: 'perene',
    fertility_requirement: 4,
    drought_tolerance: 3,
    seeding_rate_kg_spv_ha: { lower: '3', upper: '4' },
    sources: [{ type: 'embrapa', title: 'Pasto Certo', url: null, checked_on: '2026-10-01' }],
  }

  const buildWith = (d: CultivarDetailsResponse | null) => {
    written.length = 0
    return buildPdfDocument(result, form('Marandu'), noClient, watermark, fallbacks, 'pt', [], area, undefined, 'a4', d)
  }

  it('carries the at-a-glance facts that have a value, and where they came from', async () => {
    await buildWith(details)
    const texts = written.map((line) => line.text)

    expect(texts).toContain('Sobre a cultivar')
    expect(texts).toContain('Pastejo, Feno')
    expect(texts).toContain('Perene')
    expect(texts).toContain('Média/alta')
    expect(texts).toContain('3 a 4 kg SPV/ha')
    expect(texts).not.toContain('Tolerância ao frio')
    expect(texts).toContain('Fonte: Embrapa – Pasto Certo, consultado em 10/2026')
  })

  it('cites every source on one line when there are several', async () => {
    await buildWith({
      ...details,
      sources: [
        { type: 'embrapa', title: 'Pasto Certo', url: null, checked_on: '2026-10-01' },
        { type: 'other', title: 'Boletim Matsuda', url: null, checked_on: null },
        { type: 'unipasto', title: null, url: null, checked_on: '2026-09-15' },
      ],
    })

    expect(written.map((line) => line.text)).toContain(
      'Fontes: Embrapa – Pasto Certo (10/2026); Boletim Matsuda; Unipasto (09/2026)',
    )
  })

  it('cites nothing for a record cached before sources existed', async () => {
    await buildWith({ ...details, sources: undefined })

    expect(written.map((line) => line.text).some((text) => text.startsWith('Fonte'))).toBe(false)
  })

  it('leaves the block out for a cultivar with no profile', async () => {
    await buildWith(null)
    expect(written.map((line) => line.text)).not.toContain('Sobre a cultivar')

    await buildWith({ id: 'old', cultivar_id: 'cultivar-1' })
    expect(written.map((line) => line.text)).not.toContain('Sobre a cultivar')
  })

  // Um perfil completo não cabe nos 21mm livres do A4 de uma página; continua como no celular.
  it('flows a full profile on clear of the footer and inside the margins', async () => {
    const spec = pdfLayoutSpec('a4')
    await buildWith({ ...details, waterlogging_tolerance: 2, cold_tolerance: 1, spittlebug_resistance: 5 })

    for (const line of written) {
      expect(line.y, line.text).toBeLessThanOrEqual(spec.pageHeight - spec.footer.top)
      expect(line.right, line.text).toBeLessThanOrEqual(spec.pageWidth - spec.marginX + 0.5)
    }
  })
})

describe('buildPdfDocument share message', () => {
  it('is the client message built from the same form, result and area', async () => {
    const t = (key: DictKey, params?: Record<string, string | number>) => interpolate(lookup(dictionaries.pt, key), params)
    const built = await buildPdfDocument(result, form('Marandu'), { clientName: 'Ana', farmName: '' }, watermark, fallbacks, 'pt', [], area)
    expect(built?.shareText).toBe(
      buildResultPdfMessage({
        form: form('Marandu'),
        result,
        standardName: standardLabel(form('Marandu'), [], t),
        areaHa: area.areaHa,
        t,
        language: 'pt',
        locale: LOCALE_BY_LANGUAGE.pt,
        clientName: 'Ana',
      }),
    )
  })
})

describe('the message copied with a delivered PDF', () => {
  const calls: string[] = []
  const built = {
    doc: { output: () => new Blob(['pdf']) },
    filename: 'r.pdf',
    shareTitle: 'Sator',
    shareText: 'Ana, segue a análise',
  } as unknown as BuiltPdf

  function stub({ write, share }: { write?: () => Promise<void>; share?: () => Promise<void> } = {}) {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn(async (text: string) => { calls.push(`copy:${text}`); await write?.() }) },
      configurable: true,
    })
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    Object.defineProperty(navigator, 'share', {
      value: vi.fn(async () => { calls.push('share'); await share?.() }),
      configurable: true,
    })
  }

  beforeEach(() => {
    calls.length = 0
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { calls.push('download') })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'clipboard')
    Reflect.deleteProperty(navigator, 'canShare')
    Reflect.deleteProperty(navigator, 'share')
  })

  // Uma escrita sem await que resolve depois de o share sheet tomar o foco é rejeitada.
  it('copies the message before the share sheet opens', async () => {
    stub()
    await expect(shareOrDownloadPdf(built)).resolves.toEqual({ outcome: 'shared', messageCopied: true })
    expect(calls).toEqual(['copy:Ana, segue a análise', 'share'])
  })

  it('still shares when the copy is refused', async () => {
    stub({ write: async () => { throw new DOMException('Document is not focused.', 'NotAllowedError') } })
    await expect(shareOrDownloadPdf(built)).resolves.toEqual({ outcome: 'shared', messageCopied: false })
    expect(calls).toContain('share')
  })

  it('reports a dismissed share sheet as cancelled', async () => {
    stub({ share: async () => { throw new DOMException('dismissed', 'AbortError') } })
    await expect(shareOrDownloadPdf(built)).resolves.toEqual({ outcome: 'cancelled', messageCopied: true })
  })

  it('gives up on a copy that hangs past a second', async () => {
    vi.useFakeTimers()
    stub({ write: () => new Promise<void>(() => {}) })
    const copied = copyShareMessage('x')
    await vi.advanceTimersByTimeAsync(1000)
    await expect(copied).resolves.toBe(false)
  })

  it('copies on a download too', async () => {
    stub()
    await expect(downloadPdfWithMessage(built)).resolves.toEqual({ messageCopied: true })
    expect(calls).toEqual(['copy:Ana, segue a análise', 'download'])
  })
})

describe('buildPdfDocument client notice', () => {
  const footerSpec = () => drawWatermarksAndFooter.mock.calls[0] as unknown as [unknown, unknown, unknown, unknown, ReturnType<typeof pdfLayoutSpec>]

  it.each(['mobile', 'a4'] as const)('asks the footer for the privacy notice in %s when the report names a client or farm', async (layout) => {
    for (const client of [{ clientName: 'João', farmName: '' }, { clientName: '', farmName: 'Boa Vista' }]) {
      drawWatermarksAndFooter.mockClear()
      await buildPdfDocument(result, form('Marandu'), client, watermark, fallbacks, 'pt', [], area, undefined, layout)

      expect(footerSpec()[4].footer.clientNotice).toBe(true)
      expect(footerSpec()[4].footer.top).toBeGreaterThan(pdfLayoutSpec(layout).footer.top)
    }
  })

  it.each(['mobile', 'a4'] as const)('adds no notice in %s to a report with no client and no farm', async (layout) => {
    await buildPdfDocument(result, form('Marandu'), { clientName: ' ', farmName: '' }, watermark, fallbacks, 'pt', [], area, undefined, layout)

    expect(footerSpec()[4]).toEqual(pdfLayoutSpec(layout))
  })

  it('keeps every line clear of the taller footer when a client is named', async () => {
    written.length = 0
    await buildPdfDocument(result, form('Marandu'), { clientName: 'João', farmName: 'Boa Vista' }, watermark, fallbacks, 'pt', [], area)
    const spec = footerSpec()[4]

    for (const line of written) expect(line.y, line.text).toBeLessThanOrEqual(spec.pageHeight - spec.footer.top)
  })
})
