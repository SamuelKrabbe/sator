import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSPVCalculator } from './useSpvCalculator'

// useSPVCalculator calls useCultivars() and useStandards(), which fetch and
// touch IndexedDB — stub both so this test covers only comparison bookkeeping.
vi.mock('@/features/cultivars', () => ({
  useCultivars: () => ({ cultivars: [{ id: 'c1', name: 'Marandu', is_brs: false }], cultivarOptions: [] }),
}))
vi.mock('@/features/standards', () => ({
  useStandards: () => ({ standards: [{ id: 's1', name: 'Podium', pms: { c1: 8 } }], isLoading: false, error: null, refetch: () => {} }),
}))

type Hook = ReturnType<typeof useSPVCalculator>

// Fills the form, calculates, and adds it to comparisons — the sequence every
// test needs at least once to get a comparison entry to assert against.
// `pricePerKg` is overridable so tests that add two entries can tell them
// apart.
function addEntry(result: { current: Hook }, pricePerKg = '30') {
  act(() => {
    result.current.setForm({
      ...result.current.form,
      cultivarName: 'Marandu',
      cultivarStandard: 's1',
      plantationMethod: 'throw',
      purityPoint: '99',
      viability: '90',
      germination: '80',
      weightPerHectare: '10',
      pricePerKg,
    })
  })
  act(() => { result.current.calculate() })
  act(() => { result.current.addToComparison() })
}

describe('useSPVCalculator comparisons', () => {
  beforeEach(() => sessionStorage.clear())

  it('starts with no comparisons', () => {
    const { result } = renderHook(() => useSPVCalculator())
    expect(result.current.comparisons).toEqual([])
  })

  it('addToComparison snapshots the current result and keeps the form intact', () => {
    const { result } = renderHook(() => useSPVCalculator())

    addEntry(result)

    expect(result.current.comparisons).toHaveLength(1)
    expect(result.current.comparisons[0].cultivarName).toBe('Marandu')
    expect(result.current.comparisons[0].standardName).toBe('Podium')
    // The form survives so the user can tweak one field and add again.
    expect(result.current.form.cultivarName).toBe('Marandu')
    // The result is cleared, forcing a fresh Calculate before adding again.
    expect(result.current.result).toBeNull()
  })

  it('removeComparison removes only the targeted entry', () => {
    const { result } = renderHook(() => useSPVCalculator())
    addEntry(result, '30')
    addEntry(result, '40')

    const firstId = result.current.comparisons[0].id
    act(() => { result.current.removeComparison(firstId) })

    expect(result.current.comparisons).toHaveLength(1)
    expect(result.current.comparisons.map((c) => c.id)).not.toContain(firstId)
  })

  it('persists comparisons to sessionStorage', () => {
    const { result } = renderHook(() => useSPVCalculator())
    addEntry(result)

    expect(JSON.parse(sessionStorage.getItem('spv-calculator-comparisons')!)).toHaveLength(1)
  })

  it('clearForm empties the form without touching comparisons', () => {
    const { result } = renderHook(() => useSPVCalculator())
    addEntry(result)

    act(() => { result.current.clearForm() })

    expect(result.current.form.cultivarName).toBe('')
    expect(result.current.comparisons).toHaveLength(1)
  })
})
