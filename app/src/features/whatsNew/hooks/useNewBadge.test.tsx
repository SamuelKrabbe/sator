import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { NEW_FEATURE_TTL_MS, markFeatureShown, settleFirstRun } from '../storage'
import { useNewBadge } from './useNewBadge'

beforeEach(() => localStorage.clear())

const predatingSeller = () => localStorage.setItem('legalAcceptance', '{"version":"old"}')

describe('useNewBadge', () => {
  it('is new for a seller who predates the feature, and records when it was first shown', () => {
    predatingSeller()
    settleFirstRun()
    const { result } = renderHook(() => useNewBadge('history'))

    expect(result.current.isNew).toBe(true)
    expect(JSON.parse(localStorage.getItem('newFeatures') ?? '{}').history).toMatchObject({ used: false })
  })

  it('hides for good once the feature is used', () => {
    predatingSeller()
    const { result, rerender } = renderHook(() => useNewBadge('plantTarget'))

    act(() => result.current.markUsed())
    rerender()

    expect(result.current.isNew).toBe(false)
    expect(useNewBadgeStored('plantTarget').used).toBe(true)
  })

  it('shares the state between two badges of one feature', () => {
    predatingSeller()
    const a = renderHook(() => useNewBadge('history'))
    const b = renderHook(() => useNewBadge('history'))

    act(() => a.result.current.markUsed())

    expect(b.result.current.isNew).toBe(false)
  })

  it('hides 30 days after it was first shown', () => {
    predatingSeller()
    markFeatureShown('history', Date.now() - NEW_FEATURE_TTL_MS - 1)
    const { result } = renderHook(() => useNewBadge('history'))

    expect(result.current.isNew).toBe(false)
  })

  it('never shows for a seller who started after the changelog existed', () => {
    settleFirstRun()
    predatingSeller()
    const { result } = renderHook(() => useNewBadge('history'))

    expect(result.current.isNew).toBe(false)
  })
})

function useNewBadgeStored(id: string): { used: boolean } {
  return JSON.parse(localStorage.getItem('newFeatures') ?? '{}')[id]
}
