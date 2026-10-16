import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ComparisonEntry } from '@/features/calculator'

// The chrome needs canvas, which jsdom lacks; what is testable is the assembled
// prose — filename, share text and refusal.
const { drawWatermarksAndFooter } = vi.hoisted(() => ({
  drawWatermarksAndFooter: vi.fn(async () => true),
}))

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

const watermark = { partnerLogoUrl: '', partnerBrandLogoUrl: '', partnerLogoPlate: 'light' as const, partnerBrandLogoPlate: 'light' as const }
const fallbacks = { partnerLogo: null, partnerBrandLogo: null }

const a = entry('Marandu', '4')
const b = entry('Mombaça', '4', '50')

beforeEach(() => {
  drawWatermarksAndFooter.mockClear()
  drawWatermarksAndFooter.mockResolvedValue(true)
})

describe('buildComparisonPdf', () => {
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
})
