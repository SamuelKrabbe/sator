import { describe, expect, it } from 'vitest'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { Result } from '@/features/calculator/types/spvCalculator'
import type { CalculationHistoryEntry, ComparisonHistoryEntry } from '../types'
import {
  historyClientLine,
  historyHeadline,
  historyResultLine,
  historyRowLabel,
  matchesHistoryQuery,
} from './historyRow'

const text = (key: DictKey, params?: Record<string, string | number>) =>
  interpolate(lookup(dictionaries.pt, key), params)

const result = {
  pureAndViableSeedsPerM2: '312',
  pureAndViableSeedsPerLinearM: '40',
  establishedPlantsPerM2: '90',
  establishedPlantsPerLinearM: '12',
  investmentPerHectare: '375',
  pms: '8',
} as Result

const base: CalculationHistoryEntry = {
  id: 'e1',
  sessionBrandId: 'brand-1',
  at: new Date(2026, 9, 18, 14, 5).getTime(),
  cultivarName: 'Marandu',
  standardName: 'Podium',
  form: { ...emptyForm, plantationMethod: 'throw', weightPerHectare: '4,2', cultivarStandard: 's1' },
  result,
}

const ctx = { t: text, locale: 'pt-BR', language: 'pt' as const }

function side(id: string, cultivarName: string, standardName: string, overrides: Partial<CalculationHistoryEntry['form']> = {}) {
  return {
    id,
    addedAt: 1,
    cultivarName,
    standardName,
    form: { ...base.form, cultivarName, ...overrides },
    result,
  }
}

function pair(
  a: ReturnType<typeof side>,
  b: ReturnType<typeof side>,
  overrides: Partial<ComparisonHistoryEntry> = {},
): ComparisonHistoryEntry {
  return {
    id: 'c1',
    sessionBrandId: 'brand-1',
    at: base.at,
    kind: 'comparison',
    frozenAt: base.at,
    entries: [a, b],
    ...overrides,
  }
}

describe('comparison row text', () => {
  const distinct = pair(side('a', 'Marandu', 'Podium'), side('b', 'Mombaça', 'Revestida'), {
    clientName: 'João Silva',
    farmName: 'Boa Vista',
  })
  const sameName = pair(
    side('a', 'Marandu', 'Podium', { pricePerKg: '30' }),
    side('b', 'Marandu', 'Revestida', { pricePerKg: '30' }),
  )
  const identical = pair(
    side('a', 'Marandu', 'Podium', { pricePerKg: '30' }),
    side('b', 'Marandu', 'Podium', { pricePerKg: '34' }),
  )

  it('headline names both cultivars', () => {
    expect(historyHeadline(distinct, ctx)).toBe('Marandu × Mombaça')
  })

  it('headline adds the standard when the cultivar names collide', () => {
    expect(historyHeadline(sameName, ctx)).toBe('Marandu Podium × Marandu Revestida')
  })

  it('headline of an identical pair repeats the full name, and the result line tells them apart', () => {
    expect(historyHeadline(identical, ctx)).toBe('Marandu Podium × Marandu Podium')
    expect(historyResultLine(identical, ctx)).toBe('Comparação · R$ 30,00/kg × R$ 34,00/kg')
  })

  it('result line is just the word for a pair that needs no telling apart', () => {
    expect(historyResultLine(distinct, ctx)).toBe('Comparação')
    expect(historyResultLine(sameName, ctx)).toBe('Comparação')
  })

  it('client line and row label read like a calculation row', () => {
    expect(historyClientLine(distinct, text)).toBe('João Silva — Boa Vista')
    expect(historyRowLabel(distinct, { ...ctx, time: '14:05' })).toBe(
      'Marandu × Mombaça, Comparação, João Silva — Boa Vista, 14:05',
    )
  })

  it('search finds either cultivar, either standard, the client and the farm', () => {
    const other = pair(side('a', 'Marandu', 'Podium'), side('b', 'Mombaça', '', { cultivarStandard: 'other' }), {
      clientName: 'João Silva',
      farmName: 'Fazenda Esperança',
    })

    expect(matchesHistoryQuery(other, 'mombaca', text)).toBe(true)
    expect(matchesHistoryQuery(other, 'marandu', text)).toBe(true)
    expect(matchesHistoryQuery(other, 'podium', text)).toBe(true)
    expect(matchesHistoryQuery(other, 'outro', text)).toBe(true)
    expect(matchesHistoryQuery(other, 'joao', text)).toBe(true)
    expect(matchesHistoryQuery(other, 'esperanca', text)).toBe(true)
    expect(matchesHistoryQuery(other, 'zuri', text)).toBe(false)
  })
})

describe('history row text', () => {
  it('headline joins cultivar and standard, and names the "other" standard', () => {
    expect(historyHeadline(base, ctx)).toBe('Marandu · Podium')
    expect(historyHeadline({ ...base, standardName: '', form: { ...base.form, cultivarStandard: 'other' } }, ctx)).toBe('Marandu · Outro')
    expect(historyHeadline({ ...base, standardName: '' }, ctx)).toBe('Marandu')
  })

  it('result line gives the SPV per unit and the weight', () => {
    expect(historyResultLine(base, ctx)).toBe('312 SPV/m² · 4,2 kg/ha')
  })

  it('result line uses the linear metre for an inline plantation', () => {
    const inline = { ...base, form: { ...base.form, plantationMethod: 'inline' as const } }

    expect(historyResultLine(inline, ctx)).toBe('40 SPV/m linear · 4,2 kg/ha')
  })

  it('a plant-target calculation leads with the target', () => {
    const target = { ...base, form: { ...base.form, quantityMode: 'target' as const, plantTarget: '30' } }

    expect(historyResultLine(target, ctx)).toBe('Meta 30 plantas/m² · 312 SPV/m² · 4,2 kg/ha')
  })

  it('client line is empty until a PDF froze the entry with a name', () => {
    expect(historyClientLine(base, text)).toBe('')
    expect(historyClientLine({ ...base, frozenAt: 1, clientName: 'João Silva', farmName: 'Boa Vista' }, text)).toBe('João Silva — Boa Vista')
    expect(historyClientLine({ ...base, frozenAt: 1, clientName: 'João Silva' }, text)).toBe('João Silva')
    expect(historyClientLine({ ...base, frozenAt: 1, farmName: 'Boa Vista' }, text)).toBe('Boa Vista')
  })

  it('the row label reads cultivar, standard, result, client and time', () => {
    const frozen = { ...base, frozenAt: 1, clientName: 'João Silva', farmName: 'Boa Vista' }

    expect(historyRowLabel(frozen, { ...ctx, time: '14:05' })).toBe(
      'Marandu · Podium, 312 SPV/m² · 4,2 kg/ha, João Silva — Boa Vista, 14:05',
    )
  })

  it('search matches cultivar, standard, client and farm without caring for accents or case', () => {
    const frozen = { ...base, frozenAt: 1, clientName: 'João Silva', farmName: 'Fazenda Esperança' }

    expect(matchesHistoryQuery(frozen, 'MARANDU', text)).toBe(true)
    expect(matchesHistoryQuery(frozen, 'podium', text)).toBe(true)
    expect(matchesHistoryQuery(frozen, 'joao', text)).toBe(true)
    expect(matchesHistoryQuery(frozen, 'esperanca', text)).toBe(true)
    expect(matchesHistoryQuery(frozen, 'mombaça', text)).toBe(false)
    expect(matchesHistoryQuery(frozen, '  ', text)).toBe(true)
  })
})
