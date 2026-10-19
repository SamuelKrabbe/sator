import { describe, expect, it } from 'vitest'
import { dictionaries, interpolate, lookup, LOCALE_BY_LANGUAGE, type DictKey, type Language } from '@/i18n'
import type { ComparisonEntry, FormState, Result } from '@/features/calculator'
import { computeComparisonMetrics } from './comparisonMetrics'
import { comparisonLabelsById } from './entryLabel'
import { buildComparisonPdfMessage, buildComparisonShareText, buildResultPdfMessage, buildResultShareText } from './shareText'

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
  quantityMode: 'weight',
  plantTarget: '',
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
    expect(text).toContain('Método de plantio: A lanço')
    expect(text).toContain('Sementes puras viáveis / m²: 250')
    expect(text).toContain('Plantas estabelecidas / m²: 200')
    expect(text).toContain('Investimento total / ha: R$')
  })

  it('adds the area totals only when an area is set', () => {
    expect(buildResultShareText({ ...base, areaHa: null })).not.toContain(dictionaries.pt.calculator.totalSeeds)
    const text = buildResultShareText({ ...base, areaHa: 10 })
    expect(text).toContain('Área (ha): 10')
    expect(text).toContain('Sementes totais: 40 kg')
    expect(text).toContain('Investimento total: R$')
  })

  it('prints the target and the required quantity only for a target-mode form', () => {
    const targeted = { ...form('Marandu'), quantityMode: 'target' as const, plantTarget: '30', weightPerHectare: '80,1' }
    const text = buildResultShareText({ ...base, form: targeted, areaHa: null })
    expect(text).toContain('Meta: 30 plantas / m²')
    expect(text).toContain('Quantidade necessária: 80,1 kg/ha')

    const plain = buildResultShareText({ ...base, areaHa: null })
    expect(plain).not.toContain('Meta')
    expect(plain).not.toContain('Quantidade necessária')
  })

  it('names the target per linear metre when inline', () => {
    const targeted = { ...form('Marandu'), plantationMethod: 'inline' as const, quantityMode: 'target' as const, plantTarget: '15', weightPerHectare: '80,1' }
    expect(buildResultShareText({ ...base, form: targeted, areaHa: null })).toContain('Meta: 15 plantas / m linear')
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

describe('buildResultPdfMessage', () => {
  const base = { form: form('Piatã Podium'), result, standardName: 'Revestida', areaHa: null, t, language: 'pt' as const, locale }

  it('greets the client, names the cultivar and method, then carries the summary', () => {
    const text = buildResultPdfMessage({ ...base, clientName: 'Fulano de tal' })
    expect(text.startsWith('Fulano de tal, segue a análise técnica da recomendação de plantio da cultivar Piatã Podium a lanço:\n\n')).toBe(true)
    expect(text.endsWith(buildResultShareText(base))).toBe(true)
  })

  it('says "em linha" for an inline form', () => {
    const inline = { ...form('Piatã Podium'), plantationMethod: 'inline' as const }
    expect(buildResultPdfMessage({ ...base, form: inline, clientName: 'Fulano de tal' })).toContain('Piatã Podium em linha:')
  })

  it('opens without a name when the client is blank', () => {
    const text = buildResultPdfMessage({ ...base, clientName: '   ' })
    expect(text.split('\n')[0]).toBe('Segue a análise técnica da recomendação de plantio da cultivar Piatã Podium a lanço:')
  })

  it('has copy in every language', () => {
    for (const language of ['en', 'es'] as const) {
      const text = buildResultPdfMessage({ ...base, t: tFor(language), language, locale: LOCALE_BY_LANGUAGE[language], clientName: 'Ana' })
      expect(text).toContain('Ana')
      expect(text).toContain('Piatã Podium')
      expect(text).not.toContain('{{')
    }
  })
})

describe('buildComparisonPdfMessage', () => {
  const entry = (id: string, method: 'throw' | 'inline' = 'throw') =>
    ({ id, addedAt: 1, cultivarName: id, standardName: 'Revestida', form: { ...form(id), plantationMethod: method }, result }) as ComparisonEntry

  const input = (a: ComparisonEntry, b: ComparisonEntry, clientName: string) => ({
    a,
    b,
    metrics: computeComparisonMetrics(a, b, 'pt'),
    labels: comparisonLabelsById([a, b], t, 'pt'),
    t,
    language: 'pt' as const,
    locale,
    clientName,
  })

  it('greets the client, names both cultivars and the shared method, then carries the summary', () => {
    const data = input(entry('BRS Zuri'), entry('Piatã'), 'Fulano de tal')
    const text = buildComparisonPdfMessage(data)
    expect(text.startsWith('Fulano de tal, segue a comparação técnica das cultivares BRS Zuri e Piatã a lanço:\n\n')).toBe(true)
    expect(text.endsWith(buildComparisonShareText(data))).toBe(true)
  })

  it('drops the method when the two differ, and the name when blank', () => {
    const text = buildComparisonPdfMessage(input(entry('BRS Zuri'), entry('Piatã', 'inline'), ''))
    expect(text.split('\n')[0]).toBe('Segue a comparação técnica das cultivares BRS Zuri e Piatã:')
  })
})
