import { describe, expect, it, vi } from 'vitest'
import { emptyForm } from './formState'
import { openInComparison, readCalculatorLoad, readComparisonLoad } from './calculatorLoad'

describe('readCalculatorLoad', () => {
  it('reads a cultivar and an edit load', () => {
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'cultivar', cultivarName: 'Marandu' } })).toEqual({
      kind: 'cultivar',
      cultivarName: 'Marandu',
    })
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'edit', entryId: 'a' } })).toEqual({ kind: 'edit', entryId: 'a' })
  })

  it('reads a restore load, normalising a form stored by an older build', () => {
    const stored = { cultivarName: 'Marandu', purityPoint: '99' }

    const load = readCalculatorLoad({ calculatorLoad: { kind: 'restore', historyId: 'h1', form: stored, areaHa: '12' } })

    expect(load).toEqual({
      kind: 'restore',
      historyId: 'h1',
      form: { ...emptyForm, cultivarName: 'Marandu', purityPoint: '99' },
      areaHa: '12',
    })
  })

  it('leaves the area out of a restore load that had none', () => {
    const load = readCalculatorLoad({ calculatorLoad: { kind: 'restore', historyId: 'h1', form: {} } })

    expect(load).not.toHaveProperty('areaHa')
  })

  it('rejects a restore load without an id or a form', () => {
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'restore', form: {} } })).toBeNull()
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'restore', historyId: 'h1', form: 'x' } })).toBeNull()
  })

  it('rejects anything that is not a known load', () => {
    expect(readCalculatorLoad(null)).toBeNull()
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'nope' } })).toBeNull()
    expect(readCalculatorLoad({})).toBeNull()
  })
})

const side = (id: string, cultivarName: string) => ({
  id,
  addedAt: 1,
  cultivarName,
  standardName: 'Podium',
  form: { cultivarName, purityPoint: '99' },
  result: { pms: '8' },
})

describe('readComparisonLoad', () => {
  it('reads two entries, normalising the forms stored by an older build', () => {
    const load = readComparisonLoad({ comparisonLoad: { entries: [side('a', 'Marandu'), side('b', 'Mombaça')] } })

    expect(load?.entries.map((entry) => entry.id)).toEqual(['a', 'b'])
    expect(load?.entries[0].form).toEqual({ ...emptyForm, cultivarName: 'Marandu', purityPoint: '99' })
    expect(load?.entries[1].cultivarName).toBe('Mombaça')
  })

  it.each([
    ['no state', null],
    ['no load', {}],
    ['no entries', { comparisonLoad: {} }],
    ['one entry', { comparisonLoad: { entries: [side('a', 'A')] } }],
    ['three entries', { comparisonLoad: { entries: [side('a', 'A'), side('b', 'B'), side('c', 'C')] } }],
    ['entries that are not an array', { comparisonLoad: { entries: { 0: side('a', 'A'), 1: side('b', 'B') } } }],
    ['a null entry', { comparisonLoad: { entries: [side('a', 'A'), null] } }],
    ['an entry without an id', { comparisonLoad: { entries: [side('a', 'A'), { ...side('b', 'B'), id: 3 }] } }],
    ['an entry without a form', { comparisonLoad: { entries: [side('a', 'A'), { ...side('b', 'B'), form: null }] } }],
    ['an entry without a result', { comparisonLoad: { entries: [side('a', 'A'), { ...side('b', 'B'), result: 'x' }] } }],
  ])('rejects %s', (_name, state) => {
    expect(readComparisonLoad(state)).toBeNull()
  })
})

describe('openInComparison', () => {
  it('replaces the current entry, so back does not reopen the sheet that sent it', () => {
    const navigate = vi.fn()
    const entries = [side('a', 'A'), side('b', 'B')] as unknown as Parameters<typeof openInComparison>[1]

    openInComparison(navigate, entries)

    expect(navigate).toHaveBeenCalledWith('/comparison', { state: { comparisonLoad: { entries } }, replace: true })
  })
})
