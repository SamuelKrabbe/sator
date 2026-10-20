import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import type { CultivarDetailsResponse } from '@/features/cultivars'
import { CultivarsContext } from '@/features/cultivars/context/CultivarsContext'
import { useContext } from 'react'
import { CultivarsProvider } from './CultivarsProvider'

const { getCultivarsMock, getCultivarsWithDetailsMock, getDetailsMock } = vi.hoisted(() => ({
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getDetailsMock: vi.fn(),
}))

vi.mock('@/features/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => ({ brand: { id: 'brand-1' } }),
}))

vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
    getCultivarDetailsByCultivarID: getDetailsMock,
}))

// Ids differ per test: the details cache is IndexedDB, which outlives a test.
function Probe({ ids = ['a', 'b'] }: { ids?: [string, string] }) {
    const ctx = useContext(CultivarsContext)!
    return (
        <div>
            <span data-testid="error">{ctx.error ? 'error' : 'none'}</span>
            <span data-testid="loading">{String(ctx.isLoading)}</span>
            <span data-testid="details">{ctx.details?.id ?? 'none'}</span>
            <button onClick={() => ctx.setCultivarId(ids[0])}>select first</button>
            <button onClick={() => ctx.setCultivarId(ids[1])}>select second</button>
            <button onClick={() => void ctx.refetch()}>refetch</button>
        </div>
    )
}

function renderProvider(ids?: [string, string]) {
    return render(
        <CultivarsProvider>
            <Probe ids={ids} />
        </CultivarsProvider>,
    )
}

function detailsFor(id: string): CultivarDetailsResponse {
    return { id: `details-${id}`, cultivar_id: id }
}

function deferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

const click = (name: string) => act(async () => screen.getByRole('button', { name }).click())

describe('CultivarsProvider state', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        getCultivarsMock.mockResolvedValue([])
        getCultivarsWithDetailsMock.mockResolvedValue([])
    })

    it('clears the error once a later load succeeds', async () => {
        getCultivarsMock.mockRejectedValueOnce(new Error('offline'))

        renderProvider()
        await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('error'))

        await click('refetch')

        await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('none'))
    })

    it('keeps a slow response for an old cultivar from overwriting the newer one', async () => {
        const slow = deferred<CultivarDetailsResponse>()
        getDetailsMock.mockImplementation((id: string) =>
            id === 'race-a' ? slow.promise : Promise.resolve(detailsFor(id)),
        )

        renderProvider(['race-a', 'race-b'])
        await click('select first')
        await click('select second')
        await waitFor(() => expect(screen.getByTestId('details')).toHaveTextContent('details-race-b'))

        await act(async () => slow.resolve(detailsFor('race-a')))

        expect(screen.getByTestId('details')).toHaveTextContent('details-race-b')
    })

    it('drops the previous cultivar details while the next one loads', async () => {
        const next = deferred<CultivarDetailsResponse>()
        getDetailsMock.mockImplementation((id: string) =>
            id === 'clear-b' ? next.promise : Promise.resolve(detailsFor(id)),
        )

        renderProvider(['clear-a', 'clear-b'])
        await click('select first')
        await waitFor(() => expect(screen.getByTestId('details')).toHaveTextContent('details-clear-a'))
        await click('select second')

        expect(screen.getByTestId('details')).toHaveTextContent('none')
        await act(async () => next.resolve(detailsFor('clear-b')))
    })

    it('surfaces a failed details fetch as an error instead of an unhandled rejection', async () => {
        getDetailsMock.mockRejectedValue(new Error('boom'))

        renderProvider(['fail-a', 'fail-b'])
        await click('select first')

        await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('error'))
        await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'))
    })

    // Offline, the worker answers from its cache with a normal 200, so "now" would stamp
    // old data as fresh; the Date the response carries is when it was really served.
    it('stamps the sync with the Date the response was served', async () => {
        localStorage.removeItem('sator-sync-stamps')
        const at = Math.floor((Date.now() - 12 * 3_600_000) / 1000) * 1000
        const served = (onResponse?: (res: Response) => void) =>
            onResponse?.(new Response(null, { headers: { Date: new Date(at).toUTCString() } }))
        getCultivarsMock.mockImplementation(async (onResponse?: (res: Response) => void) => {
            served(onResponse)
            return [{ id: 'stamp-a', name: 'Stamp A' }]
        })
        getCultivarsWithDetailsMock.mockImplementation(async (onResponse?: (res: Response) => void) => {
            served(onResponse)
            return [{ id: 'stamp-a', name: 'Stamp A' }]
        })

        renderProvider()

        await waitFor(() => expect(getCultivarsWithDetailsMock).toHaveBeenCalled())
        await waitFor(() => expect(JSON.parse(localStorage.getItem('sator-sync-stamps') ?? '{}').cultivars).toBe(at))
    })
})
