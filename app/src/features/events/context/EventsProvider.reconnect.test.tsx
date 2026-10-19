import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect } from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { EventsProvider } from './EventsProvider'
import { useEvents } from './EventsContext'
import { clearLastEvent } from '@/features/events/storage'

// Real storage on purpose: the bug lived in the seam between the provider and the store,
// which the sibling suite mocks away.
class FakeEventSource {
    static instances: FakeEventSource[] = []
    onmessage: ((e: MessageEvent) => void) | null = null
    onopen: (() => void) | null = null
    onerror: (() => void) | null = null
    close = vi.fn()
    url: string
    constructor(url: string) {
        this.url = url
        FakeEventSource.instances.push(this)
    }
    addEventListener() {}
}

vi.mock('@/features/auth/api/auth', () => ({
    refreshSession: vi.fn().mockResolvedValue(true),
}))

function Session({ id }: { id: string }) {
    const { bindSession } = useEvents()
    useEffect(() => bindSession(id), [bindSession, id])
    return null
}

beforeEach(async () => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    await clearLastEvent()
})

describe('EventsProvider reconnect', () => {
    it('asks for everything after the last event it stored', async () => {
        render(<EventsProvider><Session id="brand-1" /></EventsProvider>)
        await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
        expect(new URL(FakeEventSource.instances[0].url).searchParams.has('lastEventID')).toBe(false)

        const first = FakeEventSource.instances[0]
        await act(async () => {
            first.onmessage!(new MessageEvent('message', { data: JSON.stringify({ id: 41, entity: 'standards' }) }))
            first.onmessage!(new MessageEvent('message', { data: JSON.stringify({ id: 42, entity: 'standards' }) }))
        })
        // The handler stores before it publishes, so a published event is a stored one.
        await waitFor(() => expect(first.onmessage).not.toBeNull())

        // 'online' reconnects at once; the backoff timer would need fake timers over IndexedDB.
        await act(async () => { window.dispatchEvent(new Event('online')) })
        await waitFor(() => expect(FakeEventSource.instances).toHaveLength(2))

        expect(new URL(FakeEventSource.instances[1].url).searchParams.get('lastEventID')).toBe('42')
    })
})
