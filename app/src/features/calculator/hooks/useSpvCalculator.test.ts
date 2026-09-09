import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import type { SSEEvent } from '@/features/events'
import { toaster } from '@/components/ui'
import { useSPVCalculator } from './useSpvCalculator'

// Mutated directly so a plain rerender picks up a new SSE event, as the real
// provider would.
const { eventsState, authState } = vi.hoisted(() => ({
  eventsState: { lastEvent: null as SSEEvent | null },
  authState: { brand: { id: 'brand-1', can_sell_brs: false } },
}))

vi.mock('@/features/auth', () => ({ useAuth: () => authState }))

// Both hooks fetch and touch IndexedDB, so they are stubbed; a BRS cultivar is
// included for the tests below. The lists are mutable so a test can replace one
// under a held selection, exactly as an SSE sync does.
const { cultivarsState, standardsState } = vi.hoisted(() => ({
  cultivarsState: {
    cultivars: [] as { id: string; name: string; is_brs: boolean }[],
  },
  standardsState: {
    standards: [] as { id: string; name: string; pms: Record<string, number> }[],
    brsStandards: [] as { id: string; name: string; pms: Record<string, number> }[],
    brsStandardsLoading: false,
  },
}))

const DEFAULT_CULTIVARS = [
  { id: 'c1', name: 'Marandu', is_brs: false },
  { id: 'c2', name: 'BRS Zuri', is_brs: true },
]
const DEFAULT_STANDARDS = [{ id: 's1', name: 'Podium', pms: { c1: 8 } }]
const DEFAULT_BRS_STANDARDS = [{ id: 'b1', name: 'Ponto Alto', pms: {} }]

vi.mock('@/features/cultivars', () => ({
  useCultivars: () => ({
    cultivars: cultivarsState.cultivars,
    cultivarOptions: [],
  }),
}))
vi.mock('@/features/standards', () => ({
  useStandards: () => ({
    standards: standardsState.standards,
    isLoading: false,
    error: null,
    refetch: () => {},
    brsStandards: standardsState.brsStandards,
    brsStandardsLoading: standardsState.brsStandardsLoading,
    brsStandardsError: null,
  }),
}))
vi.mock('@/features/events', () => ({
  useEvents: () => eventsState,
}))

beforeEach(() => {
  cultivarsState.cultivars = [...DEFAULT_CULTIVARS]
  standardsState.standards = [...DEFAULT_STANDARDS]
  standardsState.brsStandards = [...DEFAULT_BRS_STANDARDS]
  standardsState.brsStandardsLoading = false
})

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

// The lists are replaced wholesale by an SSE sync. A held selection that no longer
// resolves used to leave a blank select and, worse, a result on screen computed
// against a standard that had been deleted.
describe('useSPVCalculator stale selections', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
    // authState is module-level and the describe above leaves it licensed.
    authState.brand = { id: 'brand-1', can_sell_brs: false }
  })

  function fillAndCalculate(result: { current: Hook }) {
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
        pricePerKg: '30',
      })
    })
    act(() => { result.current.calculate() })
  }

  it('clears the standard and the result when the standard is deleted upstream', () => {
    const toast = vi.spyOn(toaster, 'create')
    const { result, rerender } = renderHook(() => useSPVCalculator())
    fillAndCalculate(result)
    expect(result.current.result).not.toBeNull()

    standardsState.standards = [{ id: 's2', name: 'Outro', pms: { c1: 8 } }]
    act(() => { rerender() })

    expect(result.current.form.cultivarStandard).toBe('')
    expect(result.current.result).toBeNull()
    // The cultivar itself still resolves, so the user only re-picks the standard.
    expect(result.current.form.cultivarName).toBe('Marandu')
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it('clears both when the cultivar itself is renamed upstream', () => {
    const { result, rerender } = renderHook(() => useSPVCalculator())
    fillAndCalculate(result)

    cultivarsState.cultivars = [{ id: 'c1', name: 'Marandu II', is_brs: false }]
    act(() => { rerender() })

    expect(result.current.form.cultivarName).toBe('')
    expect(result.current.form.cultivarStandard).toBe('')
    expect(result.current.result).toBeNull()
  })

  it('keeps the typed numbers, which no upstream change invalidates', () => {
    const { result, rerender } = renderHook(() => useSPVCalculator())
    fillAndCalculate(result)

    standardsState.standards = []
    cultivarsState.cultivars = [{ id: 'c1', name: 'Marandu II', is_brs: false }]
    act(() => { rerender() })

    expect(result.current.form.weightPerHectare).toBe('10')
    expect(result.current.form.pricePerKg).toBe('30')
  })

  // The lists are empty on every cold start, and the form is restored from
  // sessionStorage before they land. Clearing there would wipe the user's work.
  it('leaves a restored selection alone while the lists are still empty', () => {
    sessionStorage.setItem(
      'spv-calculator-form',
      JSON.stringify({ cultivarName: 'Marandu', cultivarStandard: 's1' }),
    )
    cultivarsState.cultivars = []
    standardsState.standards = []

    const { result } = renderHook(() => useSPVCalculator())

    expect(result.current.form.cultivarName).toBe('Marandu')
    expect(result.current.form.cultivarStandard).toBe('s1')
  })

  // Selecting a BRS cultivar swaps the whole list on purpose; the caller clears the
  // standard itself, and the swap must not be read as a deletion in the meantime.
  it('stays silent while the BRS list for a newly selected BRS cultivar loads', () => {
    const toast = vi.spyOn(toaster, 'create')
    standardsState.brsStandardsLoading = true
    const { result } = renderHook(() => useSPVCalculator())

    act(() => {
      result.current.setForm({
        ...result.current.form,
        cultivarName: 'BRS Zuri',
        cultivarStandard: 'b1',
      })
    })

    expect(result.current.form.cultivarStandard).toBe('b1')
    expect(toast).not.toHaveBeenCalled()
  })
})
