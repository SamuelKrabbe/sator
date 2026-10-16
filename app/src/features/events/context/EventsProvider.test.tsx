import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { act, render, waitFor } from '@testing-library/react'
import { EventsProvider } from './EventsProvider'
import { useEvents } from './EventsContext'
import { refreshSession } from '@/features/auth/api/auth'

// jsdom has no EventSource; this stub records the instance so a test can fire a
// named frame at it the way the server would.
class FakeEventSource {
    static last: FakeEventSource | null = null
    static opened = 0
    listeners: Record<string, ((e: MessageEvent) => void)[]> = {}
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
    addEventListener(type: string, fn: (e: MessageEvent) => void) {
        (this.listeners[type] ||= []).push(fn)
    }
    emit(type: string, data = '{}') {
        this.listeners[type]?.forEach((fn) => fn(new MessageEvent(type, { data })))
    }
}

vi.mock('@/features/events/storage', () => ({
    saveLastEvent: vi.fn(),
    getLastEventID: vi.fn().mockResolvedValue(null),
}))

vi.mock('@/features/auth/api/auth', () => ({
    refreshSession: vi.fn().mockResolvedValue(true),
}))

function Probe() {
    const { refreshAt } = useEvents()
    return <span data-testid="refresh">{refreshAt}</span>
}

beforeEach(() => {
    FakeEventSource.last = null
    FakeEventSource.opened = 0
    vi.mocked(refreshSession).mockClear()
    vi.stubGlobal('EventSource', FakeEventSource)
})

describe('EventsProvider session_refresh', () => {
    it('starts at zero and bumps refreshAt on every frame', async () => {
        const { getByTestId } = render(<EventsProvider><Probe /></EventsProvider>)
        await waitFor(() => expect(FakeEventSource.last).not.toBeNull())
        expect(getByTestId('refresh').textContent).toBe('0')

        FakeEventSource.last!.emit('session_refresh')
        await waitFor(() => expect(getByTestId('refresh').textContent).not.toBe('0'))
        const first = getByTestId('refresh').textContent

        // A counter, not a boolean: the second flip must still be observable.
        FakeEventSource.last!.emit('session_refresh')
        await waitFor(() => expect(getByTestId('refresh').textContent).not.toBe(first))
    })
})

function RevokeProbe() {
    const { revokedAt, revokeReason } = useEvents()
    return <span data-testid="revoke">{revokedAt ? revokeReason : 'none'}</span>
}

describe('EventsProvider session_revoked', () => {
    it('carries the server\'s reason, and reads a bare frame as staff ending the session', async () => {
        const { getByTestId } = render(<EventsProvider><RevokeProbe /></EventsProvider>)
        await waitFor(() => expect(FakeEventSource.last).not.toBeNull())

        FakeEventSource.last!.emit('session_revoked', '{"reason":"partner_inactive"}')
        await waitFor(() => expect(getByTestId('revoke').textContent).toBe('partner_inactive'))

        // What an API older than the reason sends.
        FakeEventSource.last!.emit('session_revoked', '{}')
        await waitFor(() => expect(getByTestId('revoke').textContent).toBe('sessions_revoked'))
    })
})

describe('EventsProvider reconnect', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('renews the session before reopening a stream that dropped', async () => {
        render(<EventsProvider><Probe /></EventsProvider>)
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
        render(<EventsProvider><Probe /></EventsProvider>)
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
        render(<EventsProvider><Probe /></EventsProvider>)
        await vi.advanceTimersByTimeAsync(0)

        act(() => FakeEventSource.last!.onerror!())
        await vi.advanceTimersByTimeAsync(3000)
        act(() => FakeEventSource.last!.onopen!())

        act(() => FakeEventSource.last!.onerror!())
        await vi.advanceTimersByTimeAsync(3000)
        expect(FakeEventSource.opened).toBe(3)
    })
})
