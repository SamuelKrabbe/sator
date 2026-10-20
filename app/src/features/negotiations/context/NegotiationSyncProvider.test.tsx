import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import type { NegotiationPayload } from '../types'
import { enqueueNegotiation, getQueuedNegotiations, removeQueuedNegotiation } from '../storage/negotiationQueue'
import { NegotiationSyncProvider } from './NegotiationSyncProvider'
import { requestNegotiationFlush } from './flushSignal'

const { authState } = vi.hoisted(() => ({ authState: { brand: { id: 'brand-a' } as { id: string } | null } }))

vi.mock('@/features/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => authState,
}))

const realFetch = globalThis.fetch
const DAY = 86_400_000

const payload = (id: string): NegotiationPayload => ({
    id,
    kind: 'calculation',
    format: 'pdf',
    delivery: 'shared',
    currency: 'BRL',
    client_name: `client ${id}`,
    farm_name: '',
    delivered_at: '2026-10-19T14:30:00.000Z',
    items: [],
})

// A fresh element per call: rerendering the same one lets React bail out.
const tree = () => <NegotiationSyncProvider><span /></NegotiationSyncProvider>

const queuedIds = async () => (await getQueuedNegotiations()).map((item) => item.id).sort()
const sentIds = (fetchMock: ReturnType<typeof vi.fn>) =>
    fetchMock.mock.calls
        .filter(([url]) => String(url).endsWith('/negotiations'))
        .map(([, init]) => JSON.parse(init.body).id as string)

function answer(status: number) {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: 'x', code: 'x' }), { status }))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    return fetchMock
}

describe('NegotiationSyncProvider', () => {
    beforeEach(async () => {
        authState.brand = { id: 'brand-a' }
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        for (const id of await queuedIds()) await removeQueuedNegotiation(id)
    })

    afterEach(() => {
        globalThis.fetch = realFetch
        vi.restoreAllMocks()
    })

    it('uploads the queued payload and removes it', async () => {
        const fetchMock = answer(201)
        await enqueueNegotiation(payload('n-1'), 'brand-a')

        render(tree())

        await waitFor(async () => expect(await queuedIds()).toEqual([]))
        expect(sentIds(fetchMock)).toEqual(['n-1'])
    })

    it('drops an item the server rejected with a 400 and still sends the rest', async () => {
        const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
            const bad = JSON.parse(init.body as string).id === 'bad'
            return new Response(JSON.stringify({ error: 'invalid', code: 'invalid_negotiation' }), { status: bad ? 400 : 201 })
        })
        globalThis.fetch = fetchMock as unknown as typeof fetch
        await enqueueNegotiation(payload('bad'), 'brand-a', new Date(Date.now() - 2000))
        await enqueueNegotiation(payload('good'), 'brand-a', new Date(Date.now() - 1000))

        render(tree())

        await waitFor(async () => expect(await queuedIds()).toEqual([]))
        expect(sentIds(fetchMock).sort()).toEqual(['bad', 'good'])
        expect(console.warn).toHaveBeenCalled()
    })

    // Go's router answers a missing route with plain text, which the app deployed ahead of the API hits.
    it('keeps an item when the API answers a 4xx with no code', async () => {
        const fetchMock = vi.fn(async () => new Response('404 page not found\n', { status: 404 }))
        globalThis.fetch = fetchMock as unknown as typeof fetch
        await enqueueNegotiation(payload('n-1'), 'brand-a')
        await enqueueNegotiation(payload('n-2'), 'brand-a')

        render(tree())

        await waitFor(() => expect(sentIds(fetchMock)).toHaveLength(1))
        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(sentIds(fetchMock)).toEqual(['n-1'])
        expect(await queuedIds()).toEqual(['n-1', 'n-2'])
    })

    it('keeps the queue and stops draining on a 5xx', async () => {
        const fetchMock = answer(503)
        await enqueueNegotiation(payload('n-1'), 'brand-a')
        await enqueueNegotiation(payload('n-2'), 'brand-a')

        render(tree())

        await waitFor(() => expect(sentIds(fetchMock)).toHaveLength(1))
        expect(await queuedIds()).toEqual(['n-1', 'n-2'])
    })

    it('keeps the queue and stops draining on a network failure', async () => {
        const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
        globalThis.fetch = fetchMock as unknown as typeof fetch
        await enqueueNegotiation(payload('n-1'), 'brand-a')
        await enqueueNegotiation(payload('n-2'), 'brand-a')

        render(tree())

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
        expect(await queuedIds()).toEqual(['n-1', 'n-2'])
    })

    describe('retrying without an online event', () => {
        // Only the timers: fake-indexeddb settles on setImmediate, which must keep running.
        beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
        afterEach(() => { vi.useRealTimers() })

        async function advanceUntil(check: () => Promise<boolean> | boolean, ms: number) {
            for (let waited = 0; waited <= ms; waited += 250) {
                if (await check()) return
                await vi.advanceTimersByTimeAsync(250)
            }
            throw new Error(`condition not met within ${ms}ms`)
        }

        // Android fires "online" before the network carries traffic; that drain failed and
        // nothing retried it until the next launch.
        it('retries a drain that failed on its own', async () => {
            const fetchMock = vi.fn()
                .mockRejectedValueOnce(new TypeError('Failed to fetch'))
                .mockResolvedValue(new Response('{}', { status: 201 }))
            globalThis.fetch = fetchMock as unknown as typeof fetch
            await enqueueNegotiation(payload('n-1'), 'brand-a')

            render(tree())

            await advanceUntil(async () => (await queuedIds()).length === 0, 20_000)
            expect(sentIds(fetchMock)).toEqual(['n-1', 'n-1'])
        })

        it('retries when the app comes back to the foreground', async () => {
            const fetchMock = answer(201)
            render(tree())
            // Let the mount drain finish on the empty queue, or it picks up the item itself.
            for (let tick = 0; tick < 50; tick++) await new Promise((resolve) => setImmediate(resolve))

            await enqueueNegotiation(payload('n-1'), 'brand-a')
            document.dispatchEvent(new Event('visibilitychange'))

            await advanceUntil(async () => (await queuedIds()).length === 0, 1_000)
            expect(sentIds(fetchMock)).toEqual(['n-1'])
        })

        it('stops retrying once unmounted', async () => {
            const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
            globalThis.fetch = fetchMock as unknown as typeof fetch
            await enqueueNegotiation(payload('n-1'), 'brand-a')
            const { unmount } = render(tree())
            await advanceUntil(() => fetchMock.mock.calls.length === 1, 1_000)

            unmount()
            await vi.advanceTimersByTimeAsync(120_000)

            expect(fetchMock).toHaveBeenCalledTimes(1)
        })
    })

    // About the session or the moment, not the item: it may still go through later.
    it.each([401, 403, 408, 429])('keeps an item rejected with %i', async (status) => {
        const fetchMock = answer(status)
        await enqueueNegotiation(payload('n-1'), 'brand-a')
        await enqueueNegotiation(payload('n-2'), 'brand-a')

        render(tree())

        // A 401 is retried once after the session refresh, so count items, not requests.
        await waitFor(() => expect([...new Set(sentIds(fetchMock))]).toEqual(['n-1']))
        await new Promise((resolve) => setTimeout(resolve, 20))
        expect([...new Set(sentIds(fetchMock))]).toEqual(['n-1'])
        expect(await queuedIds()).toEqual(['n-1', 'n-2'])
    })

    // The API credits a negotiation to whoever's session sends it.
    describe('attribution (Review Focus 1)', () => {
        it('never uploads a brand A record under a brand B session, and keeps it queued', async () => {
            const fetchMock = answer(201)
            authState.brand = { id: 'brand-b' }
            await enqueueNegotiation(payload('a-item'), 'brand-a', new Date(Date.now() - 2000))
            await enqueueNegotiation(payload('b-item'), 'brand-b', new Date(Date.now() - 1000))

            render(tree())

            await waitFor(async () => expect(await queuedIds()).toEqual(['a-item']))
            expect(sentIds(fetchMock)).toEqual(['b-item'])
        })

        it('uploads the record once its own brand signs in again', async () => {
            const fetchMock = answer(201)
            authState.brand = { id: 'brand-b' }
            await enqueueNegotiation(payload('a-item'), 'brand-a')
            const { rerender } = render(tree())
            await new Promise((resolve) => setTimeout(resolve, 20))
            expect(sentIds(fetchMock)).toEqual([])

            authState.brand = { id: 'brand-a' }
            rerender(tree())

            await waitFor(async () => expect(await queuedIds()).toEqual([]))
            expect(sentIds(fetchMock)).toEqual(['a-item'])
        })

        it('sends nothing while no brand is signed in, and keeps the queue', async () => {
            const fetchMock = answer(201)
            authState.brand = null
            await enqueueNegotiation(payload('a-item'), 'brand-a')

            render(tree())

            await new Promise((resolve) => setTimeout(resolve, 20))
            expect(fetchMock).not.toHaveBeenCalled()
            expect(await queuedIds()).toEqual(['a-item'])
        })
    })

    it('uploads what was queued after mount when asked to flush, and when the device comes back online', async () => {
        const fetchMock = answer(201)
        render(tree())
        await new Promise((resolve) => setTimeout(resolve, 20))

        await enqueueNegotiation(payload('late-1'), 'brand-a')
        requestNegotiationFlush()
        await waitFor(async () => expect(await queuedIds()).toEqual([]))

        await enqueueNegotiation(payload('late-2'), 'brand-a')
        window.dispatchEvent(new Event('online'))
        await waitFor(async () => expect(await queuedIds()).toEqual([]))
        expect(sentIds(fetchMock)).toEqual(['late-1', 'late-2'])
    })

    it('drops records older than 30 days even while no brand is signed in', async () => {
        answer(201)
        authState.brand = null
        await enqueueNegotiation(payload('old'), 'brand-a', new Date(Date.now() - 31 * DAY))
        await enqueueNegotiation(payload('fresh'), 'brand-a', new Date(Date.now() - DAY))

        render(tree())

        await waitFor(async () => expect(await queuedIds()).toEqual(['fresh']))
    })

    it('stops listening for flush requests once unmounted', async () => {
        const fetchMock = answer(201)
        const { unmount } = render(tree())
        await new Promise((resolve) => setTimeout(resolve, 20))
        unmount()

        await enqueueNegotiation(payload('n-1'), 'brand-a')
        requestNegotiationFlush()
        await new Promise((resolve) => setTimeout(resolve, 20))

        expect(fetchMock).not.toHaveBeenCalled()
    })
})
