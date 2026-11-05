import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useWakeLock } from './useWakeLock'

type Sentinel = EventTarget & { release: ReturnType<typeof vi.fn> }

// Um sentinel real é um EventTarget que dispara 'release' quando o lock acaba, seja quem o encerrou.
function makeSentinel(): Sentinel {
  const target = new EventTarget() as Sentinel
  target.release = vi.fn(async () => {
    target.dispatchEvent(new Event('release'))
  })
  return target
}

const IDLE_MS = 600_000

describe('useWakeLock', () => {
  let request: ReturnType<typeof vi.fn>
  let sentinels: Sentinel[]

  const setVisibility = (state: 'visible' | 'hidden') => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
    document.dispatchEvent(new Event('visibilitychange'))
  }

  beforeEach(() => {
    vi.useFakeTimers()
    sentinels = []
    request = vi.fn(async () => {
      const sentinel = makeSentinel()
      sentinels.push(sentinel)
      return sentinel
    })
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
  })

  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).wakeLock
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('requests while active and visible, releases when inactive', async () => {
    const { rerender } = renderHook(({ active }) => useWakeLock(active), { initialProps: { active: true } })
    await act(async () => {})

    expect(request).toHaveBeenCalledWith('screen')
    expect(sentinels).toHaveLength(1)

    rerender({ active: false })

    expect(sentinels[0].release).toHaveBeenCalledTimes(1)
  })

  it('requests nothing while inactive', async () => {
    renderHook(() => useWakeLock(false))
    await act(async () => {})

    expect(request).not.toHaveBeenCalled()
  })

  it('releases after 10 minutes without input and re-acquires on the next pointerdown', async () => {
    renderHook(() => useWakeLock(true))
    await act(async () => {})

    await act(async () => { vi.advanceTimersByTime(IDLE_MS) })
    expect(sentinels[0].release).toHaveBeenCalledTimes(1)

    await act(async () => { window.dispatchEvent(new Event('pointerdown')) })
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('input keeps the lock alive past the idle window', async () => {
    renderHook(() => useWakeLock(true))
    await act(async () => {})

    await act(async () => { vi.advanceTimersByTime(IDLE_MS - 1000) })
    await act(async () => { window.dispatchEvent(new Event('keydown')) })
    await act(async () => { vi.advanceTimersByTime(IDLE_MS - 1000) })

    expect(sentinels[0].release).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('re-acquires on visibilitychange back to visible', async () => {
    renderHook(() => useWakeLock(true))
    await act(async () => {})

    // O navegador solta o lock sozinho quando a página fica oculta.
    await act(async () => {
      sentinels[0].dispatchEvent(new Event('release'))
      setVisibility('hidden')
    })
    expect(request).toHaveBeenCalledTimes(1)

    await act(async () => { setVisibility('visible') })
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('a request resolving after unmount is released at once', async () => {
    let resolveRequest!: (sentinel: Sentinel) => void
    request.mockImplementationOnce(() => new Promise<Sentinel>((resolve) => { resolveRequest = resolve }))
    const { unmount } = renderHook(() => useWakeLock(true))

    unmount()
    const late = makeSentinel()
    await act(async () => { resolveRequest(late) })

    expect(late.release).toHaveBeenCalledTimes(1)
  })

  it('a request resolving after active went false is released at once', async () => {
    let resolveRequest!: (sentinel: Sentinel) => void
    request.mockImplementationOnce(() => new Promise<Sentinel>((resolve) => { resolveRequest = resolve }))
    const { rerender } = renderHook(({ active }) => useWakeLock(active), { initialProps: { active: true } })

    rerender({ active: false })
    const late = makeSentinel()
    await act(async () => { resolveRequest(late) })

    expect(late.release).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the API is missing', async () => {
    delete (navigator as unknown as Record<string, unknown>).wakeLock

    expect(() => renderHook(() => useWakeLock(true))).not.toThrow()
    await act(async () => {})
  })

  it('warns and throws nothing when the request is rejected', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    request.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'))

    expect(() => renderHook(() => useWakeLock(true))).not.toThrow()
    await act(async () => {})

    expect(warn).toHaveBeenCalledTimes(1)
  })
})
