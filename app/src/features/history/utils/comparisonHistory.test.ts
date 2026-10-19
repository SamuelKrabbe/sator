import { describe, expect, it } from 'vitest'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { ComparisonEntry } from '@/features/calculator/types/comparison'
import type { Result } from '@/features/calculator/types/spvCalculator'
import { buildComparisonHistoryEntry } from './comparisonHistory'

const side = (id: string, cultivarName: string): ComparisonEntry => ({
  id,
  addedAt: 1,
  cultivarName,
  standardName: 'Podium',
  form: { ...emptyForm, cultivarName },
  result: {} as Result,
})

const pair: [ComparisonEntry, ComparisonEntry] = [side('a', 'Marandu'), side('b', 'Mombaça')]

describe('buildComparisonHistoryEntry', () => {
  it('is a frozen comparison stamped with one instant and the brand', () => {
    const built = buildComparisonHistoryEntry('brand-1', pair, { clientName: 'João', farmName: 'Boa Vista' }, 500, 'id-1')

    expect(built).toEqual({
      id: 'id-1',
      sessionBrandId: 'brand-1',
      kind: 'comparison',
      at: 500,
      frozenAt: 500,
      clientName: 'João',
      farmName: 'Boa Vista',
      entries: pair,
    })
  })

  it('trims the names and leaves blank ones absent', () => {
    const built = buildComparisonHistoryEntry('brand-1', pair, { clientName: '  João  ', farmName: '   ' }, 1, 'id')

    expect(built.clientName).toBe('João')
    expect(built.farmName).toBeUndefined()
  })
})
