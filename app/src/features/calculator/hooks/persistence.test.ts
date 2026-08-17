import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { toaster } from '@/components/ui'
import { resetPersistenceWarning } from '@/lib/sessionStore'
import { useComparisons } from './useComparisons'
import { type ComparisonEntry } from '@/features/calculator'

const KEY = 'spv-calculator-comparisons'

const entry = (id: string): ComparisonEntry => ({
  id,
  addedAt: 1,
  cultivarName: 'Teste',
  standardName: 'Golden',
  form: { pricePerKg: id } as ComparisonEntry['form'],
  result: {} as ComparisonEntry['result'],
})

describe('comparison persistence warnings', () => {
  beforeEach(() => {
    sessionStorage.clear()
    resetPersistenceWarning()
    vi.spyOn(toaster, 'create').mockImplementation(() => '')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('tells the user when a stored calculation was discarded as unreadable', () => {
    sessionStorage.setItem(KEY, JSON.stringify([entry('a'), { id: 'broken' }]))

    renderHook(() => useComparisons())

    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Parte da comparação não pôde ser recuperada' }),
    )
  })

  it('stays quiet when everything stored comes back', () => {
    sessionStorage.setItem(KEY, JSON.stringify([entry('a')]))

    renderHook(() => useComparisons())

    expect(toaster.create).not.toHaveBeenCalled()
  })

  it('warns once when the device refuses to persist, not once per write', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError')
    })

    const first = renderHook(() => useComparisons())
    first.rerender()
    renderHook(() => useComparisons())

    expect(setItem).toHaveBeenCalled()
    expect(toaster.create).toHaveBeenCalledTimes(1)
    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Não foi possível salvar neste dispositivo',
        type: 'warning',
      }),
    )
  })
})
