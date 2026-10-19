import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useSettledCommit } from './useSettledCommit'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

function hide() {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('useSettledCommit', () => {
  it('commits once, with the last value, after the typing settles', () => {
    const commit = vi.fn()
    const { result } = renderHook(() => useSettledCommit(commit, 500))

    result.current.schedule('1')
    vi.advanceTimersByTime(300)
    result.current.schedule('12')
    vi.advanceTimersByTime(300)
    expect(commit).not.toHaveBeenCalled()

    vi.advanceTimersByTime(200)
    expect(commit).toHaveBeenCalledTimes(1)
    expect(commit).toHaveBeenCalledWith('12')
  })

  it('flushes at once when the page is hidden', () => {
    const commit = vi.fn()
    const { result } = renderHook(() => useSettledCommit(commit, 500))
    result.current.schedule('12,5')

    hide()

    expect(commit).toHaveBeenCalledWith('12,5')
    vi.advanceTimersByTime(1000)
    expect(commit).toHaveBeenCalledTimes(1)
  })

  it('flushes on unmount instead of losing the last value', () => {
    const commit = vi.fn()
    const { result, unmount } = renderHook(() => useSettledCommit(commit, 500))
    result.current.schedule('12,5')

    unmount()

    expect(commit).toHaveBeenCalledWith('12,5')
  })

  it('commits nothing once cancelled', () => {
    const commit = vi.fn()
    const { result, unmount } = renderHook(() => useSettledCommit(commit, 500))
    result.current.schedule('12,5')

    result.current.cancel()
    vi.advanceTimersByTime(1000)
    unmount()

    expect(commit).not.toHaveBeenCalled()
  })

  it('calls the latest commit, not the one from when it was scheduled', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { result, rerender } = renderHook(({ commit }) => useSettledCommit(commit, 500), { initialProps: { commit: first } })
    result.current.schedule('7')

    rerender({ commit: second })
    vi.advanceTimersByTime(500)

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledWith('7')
  })
})
