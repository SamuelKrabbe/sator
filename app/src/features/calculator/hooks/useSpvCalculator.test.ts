import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import type { SSEEvent } from '@/features/events'
import { useSPVCalculator } from './useSpvCalculator'

// Mutated directly so a plain rerender picks up a new SSE event, as the real
// provider would.
const { eventsState, authState } = vi.hoisted(() => ({
  eventsState: { lastEvent: null as SSEEvent | null },
  authState: { brand: { id: 'brand-1', can_sell_brs: false } },
}))

vi.mock('@/features/auth', () => ({ useAuth: () => authState }))

// Both hooks fetch and touch IndexedDB, so they are stubbed; a BRS cultivar is
// included for the tests below.
vi.mock('@/features/cultivars', () => ({
  useCultivars: () => ({
    cultivars: [
      { id: 'c1', name: 'Marandu', is_brs: false },
      { id: 'c2', name: 'BRS Zuri', is_brs: true },
    ],
    cultivarOptions: [],
  }),
}))
vi.mock('@/features/standards', () => ({
  useStandards: () => ({
    standards: [{ id: 's1', name: 'Podium', pms: { c1: 8 } }],
    isLoading: false,
    error: null,
    refetch: () => {},
    brsStandards: [{ id: 'b1', name: 'Ponto Alto', pms: {} }],
    brsStandardsLoading: false,
    brsStandardsError: null,
  }),
}))
vi.mock('@/features/events', () => ({
  useEvents: () => eventsState,
}))

type Hook = ReturnType<typeof useSPVCalculator>

// The sequence every test needs to get an entry to assert against; pricePerKg is
// overridable so two entries stay distinguishable.
function addEntry(result: { current: Hook }, pricePerKg = '30', areaInput = '') {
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
  act(() => { result.current.addToComparison(areaInput) })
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

  it('addToComparison stamps a typed area onto the entry', () => {
    const { result } = renderHook(() => useSPVCalculator())

    addEntry(result, '30', '12,5')

    expect(result.current.comparisons[0].areaHa).toBe('12,5')
  })

  it('addToComparison does not stamp a junk value when the area is empty', () => {
    const { result } = renderHook(() => useSPVCalculator())

    addEntry(result, '30', '')

    expect(result.current.comparisons[0].areaHa).toBeUndefined()
  })

  it('clearForm empties the form without touching comparisons', () => {
    const { result } = renderHook(() => useSPVCalculator())
    addEntry(result)

    act(() => { result.current.clearForm() })

    expect(result.current.form.cultivarName).toBe('')
    expect(result.current.comparisons).toHaveLength(1)
  })
})

function selectBrsCultivar(result: { current: Hook }) {
  act(() => {
    result.current.setForm({ ...result.current.form, cultivarName: 'BRS Zuri' })
  })
}

describe('useSPVCalculator BRS standards', () => {
  beforeEach(() => {
    sessionStorage.clear()
    eventsState.lastEvent = null
    authState.brand = { id: 'brand-1', can_sell_brs: false }
  })

  it('shows the BRS list for a BRS cultivar when the brand cannot sell BRS', () => {
    const { result } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)

    expect(result.current.standards).toEqual([{ id: 'b1', name: 'Ponto Alto', pms: {} }])
  })

  // The endpoint would resolve to this brand itself, so its own standards already
  // are the BRS standards — and they are already in memory.
  it('shows its own standards for a BRS cultivar when the brand can sell BRS', () => {
    authState.brand = { id: 'brand-1', can_sell_brs: true }
    const { result } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)

    expect(result.current.standards).toEqual([{ id: 's1', name: 'Podium', pms: { c1: 8 } }])
  })

  it('leaves a non-BRS cultivar on its own standards either way', () => {
    const { result } = renderHook(() => useSPVCalculator())

    act(() => {
      result.current.setForm({ ...result.current.form, cultivarName: 'Marandu' })
    })

    expect(result.current.standards).toEqual([{ id: 's1', name: 'Podium', pms: { c1: 8 } }])
  })

  // A licensed brand never waits on, or fails at, a fetch it does not make.
  it('reports neither loading nor error for a licensed brand', () => {
    authState.brand = { id: 'brand-1', can_sell_brs: true }
    const { result } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)

    expect(result.current.standardsLoading).toBe(false)
    expect(result.current.standardsError).toBeNull()
  })
})
