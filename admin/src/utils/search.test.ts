import { filterGroups, normalizeForSearch, splitMatch } from './search'

const groups = [
  { label: 'Brachiaria', options: [{ label: 'Brachiaria brizantha', value: 'a' }, { label: 'Brachiaria ruziziensis', value: 'b' }] },
  { label: 'Panicum', options: [{ label: 'Panicum maximum', value: 'c' }] },
  { label: 'Pennisetum', options: [{ label: 'Pennisetum glaucum', value: 'd' }] },
]

it('folds case and accents', () => {
  expect(normalizeForSearch('Espécie')).toBe('especie')
})

it('returns every group for a blank query', () => {
  expect(filterGroups(groups, '  ')).toBe(groups)
})

it('keeps only the matching options and drops empty groups', () => {
  const result = filterGroups(groups, 'MAXI')
  expect(result.map((g) => g.label)).toEqual(['Panicum'])
  expect(result[0].options.map((o) => o.value)).toEqual(['c'])
})

it('lists a whole group when its label matches', () => {
  const result = filterGroups([{ label: 'Tropical', options: [{ label: 'Mombaça', value: 'x' }, { label: 'Tanzânia', value: 'y' }] }], 'tropi')
  expect(result[0].options).toHaveLength(2)
})

it('splits a label around an accent-insensitive match', () => {
  expect(splitMatch('Mombaça', 'baca')).toEqual(['Mom', 'baça', ''])
  expect(splitMatch('Brachiaria brizantha', 'BRIZ')).toEqual(['Brachiaria ', 'briz', 'antha'])
})

it('reports no match when only the group would match', () => {
  expect(splitMatch('Mombaça', 'zzz')).toBeNull()
  expect(splitMatch('Mombaça', '')).toBeNull()
})
