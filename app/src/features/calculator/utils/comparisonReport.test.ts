import { describe, it, expect } from 'vitest'
import { computeComparisonMetrics } from './comparisonMetrics'
import { buildComparisonReport } from './comparisonReport'
import { comparisonLabelsById } from './entryLabel'
import { dictionaries, interpolate, lookup, type DictKey, type Language } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

function entry(
  id: string,
  weightPerHectare: string,
  pricePerKg: string,
  germination = '100',
): ComparisonEntry {
  return {
    id,
    addedAt: 1,
    cultivarName: id,
    standardName: 'Revestida',
    form: {
      cultivarName: id,
      cultivarStandard: 'other',
      customPMS: '10',
      plantationMethod: 'throw',
      plantationLineSpacing: '',
      purityPoint: '100',
      viability: '100',
      germination,
      weightPerHectare,
      pricePerKg,
    },
    result: { pms: '10' },
  } as unknown as ComparisonEntry
}

const tFor =
  (language: Language) =>
  (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries[language], key), params)

const format = (_key: string, value: number) => value.toFixed(2)
const percent = (value: number) => `${value.toFixed(1)}%`

describe('buildComparisonReport', () => {
  it('names the winner and quantifies the stand', () => {
    const a = entry('Marandu', '4', '30')
    const b = entry('Mombaça', '4', '30', '50')
    const paragraphs = buildComparisonReport(computeComparisonMetrics(a, b, 'pt'), a, b, tFor('pt'), format, percent, comparisonLabelsById([a, b], tFor('pt'), 'pt'))

    expect(paragraphs[0]).toContain('Marandu')
    expect(paragraphs.join(' ')).toContain('Mombaça')
    // 400 000 − 200 000 plantas estabelecidas por hectare.
    expect(paragraphs.join(' ')).toContain('200000.00')
    // A vantagem é uma porcentagem: não pode usar o formato de contagem de plantas.
    expect(paragraphs.join(' ')).toContain('100.0%')
    expect(paragraphs.at(-1)).toBe(dictionaries.pt.comparison.reportConclusion)
    expect(paragraphs.join(' ')).not.toContain('{{')
  })

  it('adds the premium clause only when the agronomic winner also costs more per hectare', () => {
    // a vence no estande e no custo por 1 000 plantas e custa mais por hectare: a única
    // forma em que a cláusula cabe.
    const dearWinner = entry('Marandu', '4', '40')
    const cheapLoser = entry('Mombaça', '4', '30', '50')
    const withPremium = buildComparisonReport(
      computeComparisonMetrics(dearWinner, cheapLoser, 'pt'),
      dearWinner,
      cheapLoser,
      tFor('pt'),
      format,
      percent,
      comparisonLabelsById([dearWinner, cheapLoser], tFor('pt'), 'pt'),
    ).join(' ')
    expect(withPremium).toContain('Ainda que o investimento inicial')

    const cheapWinner = entry('Marandu', '4', '10')
    const dearLoser = entry('Mombaça', '4', '40', '50')
    const withoutPremium = buildComparisonReport(
      computeComparisonMetrics(cheapWinner, dearLoser, 'pt'),
      cheapWinner,
      dearLoser,
      tFor('pt'),
      format,
      percent,
      comparisonLabelsById([cheapWinner, dearLoser], tFor('pt'), 'pt'),
    ).join(' ')
    expect(withoutPremium).not.toContain('Ainda que o investimento inicial')
  })

  it('degrades to the neutral form on a tie', () => {
    const a = entry('Marandu', '4', '30')
    const b = entry('Mombaça', '4', '30')
    const paragraphs = buildComparisonReport(computeComparisonMetrics(a, b, 'pt'), a, b, tFor('pt'), format, percent, comparisonLabelsById([a, b], tFor('pt'), 'pt'))
    expect(paragraphs[0]).toBe(dictionaries.pt.comparison.reportTie)
  })

  it('produces non-empty, uninterpolated prose in all three languages', () => {
    const a = entry('Marandu', '4', '30')
    const b = entry('Mombaça', '4', '30', '50')
    for (const language of ['pt', 'en', 'es'] as Language[]) {
      const paragraphs = buildComparisonReport(
        computeComparisonMetrics(a, b, 'pt'),
        a,
        b,
        tFor(language),
        format,
      percent,
        comparisonLabelsById([a, b], tFor(language), language),
      )
      expect(paragraphs.length).toBeGreaterThan(2)
      expect(paragraphs.every((p) => p.trim().length > 0)).toBe(true)
      expect(paragraphs.join(' ')).not.toContain('{{')
    }
  })
})
