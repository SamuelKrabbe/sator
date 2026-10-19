import { describe, expect, it } from 'vitest'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { Result } from '@/features/calculator/types/spvCalculator'
import type { HistoryEntry } from '../types'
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

const base: HistoryEntry = {
  id: 'e1',
  sessionBrandId: 'brand-1',
  at: new Date(2026, 9, 18, 14, 5).getTime(),
  cultivarName: 'Marandu',
  standardName: 'Podium',
  form: { ...emptyForm, plantationMethod: 'throw', weightPerHectare: '4,2', cultivarStandard: 's1' },
  result,
}

const ctx = { t: text, locale: 'pt-BR', language: 'pt' as const }

describe('history row text', () => {
  it('headline joins cultivar and standard, and names the "other" standard', () => {
    expect(historyHeadline(base, text)).toBe('Marandu · Podium')
    expect(historyHeadline({ ...base, standardName: '', form: { ...base.form, cultivarStandard: 'other' } }, text)).toBe('Marandu · Outro')
    expect(historyHeadline({ ...base, standardName: '' }, text)).toBe('Marandu')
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
