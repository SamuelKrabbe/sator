import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { useEffect, type ReactNode } from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { EventsProvider } from './EventsProvider'
import { useEvents } from './EventsContext'
import { refreshSession } from '@/features/auth/api/auth'
import { getLastEventID } from '@/features/events/storage'

// O jsdom não tem EventSource; este stub guarda a instância para um teste disparar
// nela um frame nomeado como o servidor faria.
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

// O que o AuthProvider faz: o stream segue a marca que estiver logada.
function Session({ id, children }: { id: string | null; children?: ReactNode }) {
    const { bindSession } = useEvents()
    useEffect(() => bindSession(id), [bindSession, id])
    return <>{children}</>
}

function Probe() {
    const { refreshAt } = useEvents()
    return <span data-testid="refresh">{refreshAt}</span>
}

beforeEach(() => {
    FakeEventSource.last = null
    FakeEventSource.opened = 0
    vi.mocked(refreshSession).mockClear()
    vi.mocked(getLastEventID).mockResolvedValue(null)
    vi.stubGlobal('EventSource', FakeEventSource)
})

describe('EventsProvider session_refresh', () => {
    it('starts at zero and bumps refreshAt on every frame', async () => {
        const { getByTestId } = render(<EventsProvider><Session id="brand-1"><Probe /></Session></EventsProvider>)
        await waitFor(() => expect(FakeEventSource.last).not.toBeNull())
        expect(getByTestId('refresh').textContent).toBe('0')

        FakeEventSource.last!.emit('session_refresh')
        await waitFor(() => expect(getByTestId('refresh').textContent).not.toBe('0'))
        const first = getByTestId('refresh').textContent

        // Contador, não booleano: a segunda mudança ainda precisa ser observável.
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
        const { getByTestId } = render(<EventsProvider><Session id="brand-1"><RevokeProbe /></Session></EventsProvider>)
        await waitFor(() => expect(FakeEventSource.last).not.toBeNull())

        FakeEventSource.last!.emit('session_revoked', '{"reason":"partner_inactive"}')
        await waitFor(() => expect(getByTestId('revoke').textContent).toBe('partner_inactive'))

        // O que uma API anterior ao motivo envia.
        FakeEventSource.last!.emit('session_revoked', '{}')
        await waitFor(() => expect(getByTestId('revoke').textContent).toBe('sessions_revoked'))
    })
})

describe('EventsProvider reconnect', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('renews the session before reopening a stream that dropped', async () => {
        render(<EventsProvider><Session id="brand-1"><Probe /></Session></EventsProvider>)
        await vi.advanceTimersByTimeAsync(0)
        const dropped = FakeEventSource.last!

        act(() => dropped.onerror!())
        await vi.advanceTimersByTimeAsync(3000)

        // Um cookie de acesso expirado é o motivo comum de o stream levar 401, e o
        // EventSource não consegue renová-lo sozinho.
        expect(refreshSession).toHaveBeenCalledTimes(1)
        expect(FakeEventSource.last).not.toBe(dropped)
    })

    it('backs off instead of reconnecting every three seconds', async () => {
        render(<EventsProvider><Session id="brand-1"><Probe /></Session></EventsProvider>)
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
        render(<EventsProvider><Session id="brand-1"><Probe /></Session></EventsProvider>)
        await vi.advanceTimersByTimeAsync(0)

        act(() => FakeEventSource.last!.onerror!())
        await vi.advanceTimersByTimeAsync(3000)
        act(() => FakeEventSource.last!.onopen!())

        act(() => FakeEventSource.last!.onerror!())
        await vi.advanceTimersByTimeAsync(3000)
        expect(FakeEventSource.opened).toBe(3)
    })

    // useOffline reinicia o timer de confirmação sempre que o erro some, então limpar no início
    // de uma tentativa que depois falha esconde o ícone offline por mais 5s.
    it('keeps the error across a reconnect attempt until a stream opens', async () => {
        const seen: (Error | null)[] = []
        function ErrorProbe() {
            const { error } = useEvents()
            seen.push(error)
            return null
        }
        render(<EventsProvider><Session id="brand-1"><ErrorProbe /></Session></EventsProvider>)
        await vi.advanceTimersByTimeAsync(0)

        act(() => FakeEventSource.last!.onerror!())
        expect(seen.at(-1)).not.toBeNull()
        const failedAt = seen.length

        await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
        expect(FakeEventSource.opened).toBe(2)
        expect(seen.slice(failedAt).every((error) => error !== null)).toBe(true)

        act(() => FakeEventSource.last!.onopen!())
        expect(seen.at(-1)).toBeNull()
    })
})

describe('EventsProvider session binding', () => {
    it('opens no stream while nobody is signed in', async () => {
        render(<EventsProvider><Session id={null} /></EventsProvider>)
        await act(async () => {})

        expect(FakeEventSource.opened).toBe(0)
    })

    // Um stream autenticado como a marca anterior levaria a revogação dela para a
    // próxima sessão e perderia os frames da nova marca.
    it('reopens the stream for the next brand and closes it on sign-out', async () => {
        const { rerender } = render(<EventsProvider><Session id="brand-a" /></EventsProvider>)
        await waitFor(() => expect(FakeEventSource.opened).toBe(1))
        const first = FakeEventSource.last!

        rerender(<EventsProvider><Session id="brand-b" /></EventsProvider>)
        await waitFor(() => expect(FakeEventSource.opened).toBe(2))
        expect(first.close).toHaveBeenCalled()
        const second = FakeEventSource.last!

        rerender(<EventsProvider><Session id={null} /></EventsProvider>)
        await waitFor(() => expect(second.close).toHaveBeenCalled())
        expect(FakeEventSource.opened).toBe(2)
    })

    it('does not let a connect still in flight for the previous brand open a stream', async () => {
        let release!: (id: number | null) => void
        vi.mocked(getLastEventID).mockImplementationOnce(() => new Promise((resolve) => { release = resolve }))

        const { rerender } = render(<EventsProvider><Session id="brand-a" /></EventsProvider>)
        await waitFor(() => expect(release).toBeDefined())
        rerender(<EventsProvider><Session id="brand-b" /></EventsProvider>)
        await waitFor(() => expect(FakeEventSource.opened).toBe(1))
        const current = FakeEventSource.last!

        await act(async () => release(null))

        expect(FakeEventSource.opened).toBe(1)
        expect(current.close).not.toHaveBeenCalled()
    })
})
