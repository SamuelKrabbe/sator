import { describe, expect, it } from 'vitest'
import { dictionaries, interpolate, lookup, LOCALE_BY_LANGUAGE, type DictKey, type Language } from '@/i18n'
import type { ComparisonEntry, FormState, Result } from '@/features/calculator'
import { computeComparisonMetrics } from './comparisonMetrics'
import { comparisonLabelsById } from './entryLabel'
import { buildComparisonShareText, buildResultShareText } from './shareText'

const tFor =
  (language: Language) =>
  (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries[language], key), params)

const t = tFor('pt')
const locale = LOCALE_BY_LANGUAGE.pt

const form = (name: string, germination = '100'): FormState => ({
  cultivarName: name,
  cultivarStandard: 'other',
  customPMS: '10',
  plantationMethod: 'throw',
  plantationLineSpacing: '',
  purityPoint: '100',
  viability: '100',
  germination,
  weightPerHectare: '4',
  pricePerKg: '30',
})

const result: Result = {
  pureAndViableSeedsPerM2: '250',
  pureAndViableSeedsPerLinearM: '0',
  establishedPlantsPerM2: '200',
  establishedPlantsPerLinearM: '0',
  investmentPerHectare: '120',
  pms: '10',
}

describe('buildResultShareText', () => {
  const base = { form: form('Marandu'), result, standardName: 'Revestida', t, language: 'pt' as const, locale }

  it('names the cultivar, standard and method, then the results', () => {
    const text = buildResultShareText({ ...base, areaHa: null })
    const lines = text.split('\n')
    expect(lines[0]).toBe(dictionaries.pt.calculator.resultsTitle)
    expect(text).toContain('Cultivar: Marandu')
    expect(text).toContain('Padrão: Revestida')
    expect(text).toContain('Método de plantio: À lanço')
    expect(text).toContain('Sementes puras viáveis / m²: 250')
    expect(text).toContain('Plantas estabelecidas / m²: 200')
    expect(text).toContain('Investimento total / ha: R$')
  })

  it('adds the area totals only when an area is set', () => {
    expect(buildResultShareText({ ...base, areaHa: null })).not.toContain(dictionaries.pt.calculator.totalSeeds)
    const text = buildResultShareText({ ...base, areaHa: 10 })
    expect(text).toContain('Área (ha): 10')
    expect(text).toContain('Sementes totais: 40 Kg')
    expect(text).toContain('Investimento total: R$')
  })

  it('carries no link', () => {
    expect(buildResultShareText({ ...base, areaHa: 10 })).not.toContain('http')
  })
})

describe('buildComparisonShareText', () => {
  const entry = (id: string, germination?: string) =>
    ({
      id,
      addedAt: 1,
      cultivarName: id,
      standardName: 'Revestida',
      form: form(id, germination),
      result,
    }) as ComparisonEntry

  it('lists both entries and the report paragraphs', () => {
    const a = entry('Marandu')
    const b = entry('Mombaça', '50')
    const metrics = computeComparisonMetrics(a, b, 'pt')
    const labels = comparisonLabelsById([a, b], t, 'pt')
    const text = buildComparisonShareText({ a, b, metrics, labels, t, language: 'pt', locale })

    expect(text.split('\n')[0]).toBe(dictionaries.pt.comparison.title)
    expect(text).toContain('Marandu Revestida')
    expect(text).toContain('Mombaça Revestida')
    expect(text).toContain(dictionaries.pt.comparison.reportConclusion)
    expect(text).not.toContain('{{')
    expect(text).not.toContain('http')
  })

  it('lists the single entry when there is nothing to compare', () => {
    const a = entry('Marandu')
    const labels = comparisonLabelsById([a], t, 'pt')
    const text = buildComparisonShareText({ a, metrics: null, labels, t, language: 'pt', locale })
    expect(text).toContain('Marandu Revestida')
    expect(text).not.toContain(dictionaries.pt.comparison.reportConclusion)
  })
})
