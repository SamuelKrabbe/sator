import { describe, expect, it } from 'vitest'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { Result } from '@/features/calculator/types/spvCalculator'
import type { HistoryEntry } from '../types'
import { recentCultivarNames } from './recentCultivars'

const entry = (cultivarName: string, at: number): HistoryEntry => ({
  id: `${cultivarName}-${at}`,
  sessionBrandId: 'brand-1',
  at,
  cultivarName,
  standardName: 'Podium',
  form: { ...emptyForm, cultivarName },
  result: {} as Result,
})

const catalogue = new Set(['Marandu', 'Piatã', 'Mombaça', 'Zuri', 'Xaraés'])

describe('recentCultivarNames', () => {
  it('lists each cultivar once, newest first', () => {
    const entries = [entry('Marandu', 5), entry('Piatã', 4), entry('Marandu', 3)]

    expect(recentCultivarNames(entries, catalogue)).toEqual(['Marandu', 'Piatã'])
  })

  it('caps the list at three', () => {
    const entries = ['Marandu', 'Piatã', 'Mombaça', 'Zuri'].map((name, index) => entry(name, 10 - index))

    expect(recentCultivarNames(entries, catalogue)).toEqual(['Marandu', 'Piatã', 'Mombaça'])
  })

  it('skips a name that is no longer in the catalogue', () => {
    const entries = [entry('Removida', 5), entry('Marandu', 4)]

    expect(recentCultivarNames(entries, catalogue)).toEqual(['Marandu'])
  })

  it('orders by time even when the entries arrive unsorted', () => {
    const entries = [entry('Piatã', 1), entry('Marandu', 9)]

    expect(recentCultivarNames(entries, catalogue)).toEqual(['Marandu', 'Piatã'])
  })
})
