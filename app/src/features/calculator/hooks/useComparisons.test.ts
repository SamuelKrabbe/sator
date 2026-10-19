import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useComparisons } from './useComparisons'
import { type ComparisonEntry, type FormState } from '@/features/calculator'

const KEY = 'spv-calculator-comparisons'

const entry = (id: string): ComparisonEntry => ({
  id,
  addedAt: 1,
  cultivarName: 'Teste',
  standardName: 'Golden',
  // Distinct inputs per id: an identical pair is refused as a duplicate, and
  // these cases are about the two-entry limit, not about that rule.
  form: { pricePerKg: id } as ComparisonEntry['form'],
  result: {} as ComparisonEntry['result'],
})

const stored = () => JSON.parse(sessionStorage.getItem(KEY) ?? 'null')

describe('useComparisons', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })


  it('adds and removes by id', () => {
    const { result } = renderHook(() => useComparisons())

    act(() => result.current.addComparison(entry('a')))
    act(() => result.current.addComparison(entry('b')))
    expect(result.current.comparisons.map((e) => e.id)).toEqual(['a', 'b'])

    act(() => result.current.removeComparison('a'))
    expect(result.current.comparisons.map((e) => e.id)).toEqual(['b'])
    expect(stored().map((e: ComparisonEntry) => e.id)).toEqual(['b'])
  })

  it('insertComparison restores an entry at its index', () => {
    const { result } = renderHook(() => useComparisons())
    act(() => result.current.addComparison(entry('a')))
    act(() => result.current.addComparison(entry('b')))
    act(() => result.current.removeComparison('a'))

    act(() => result.current.insertComparison(entry('a'), 0))

    expect(result.current.comparisons.map((e) => e.id)).toEqual(['a', 'b'])
    expect(stored().map((e: ComparisonEntry) => e.id)).toEqual(['a', 'b'])
  })

  it('replaceComparisons swaps both slots and stores them', () => {
    const { result } = renderHook(() => useComparisons())
    act(() => result.current.addComparison(entry('a')))

    act(() => result.current.replaceComparisons([entry('x'), entry('y')]))

    expect(result.current.comparisons.map((e) => e.id)).toEqual(['x', 'y'])
    expect(stored().map((e: ComparisonEntry) => e.id)).toEqual(['x', 'y'])
  })

  it('insertComparison never exceeds the limit nor repeats an id', () => {
    const { result } = renderHook(() => useComparisons())
    act(() => result.current.addComparison(entry('a')))
    act(() => result.current.insertComparison(entry('a'), 0))
    act(() => result.current.addComparison(entry('b')))
    act(() => result.current.insertComparison(entry('c'), 0))

    expect(result.current.comparisons.map((e) => e.id)).toEqual(['a', 'b'])
  })

  it('drops entries whose required fields are present but not usable', () => {
    // `'form' in e` is satisfied by a null form, and the comparison card then
    // reads through it. Each of these survived the original key-presence check.
    sessionStorage.setItem(
      KEY,
      JSON.stringify([
        entry('good'),
        { id: 'null-form', addedAt: 1, form: null, result: {} },
        { id: 'null-result', addedAt: 1, form: {}, result: null },
        { id: 42, addedAt: 1, form: {}, result: {} },
        { addedAt: 1, form: {}, result: {} },
        null,
        'not an object',
      ]),
    )

    const { result } = renderHook(() => useComparisons())

    expect(result.current.comparisons.map((e) => e.id)).toEqual(['good'])
  })

  it('falls back to an empty list when the stored value is not an array', () => {
    // Spreading a parsed object over an array fallback is the bug this guards.
    sessionStorage.setItem(KEY, JSON.stringify({ id: 'a' }))
    expect(renderHook(() => useComparisons()).result.current.comparisons).toEqual([])
  })

  it('falls back to an empty list when the stored value is not JSON', () => {
    sessionStorage.setItem(KEY, '{ truncated')
    expect(renderHook(() => useComparisons()).result.current.comparisons).toEqual([])
  })

  it('accepts two entries and rejects the third', () => {
    const { result } = renderHook(() => useComparisons())

    act(() => { expect(result.current.addComparison(entry('a'))).toBe('added') })
    act(() => { expect(result.current.addComparison(entry('b'))).toBe('added') })
    act(() => { expect(result.current.addComparison(entry('c'))).toBe('full') })

    expect(result.current.comparisons.map((e) => e.id)).toEqual(['a', 'b'])
    expect(result.current.isComparisonFull).toBe(true)
  })

  it('truncates a stored session that already holds more than two', () => {
    sessionStorage.setItem(KEY, JSON.stringify([entry('a'), entry('b'), entry('c')]))
    const { result } = renderHook(() => useComparisons())
    expect(result.current.comparisons.map((e) => e.id)).toEqual(['a', 'b'])
  })

  it('frees a slot on remove', () => {
    const { result } = renderHook(() => useComparisons())
    act(() => { result.current.addComparison(entry('a')) })
    act(() => { result.current.addComparison(entry('b')) })
    act(() => { result.current.removeComparison('a') })

    expect(result.current.isComparisonFull).toBe(false)
    act(() => { expect(result.current.addComparison(entry('c'))).toBe('added') })
  })
})

describe('addComparison refusals', () => {
    beforeEach(() => {
        sessionStorage.clear()
    })

    const dupEntry = (id: string, overrides: Partial<FormState> = {}) =>
        ({
            id,
            addedAt: 1,
            cultivarName: 'Humidicola',
            standardName: '',
            form: {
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
            },
            result: { pms: '8' },
        }) as unknown as ComparisonEntry

    it('refuses a calculation identical to one already held', () => {
        const { result } = renderHook(() => useComparisons())

        act(() => { expect(result.current.addComparison(dupEntry('a'))).toBe('added') })
        act(() => { expect(result.current.addComparison(dupEntry('b'))).toBe('duplicate') })

        expect(result.current.comparisons).toHaveLength(1)
    })

    it('accepts a second calculation that differs in any input', () => {
        const { result } = renderHook(() => useComparisons())

        act(() => { result.current.addComparison(dupEntry('a')) })
        act(() => { expect(result.current.addComparison(dupEntry('b', { pricePerKg: '26' }))).toBe('added') })

        expect(result.current.comparisons).toHaveLength(2)
    })

    it('reports a full comparison as full, not as a duplicate', () => {
        const { result } = renderHook(() => useComparisons())

        act(() => { result.current.addComparison(dupEntry('a')) })
        act(() => { result.current.addComparison(dupEntry('b', { pricePerKg: '26' })) })
        act(() => { expect(result.current.addComparison(dupEntry('c', { pricePerKg: '27' }))).toBe('full') })
    })
})

describe('entries cached before the reverse calculation', () => {
    beforeEach(() => {
        sessionStorage.clear()
    })

    const cachedForm = {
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
    }

    it('reads as kg/ha mode with no target', () => {
        sessionStorage.setItem(
            KEY,
            JSON.stringify([{ id: 'old', addedAt: 1, cultivarName: 'Humidicola', standardName: '', form: cachedForm, result: { pms: '8' } }]),
        )

        const { result } = renderHook(() => useComparisons())

        expect(result.current.comparisons[0].form.quantityMode).toBe('weight')
        expect(result.current.comparisons[0].form.plantTarget).toBe('')
    })

    it('is a duplicate of the same calculation made today', () => {
        sessionStorage.setItem(
            KEY,
            JSON.stringify([{ id: 'old', addedAt: 1, cultivarName: 'Humidicola', standardName: '', form: cachedForm, result: { pms: '8' } }]),
        )
        const { result } = renderHook(() => useComparisons())
        const today = {
            id: 'new',
            addedAt: 2,
            cultivarName: 'Humidicola',
            standardName: '',
            form: { ...cachedForm, quantityMode: 'weight', plantTarget: '' },
            result: { pms: '8' },
        } as unknown as ComparisonEntry

        act(() => { expect(result.current.addComparison(today)).toBe('duplicate') })
    })

    it('tells a target-mode calculation from the same weight typed by hand', () => {
        sessionStorage.setItem(
            KEY,
            JSON.stringify([{ id: 'old', addedAt: 1, cultivarName: 'Humidicola', standardName: '', form: cachedForm, result: { pms: '8' } }]),
        )
        const { result } = renderHook(() => useComparisons())
        const targeted = {
            id: 'new',
            addedAt: 2,
            cultivarName: 'Humidicola',
            standardName: '',
            form: { ...cachedForm, quantityMode: 'target', plantTarget: '30' },
            result: { pms: '8' },
        } as unknown as ComparisonEntry

        act(() => { expect(result.current.addComparison(targeted)).toBe('added') })
    })
})
