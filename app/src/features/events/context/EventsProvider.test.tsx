import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { EventsProvider } from './EventsProvider'
import { useEvents } from './EventsContext'

// jsdom has no EventSource; this stub records the instance so a test can fire a
// named frame at it the way the server would.
class FakeEventSource {
    static last: FakeEventSource | null = null
    listeners: Record<string, ((e: MessageEvent) => void)[]> = {}
    onmessage: ((e: MessageEvent) => void) | null = null
    onerror: (() => void) | null = null
    close = vi.fn()
    url: string
    constructor(url: string) {
        this.url = url
        FakeEventSource.last = this
    }
    addEventListener(type: string, fn: (e: MessageEvent) => void) {
        (this.listeners[type] ||= []).push(fn)
    }
    emit(type: string) {
        this.listeners[type]?.forEach((fn) => fn(new MessageEvent(type, { data: '{}' })))
    }
}

vi.mock('@/features/events/storage', () => ({
    saveLastEvent: vi.fn(),
    getLastEventID: vi.fn().mockResolvedValue(null),
}))

function Probe() {
    const { refreshAt } = useEvents()
    return <span data-testid="refresh">{refreshAt}</span>
}

beforeEach(() => {
    FakeEventSource.last = null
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
