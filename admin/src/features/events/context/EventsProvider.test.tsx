import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { act, render } from '@testing-library/react'
import { EventsProvider } from './EventsProvider'
import { refreshSession } from '@/features/auth/api/auth'

// jsdom has no EventSource; this stub records every instance so a test can see
// how often the provider reopened the stream.
class FakeEventSource {
    static last: FakeEventSource | null = null
    static opened = 0
    onmessage: ((e: MessageEvent) => void) | null = null
    onopen: (() => void) | null = null
    onerror: (() => void) | null = null
    close = vi.fn()
    url: string
    constructor(url: string) {
        this.url = url
        FakeEventSource.last = this
        FakeEventSource.opened += 1
    }
    addEventListener() { }
}

vi.mock('@/features/auth', () => ({
    useAuth: () => ({ isAuthenticated: true, isLoading: false }),
}))

vi.mock('@/features/auth/api/auth', () => ({
    refreshSession: vi.fn().mockResolvedValue(true),
}))

beforeEach(() => {
    FakeEventSource.last = null
    FakeEventSource.opened = 0
    vi.mocked(refreshSession).mockClear()
    vi.stubGlobal('EventSource', FakeEventSource)
    vi.useFakeTimers()
})

afterEach(() => vi.useRealTimers())

describe('EventsProvider reconnect', () => {
    it('renews the session before reopening a stream that dropped', async () => {
        render(<EventsProvider><span /></EventsProvider>)
        await vi.advanceTimersByTimeAsync(0)
        const dropped = FakeEventSource.last!

        act(() => dropped.onerror!())
        await vi.advanceTimersByTimeAsync(3000)

        // An expired access cookie is the common reason the stream 401s, and
        // EventSource cannot renew one by itself.
        expect(refreshSession).toHaveBeenCalledTimes(1)
        expect(FakeEventSource.last).not.toBe(dropped)
    })

    it('backs off instead of reconnecting every three seconds', async () => {
        render(<EventsProvider><span /></EventsProvider>)
        await vi.advanceTimersByTimeAsync(0)
        expect(FakeEventSource.opened).toBe(1)

        act(() => FakeEventSource.last!.onerror!())
        await vi.advanceTimersByTimeAsync(2999)
        expect(FakeEventSource.opened).toBe(1)
        await vi.advanceTimersByTimeAsync(1)
        expect(FakeEventSource.opened).toBe(2)

        act(() => FakeEventSource.last!.onerror!())
        await vi.advanceTimersByTimeAsync(3000)
        expect(FakeEventSource.opened).toBe(2)
        await vi.advanceTimersByTimeAsync(3000)
        expect(FakeEventSource.opened).toBe(3)
    })

    it('starts over at the short delay once a stream opens', async () => {
        render(<EventsProvider><span /></EventsProvider>)
        await vi.advanceTimersByTimeAsync(0)

        act(() => FakeEventSource.last!.onerror!())
        await vi.advanceTimersByTimeAsync(3000)
        act(() => FakeEventSource.last!.onopen!())

        act(() => FakeEventSource.last!.onerror!())
        await vi.advanceTimersByTimeAsync(3000)
        expect(FakeEventSource.opened).toBe(3)
    })
})
