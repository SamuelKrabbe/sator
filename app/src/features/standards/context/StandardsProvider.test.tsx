import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { StandardsProvider } from './StandardsProvider'
import { useStandards } from '../useStandards'
import { deleteAllStandards, replaceAllStandards } from '../storage'
import { openDB } from '@/lib/db'

const { authState, eventsState, getStandardsMock, getBrsStandardsMock } = vi.hoisted(() => ({
    authState: { brand: null as { id: string; can_sell_brs: boolean } | null },
    eventsState: { lastEvent: null, error: null, revokedAt: 0, refreshAt: 0 },
    getStandardsMock: vi.fn(),
    getBrsStandardsMock: vi.fn(),
}))

vi.mock('@/features/auth', () => ({ useAuth: () => authState }))
// useEntitySync is a no-op here: these tests drive the session_refresh counter, not
// entity events. Its own coverage is in features/events/hooks.
vi.mock('@/features/events', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useEvents: () => eventsState,
    useEntitySync: () => {},
}))
vi.mock('../api', () => ({ getStandards: getStandardsMock }))
vi.mock('../brsApi', () => ({
    getBrsStandards: getBrsStandardsMock,
    getCachedBrsStandards: vi.fn().mockResolvedValue([]),
}))

function Probe() {
    const { standards, brsStandards } = useStandards()
    return <span data-testid="counts">{standards.length}:{brsStandards.length}</span>
}

function LoadingProbe() {
    const { standards, brsStandards, isLoading } = useStandards()
    return <span data-testid="state">{standards.length}:{brsStandards.length}:{String(isLoading)}</span>
}

function IdsProbe() {
    const { standards, brsStandards } = useStandards()
    return <span data-testid="ids">{standards.map((x) => x.id).join(',')}|{brsStandards.map((x) => x.id).join(',')}</span>
}

async function readStoredRows(): Promise<{ id: string; sessionBrandId: string }[]> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const req = db.transaction('standards', 'readonly').objectStore('standards').getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
    })
}

function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((r) => { resolve = r })
    return { promise, resolve }
}

const renderProvider = () => render(<StandardsProvider><Probe /></StandardsProvider>)

beforeEach(async () => {
    await deleteAllStandards()
    getStandardsMock.mockReset().mockResolvedValue([{ id: 's1', name: 'Podium', pms: {} }])
    getBrsStandardsMock.mockReset().mockResolvedValue([{ id: 'b1', name: 'Ponto Alto', pms: {} }])
    eventsState.refreshAt = 0
})

describe('StandardsProvider', () => {
    // The endpoint resolves to the session brand itself for a licensed brand, so the
    // request would return rows the plain standards store already holds.
    it('never fetches BRS standards for a brand that can sell BRS', async () => {
        authState.brand = { id: 'brand-1', can_sell_brs: true }

        const { getByTestId } = renderProvider()

        await waitFor(() => expect(getByTestId('counts').textContent).toBe('1:0'))
        expect(getBrsStandardsMock).not.toHaveBeenCalled()
    })

    it('prefetches BRS standards at boot for a brand that cannot', async () => {
        authState.brand = { id: 'brand-2', can_sell_brs: false }

        const { getByTestId } = renderProvider()

        await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(getByTestId('counts').textContent).toBe('1:1'))
    })

    // No cultivar is selected here: the point is that the list is already warm when
    // the user finally picks one.
    it('resyncs the BRS list on a session_refresh, because the licence may have moved', async () => {
        authState.brand = { id: 'brand-2', can_sell_brs: false }
        const { rerender } = renderProvider()
        await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(1))

        eventsState.refreshAt = 1
        rerender(<StandardsProvider><Probe /></StandardsProvider>)

        await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(2))
    })

    // A failed sync must not collapse into an empty list, which reads as a brand
    // with no standards at all.
    it('keeps the cached BRS list when the sync fails', async () => {
        authState.brand = { id: 'brand-2', can_sell_brs: false }
        const { getCachedBrsStandards } = await import('../brsApi')
        vi.mocked(getCachedBrsStandards).mockResolvedValueOnce([{ id: 'b1', name: 'Ponto Alto', pms: {} }])
        getBrsStandardsMock.mockRejectedValue(new TypeError('Failed to fetch'))
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

        const { getByTestId } = renderProvider()

        await waitFor(() => expect(consoleErrorSpy).toHaveBeenCalled())
        expect(getByTestId('counts').textContent).toBe('1:1')
        consoleErrorSpy.mockRestore()
    })

    // The previous brand's rows must not stay on screen while the next brand's load.
    it('drops the previous brand standards and reloads when the session brand changes', async () => {
        authState.brand = { id: 'brand-1', can_sell_brs: true }
        const { getByTestId, rerender } = render(<StandardsProvider><LoadingProbe /></StandardsProvider>)
        await waitFor(() => expect(getByTestId('state').textContent).toBe('1:0:false'))

        getStandardsMock.mockReturnValue(new Promise(() => {}))
        authState.brand = { id: 'brand-2', can_sell_brs: true }
        rerender(<StandardsProvider><LoadingProbe /></StandardsProvider>)

        expect(getByTestId('state').textContent).toBe('0:0:true')
    })

    // A slow fetch for brand A lands after the session moved to brand B: it must
    // neither paint A's list nor replace B's rows with A's.
    it('discards a standards fetch that resolves after the session brand changed', async () => {
        const slowA = deferred<{ id: string; name: string; pms: object }[]>()
        getStandardsMock
            .mockReturnValueOnce(slowA.promise)
            .mockResolvedValueOnce([{ id: 'sB', name: 'Do B', pms: {} }])
        authState.brand = { id: 'brand-1', can_sell_brs: true }
        const { getByTestId, rerender } = render(<StandardsProvider><IdsProbe /></StandardsProvider>)
        await waitFor(() => expect(getStandardsMock).toHaveBeenCalledTimes(1))

        authState.brand = { id: 'brand-2', can_sell_brs: true }
        rerender(<StandardsProvider><IdsProbe /></StandardsProvider>)
        await waitFor(() => expect(getByTestId('ids').textContent).toBe('sB|'))
        await waitFor(async () => expect(await readStoredRows()).toEqual([
            expect.objectContaining({ id: 'sB', sessionBrandId: 'brand-2' }),
        ]))

        slowA.resolve([{ id: 'sA', name: 'Do A', pms: {} }])
        await new Promise((resolve) => setTimeout(resolve, 20))

        expect(getByTestId('ids').textContent).toBe('sB|')
        expect(await readStoredRows()).toEqual([
            expect.objectContaining({ id: 'sB', sessionBrandId: 'brand-2' }),
        ])
    })

    it('writes nothing for a fetch that resolves after sign-out', async () => {
        const slowA = deferred<{ id: string; name: string; pms: object }[]>()
        getStandardsMock.mockReturnValueOnce(slowA.promise)
        authState.brand = { id: 'brand-1', can_sell_brs: true }
        const { getByTestId, rerender } = render(<StandardsProvider><IdsProbe /></StandardsProvider>)
        await waitFor(() => expect(getStandardsMock).toHaveBeenCalledTimes(1))

        authState.brand = null
        rerender(<StandardsProvider><IdsProbe /></StandardsProvider>)
        slowA.resolve([{ id: 'sA', name: 'Do A', pms: {} }])
        await new Promise((resolve) => setTimeout(resolve, 20))

        expect(getByTestId('ids').textContent).toBe('|')
        expect(await readStoredRows()).toEqual([])
    })

    it('discards a BRS fetch that resolves after the session brand changed', async () => {
        const slowA = deferred<{ id: string; name: string; pms: object }[]>()
        getBrsStandardsMock
            .mockReturnValueOnce(slowA.promise)
            .mockResolvedValueOnce([{ id: 'bB', name: 'Alto B', pms: {} }])
        authState.brand = { id: 'brand-1', can_sell_brs: false }
        const { getByTestId, rerender } = render(<StandardsProvider><IdsProbe /></StandardsProvider>)
        await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(1))

        authState.brand = { id: 'brand-2', can_sell_brs: false }
        rerender(<StandardsProvider><IdsProbe /></StandardsProvider>)
        await waitFor(() => expect(getByTestId('ids').textContent).toBe('s1|bB'))

        slowA.resolve([{ id: 'bA', name: 'Alto A', pms: {} }])
        await new Promise((resolve) => setTimeout(resolve, 20))

        expect(getByTestId('ids').textContent).toBe('s1|bB')
    })

    // Offline, the worker answers from its cache with a normal 200, so "now" would stamp
    // old data as fresh; the Date the response carries is when it was really served.
    describe('sync stamp', () => {
        const HOUR = 3_600_000
        const STAMPS_KEY = 'sator-sync-stamps'
        const stampOf = () => JSON.parse(localStorage.getItem(STAMPS_KEY) ?? '{}').standards as number
        const servedHoursAgo = (hours: number) => {
            const at = Math.floor((Date.now() - hours * HOUR) / 1000) * 1000
            const answer = async (onResponse?: (res: Response) => void) => {
                onResponse?.(new Response(null, { headers: { Date: new Date(at).toUTCString() } }))
                return [{ id: 's1', name: 'Podium', pms: {} }]
            }
            return { at, answer }
        }

        beforeEach(() => { localStorage.removeItem(STAMPS_KEY) })

        it('stamps a first load with the Date the response was served', async () => {
            const { at, answer } = servedHoursAgo(12)
            getStandardsMock.mockImplementation(answer)
            authState.brand = { id: 'brand-1', can_sell_brs: true }

            renderProvider()

            // The stamp is written after the rows are cached, so the list showing is not enough.
            await waitFor(() => expect(stampOf()).toBe(at))
        })

        it('stamps the background sync with the Date the response was served', async () => {
            await replaceAllStandards([{ id: 'old', name: 'Antigo', pms: {} }] as never, 'brand-1')
            const { at, answer } = servedHoursAgo(12)
            getStandardsMock.mockImplementation(answer)
            authState.brand = { id: 'brand-1', can_sell_brs: true }

            renderProvider()

            await waitFor(() => expect(stampOf()).toBe(at))
        })
    })
})
