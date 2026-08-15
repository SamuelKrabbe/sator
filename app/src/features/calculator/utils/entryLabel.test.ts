import { describe, it, expect } from 'vitest'
import { entryLabel } from './entryLabel'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

const t = (key: DictKey, params?: Record<string, string | number>) =>
  interpolate(lookup(dictionaries.pt, key), params)

const entry = (cultivarName: string, standardName: string) =>
  ({ cultivarName, standardName }) as unknown as ComparisonEntry

describe('entryLabel', () => {
  it('names the cultivar and its standard', () => {
    expect(entryLabel(entry('Marandu', 'Revestida'), t)).toBe('Marandu (Revestida)')
  })

  it('falls back to the "other" standard label when the snapshot carries none', () => {
    expect(entryLabel(entry('Marandu', ''), t)).toBe(
      `Marandu (${dictionaries.pt.calculator.standardOther})`,
    )
  })
})
