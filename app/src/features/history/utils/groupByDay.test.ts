import { describe, expect, it } from 'vitest'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { Result } from '@/features/calculator/types/spvCalculator'
import type { HistoryEntry } from '../types'
import { groupByDay } from './groupByDay'

const labels = { today: 'Hoje', yesterday: 'Ontem' }
// Local noon, so the test does not depend on the runner's timezone offset.
const now = new Date(2026, 9, 18, 12, 0).getTime()

const entry = (id: string, at: number): HistoryEntry => ({
  id,
  sessionBrandId: 'brand-1',
  at,
  cultivarName: 'Marandu',
  standardName: 'Podium',
  form: emptyForm,
  result: {} as Result,
})

describe('groupByDay', () => {
  it('labels today, yesterday and an older day', () => {
    const groups = groupByDay(
      [
        entry('a', new Date(2026, 9, 18, 9, 0).getTime()),
        entry('b', new Date(2026, 9, 17, 18, 0).getTime()),
        entry('c', new Date(2026, 9, 15, 8, 0).getTime()),
      ],
      now,
      'pt-BR',
      labels,
    )

    expect(groups.map((group) => group.label)).toEqual(['Hoje', 'Ontem', '15 de out.'])
    expect(groups.map((group) => group.entries.map((e) => e.id))).toEqual([['a'], ['b'], ['c']])
  })

  it('counts an entry at 00:30 as today, by the local calendar day', () => {
    const [group] = groupByDay([entry('a', new Date(2026, 9, 18, 0, 30).getTime())], now, 'pt-BR', labels)

    expect(group.label).toBe('Hoje')
  })

  it('keeps entries of the same day together, in the order given', () => {
    const groups = groupByDay(
      [
        entry('late', new Date(2026, 9, 18, 11, 0).getTime()),
        entry('early', new Date(2026, 9, 18, 7, 0).getTime()),
      ],
      now,
      'pt-BR',
      labels,
    )

    expect(groups).toHaveLength(1)
    expect(groups[0].entries.map((e) => e.id)).toEqual(['late', 'early'])
  })

  it('adds the year to a day from another year', () => {
    const [group] = groupByDay([entry('old', new Date(2025, 11, 30, 10, 0).getTime())], now, 'pt-BR', labels)

    expect(group.label).toBe('30 de dez. de 2025')
  })

  it('is empty for no entries', () => {
    expect(groupByDay([], now, 'pt-BR', labels)).toEqual([])
  })
})
