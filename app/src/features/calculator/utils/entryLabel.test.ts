import { describe, it, expect } from 'vitest'
import { entryLabel, comparisonLabels } from './entryLabel'
import { dictionaries, interpolate, lookup, type DictKey } from '@/i18n'
import type { ComparisonEntry, FormState } from '@/features/calculator'

const t = (key: DictKey, params?: Record<string, string | number>) =>
  interpolate(lookup(dictionaries.pt, key), params)

const entry = (cultivarName: string, standardName: string) =>
  ({ cultivarName, standardName }) as unknown as ComparisonEntry

const form = (overrides: Partial<FormState> = {}): FormState => ({
  cultivarName: 'Humidicola',
  cultivarStandard: 'other',
  customPMS: '8',
  plantationMethod: 'throw',
  plantationLineSpacing: '',
  purityPoint: '98',
  viability: '90',
  germination: '80',
  weightPerHectare: '10',
  pricePerKg: '25',
  quantityMode: 'weight',
  plantTarget: '',
  ...overrides,
})

const full = (id: string, formOverrides: Partial<FormState> = {}) =>
  ({
    id,
    cultivarName: 'Humidicola',
    standardName: '',
    form: form(formOverrides),
  }) as unknown as ComparisonEntry

describe('entryLabel', () => {
  it('names the cultivar and its standard without bracketing the standard', () => {
    // "Golden" and "Podium" are how the seed is sold; parentheses read as an
    // aside and kill the name.
    expect(entryLabel(entry('Marandu', 'Golden'), t)).toBe('Marandu Golden')
    expect(entryLabel(entry('Marandu', 'Podium'), t)).toBe('Marandu Podium')
  })

  it('falls back to the "other" standard label when the snapshot carries none', () => {
    expect(entryLabel(entry('Marandu', ''), t)).toBe(
      `Marandu (${dictionaries.pt.calculator.standardOther})`,
    )
  })
})

describe('comparisonLabels', () => {
  // Letters buy nothing when the names already differ, and they cost width in
  // prose that reads better with the real name.
  it('leaves distinct entries unchanged', () => {
    const labels = comparisonLabels(
      [entry('Marandu', 'Revestida'), entry('Humidicola', 'Revestida')],
      t,
      'pt',
    )

    expect(labels[0].chip).toBeNull()
    expect(labels[0].short).toBe('Marandu')
    expect(labels[0].detail).toBeNull()
    expect(labels.some((l) => l.isAmbiguous)).toBe(false)
  })

  it('assigns A and B in insertion order when the labels collide', () => {
    const labels = comparisonLabels([full('a'), full('b', { pricePerKg: '26' })], t, 'pt')

    expect(labels.map((l) => l.chip)).toEqual(['A', 'B'])
    expect(labels[0].short).toBe('A')
    expect(labels.every((l) => l.isAmbiguous)).toBe(true)
  })

  it('names the price when only the price differs', () => {
    const labels = comparisonLabels([full('a'), full('b', { pricePerKg: '26' })], t, 'pt')

    expect(labels[0].detail).toContain('25,00')
    expect(labels[0].detail).toContain('/kg')
    expect(labels[1].detail).toContain('26,00')
  })

  it('falls through to the seed rate when the price matches', () => {
    const labels = comparisonLabels([full('a'), full('b', { weightPerHectare: '12' })], t, 'pt')

    expect(labels[0].detail).toBe('10 kg/ha')
    expect(labels[1].detail).toBe('12 kg/ha')
  })

  it('falls through past every equal field to the row spacing', () => {
    const inline = { plantationMethod: 'inline' as const, plantationLineSpacing: '25' }
    const labels = comparisonLabels(
      [full('a', inline), full('b', { ...inline, plantationLineSpacing: '30' })],
      t,
      'pt',
    )

    expect(labels[0].detail).toBe('25 cm')
    expect(labels[1].detail).toBe('30 cm')
  })

  it('names the planting method before the spacing when both differ', () => {
    const labels = comparisonLabels(
      [
        full('a', { plantationMethod: 'throw' }),
        full('b', { plantationMethod: 'inline', plantationLineSpacing: '30' }),
      ],
      t,
      'pt',
    )

    expect(labels[0].detail).toBe(dictionaries.pt.calculator.methodThrow)
    expect(labels[1].detail).toBe(dictionaries.pt.calculator.methodInline)
  })

  // A snapshot written before a field existed carries undefined, and reading it
  // must not invent a difference that the user never entered.
  it('ignores a field missing from an older snapshot', () => {
    const older = { id: 'a', cultivarName: 'Humidicola', standardName: '' } as unknown as ComparisonEntry
    const labels = comparisonLabels([older, full('b')], t, 'pt')

    expect(labels.map((l) => l.chip)).toEqual(['A', 'B'])
    expect(labels[0].detail).toBeNull()
  })

  it('still labels a pair whose inputs are identical', () => {
    const labels = comparisonLabels([full('a'), full('b')], t, 'pt')

    expect(labels.map((l) => l.chip)).toEqual(['A', 'B'])
    expect(labels.every((l) => l.detail === null)).toBe(true)
  })

  it('keeps the full label available for surfaces with room', () => {
    const labels = comparisonLabels([full('a'), full('b', { pricePerKg: '26' })], t, 'pt')

    expect(labels[0].full).toBe(`Humidicola (${dictionaries.pt.calculator.standardOther})`)
  })

  it('keeps the standard when the cultivar name alone would be ambiguous', () => {
    const labels = comparisonLabels(
      [entry('Marandu', 'Revestida'), entry('Marandu', 'Nua')],
      t,
      'pt',
    )

    expect(labels.map((l) => l.chip)).toEqual([null, null])
    expect(labels[0].short).toBe('Marandu Revestida')
    expect(labels[1].short).toBe('Marandu Nua')
  })

  it('handles a lone entry', () => {
    const labels = comparisonLabels([full('a')], t, 'pt')

    expect(labels).toHaveLength(1)
    expect(labels[0].chip).toBeNull()
    expect(labels[0].short).toBe('Humidicola')
  })
})
