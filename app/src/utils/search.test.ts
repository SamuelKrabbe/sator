import { describe, expect, it } from 'vitest'
import { filterGroups, normalizeForSearch, splitMatch, withRecentGroup } from './search'

const groups = [
  {
    label: 'Brachiaria',
    options: [
      { label: 'Braquiária Marandu', value: 'marandu' },
      { label: 'BRS Piatã', value: 'piata' },
    ],
  },
  { label: 'Panicum', options: [{ label: 'Mombaça', value: 'mombaca' }] },
]

describe('normalizeForSearch', () => {
  it('strips diacritics and lower-cases', () => {
    expect(normalizeForSearch('Braquiária')).toBe('braquiaria')
    expect(normalizeForSearch('PIATÃ')).toBe('piata')
  })

  it('treats decomposed and composed accents alike', () => {
    expect(normalizeForSearch('Piatã')).toBe(normalizeForSearch('Piatã'))
  })
})

describe('filterGroups', () => {
  it('matches across accents and case', () => {
    expect(filterGroups(groups, 'braquiaria')[0].options.map((o) => o.value)).toEqual(['marandu'])
    expect(filterGroups(groups, 'PIATA')[0].options.map((o) => o.value)).toEqual(['piata'])
  })

  it('drops groups left empty and keeps the order of the rest', () => {
    expect(filterGroups(groups, 'mom').map((g) => g.label)).toEqual(['Panicum'])
    expect(filterGroups(groups, 'a').map((g) => g.label)).toEqual(['Brachiaria', 'Panicum'])
  })

  it('returns every group for an empty or blank query', () => {
    expect(filterGroups(groups, '')).toEqual(groups)
    expect(filterGroups(groups, '   ')).toEqual(groups)
  })

  it('returns nothing when no option matches', () => {
    expect(filterGroups(groups, 'zzz')).toEqual([])
  })
})

describe('splitMatch', () => {
  it('splits the label around the matched part, keeping its own accents and case', () => {
    expect(splitMatch('BRS Piatã', 'pia')).toEqual(['BRS ', 'Pia', 'tã'])
    expect(splitMatch('BRS Piatã', 'PIATA')).toEqual(['BRS ', 'Piatã', ''])
  })

  it('maps a decomposed accent back onto the label', () => {
    expect(splitMatch('Piatã Ouro', 'piata')).toEqual(['', 'Piatã', ' Ouro'])
  })

  it('is null for an empty query or no match', () => {
    expect(splitMatch('BRS Piatã', '')).toBeNull()
    expect(splitMatch('BRS Piatã', 'xyz')).toBeNull()
  })
})

describe('withRecentGroup', () => {
  const species = [
    { label: 'Brachiaria', options: [{ label: 'Marandu', value: 'Marandu' }, { label: 'Piatã', value: 'Piatã' }] },
    { label: 'Panicum', options: [{ label: 'Mombaça', value: 'Mombaça' }] },
  ]

  it('puts the recent options first and leaves no value twice across the groups', () => {
    const result = withRecentGroup(species, ['Mombaça', 'Marandu'], 'Recentes')

    expect(result.map((group) => group.label)).toEqual(['Recentes', 'Brachiaria'])
    expect(result[0].options.map((option) => option.value)).toEqual(['Mombaça', 'Marandu'])
    const values = result.flatMap((group) => group.options.map((option) => option.value))
    expect(new Set(values).size).toBe(values.length)
    expect(values).toHaveLength(3)
  })

  it('drops a group left empty and ignores names that are not in the list', () => {
    const result = withRecentGroup(species, ['Mombaça', 'Gone'], 'Recentes')

    expect(result.map((group) => group.label)).toEqual(['Recentes', 'Brachiaria'])
    expect(result[0].options).toHaveLength(1)
  })

  it('returns the groups untouched when nothing is recent', () => {
    expect(withRecentGroup(species, [], 'Recentes')).toBe(species)
    expect(withRecentGroup(species, ['Gone'], 'Recentes')).toBe(species)
  })
})
