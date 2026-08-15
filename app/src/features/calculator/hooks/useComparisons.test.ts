import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useComparisons } from './useComparisons'
import { type ComparisonEntry } from '@/features/calculator'

const KEY = 'spv-calculator-comparisons'

const entry = (id: string): ComparisonEntry => ({
  id,
  addedAt: 1,
  cultivarName: 'Teste',
  standardName: 'Golden',
  form: {} as ComparisonEntry['form'],
  result: {} as ComparisonEntry['result'],
})

const stored = () => JSON.parse(sessionStorage.getItem(KEY) ?? 'null')

describe('useComparisons', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('clears every entry and persists the empty list', () => {
    sessionStorage.setItem(KEY, JSON.stringify([entry('a'), entry('b')]))
    const { result } = renderHook(() => useComparisons())
    expect(result.current.comparisons).toHaveLength(2)

    act(() => result.current.clearComparisons())

    expect(result.current.comparisons).toEqual([])
    // Asserted against storage as well as state: clearing only the in-memory
    // list would repopulate on the next mount.
    expect(stored()).toEqual([])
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

    act(() => { expect(result.current.addComparison(entry('a'))).toBe(true) })
    act(() => { expect(result.current.addComparison(entry('b'))).toBe(true) })
    act(() => { expect(result.current.addComparison(entry('c'))).toBe(false) })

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
    act(() => { expect(result.current.addComparison(entry('c'))).toBe(true) })
  })
})
