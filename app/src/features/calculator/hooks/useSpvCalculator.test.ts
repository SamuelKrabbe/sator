import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import type { SSEEvent } from '@/features/events'
import { useSPVCalculator } from './useSpvCalculator'

// Mutated directly so a plain rerender picks up a new SSE event, as the real
// provider would.
const { eventsState, getBrsStandardsMock } = vi.hoisted(() => ({
  eventsState: { lastEvent: null as SSEEvent | null },
  getBrsStandardsMock: vi.fn(),
}))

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
  useStandards: () => ({ standards: [{ id: 's1', name: 'Podium', pms: { c1: 8 } }], isLoading: false, error: null, refetch: () => {} }),
  getBrsStandards: (...args: unknown[]) => getBrsStandardsMock(...args),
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
    getBrsStandardsMock.mockReset()
  })

  // Guards the stale licence: without the partner_brands SSE effect the fetch runs
  // once and the standards never notice a mid-session can_sell_brs flip.
  it('refetches BRS standards when a partner_brands SSE event arrives', async () => {
    getBrsStandardsMock.mockResolvedValue([{ id: 'podium', name: 'Podium', pms: {} }])
    const { result, rerender } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)
    await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(result.current.standards).toEqual([{ id: 'podium', name: 'Podium', pms: {} }]))

    getBrsStandardsMock.mockResolvedValue([{ id: 'golden', name: 'Golden', pms: {} }])
    eventsState.lastEvent = { id: 1, type: 'update', entity: 'partner_brands', created_by: '', created_at: '' }
    rerender()

    await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.standards).toEqual([{ id: 'golden', name: 'Golden', pms: {} }]))
  })

  it('does not refetch on an SSE event for an unrelated entity', async () => {
    getBrsStandardsMock.mockResolvedValue([{ id: 'podium', name: 'Podium', pms: {} }])
    const { result, rerender } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)
    await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(1))

    eventsState.lastEvent = { id: 2, type: 'update', entity: 'brand_standards', created_by: '', created_at: '' }
    rerender()
    await act(async () => {})

    expect(getBrsStandardsMock).toHaveBeenCalledTimes(1)
  })

  // Guards a failed fetch collapsing to an empty list, indistinguishable from a
  // genuinely unconfigured BRS brand.
  it('surfaces a failed fetch as an error, not an indistinguishable empty list', async () => {
    let rejectFetch!: (e: unknown) => void
    getBrsStandardsMock.mockImplementation(
      () => new Promise((_resolve, reject) => { rejectFetch = reject }),
    )

    const { result } = renderHook(() => useSPVCalculator())
    selectBrsCultivar(result)

    await waitFor(() => expect(result.current.standardsLoading).toBe(true))
    expect(result.current.standardsError).toBeNull()

    await act(async () => {
      rejectFetch(new Error('network down'))
    })

    await waitFor(() => expect(result.current.standardsLoading).toBe(false))
    expect(result.current.standardsError).not.toBeNull()
    expect(result.current.standards).toEqual([])
  })

  it('a genuinely empty BRS standards response is not reported as an error', async () => {
    getBrsStandardsMock.mockResolvedValue([])

    const { result } = renderHook(() => useSPVCalculator())
    selectBrsCultivar(result)

    await waitFor(() => expect(result.current.standardsLoading).toBe(false))
    expect(result.current.standardsError).toBeNull()
    expect(result.current.standards).toEqual([])
  })
})
