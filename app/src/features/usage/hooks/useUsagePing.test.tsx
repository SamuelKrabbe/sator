import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useUsagePing } from './useUsagePing'

const { authState } = vi.hoisted(() => ({ authState: { brand: { id: 'brand-a' } as { id: string } | null } }))

vi.mock('@/features/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => authState,
}))

const realFetch = globalThis.fetch
const noContent = () => Promise.resolve(new Response(null, { status: 204 }))
let fetchMock: ReturnType<typeof vi.fn>

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
const bodyOf = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body) as { device_id: string }

function setVisibility(state: 'visible' | 'hidden') {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
}
function setOnline(value: boolean) {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value })
}

describe('useUsagePing', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date(2026, 9, 19, 9, 0, 0))
        authState.brand = { id: 'brand-a' }
        fetchMock = vi.fn().mockImplementation(noContent)
        globalThis.fetch = fetchMock as unknown as typeof fetch
        setVisibility('visible')
        setOnline(true)
        localStorage.clear()
        vi.spyOn(console, 'warn').mockImplementation(() => { })
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.restoreAllMocks()
        globalThis.fetch = realFetch
        localStorage.clear()
    })

    it('posts once on mount and stores the day under the brand key', async () => {
        renderHook(() => useUsagePing(true))

        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-a')).toBe('2026-10-19'))
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(bodyOf(0).device_id).toBe(localStorage.getItem('usage-device-id'))
    })

    it('waits for the current legal documents to be accepted', async () => {
        const hook = renderHook(({ accepted }) => useUsagePing(accepted), { initialProps: { accepted: false } })
        await new Promise((r) => setTimeout(r, 20))
        expect(fetchMock).not.toHaveBeenCalled()

        hook.rerender({ accepted: true })
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    })

    it('uses the Brasília day the server stamps, not the device day', async () => {
        // 23:30 on the 19th in Cuiabá (UTC-4) is already the 20th in Brasília.
        vi.setSystemTime(new Date('2026-10-20T03:30:00Z'))
        renderHook(() => useUsagePing(true))

        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-a')).toBe('2026-10-20'))
    })

    it('posts nothing on a second mount the same day', async () => {
        const first = renderHook(() => useUsagePing(true))
        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-a')).toBe('2026-10-19'))
        first.unmount()

        renderHook(() => useUsagePing(true))
        await tick()

        expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('posts again when the app becomes visible on a new day', async () => {
        renderHook(() => useUsagePing(true))
        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-a')).toBe('2026-10-19'))

        vi.setSystemTime(new Date(2026, 9, 20, 8, 0, 0))
        document.dispatchEvent(new Event('visibilitychange'))

        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-a')).toBe('2026-10-20'))
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('does not post on a visibility change the same day or while hidden', async () => {
        renderHook(() => useUsagePing(true))
        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-a')).toBe('2026-10-19'))

        document.dispatchEvent(new Event('visibilitychange'))
        vi.setSystemTime(new Date(2026, 9, 20, 8, 0, 0))
        setVisibility('hidden')
        document.dispatchEvent(new Event('visibilitychange'))
        await tick()

        expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it.each([
        ['a network error', () => Promise.reject(new TypeError('offline'))],
        ['a 5xx', () => Promise.resolve(new Response('{}', { status: 503 }))],
        ['a 4xx', () => Promise.resolve(new Response(JSON.stringify({ code: 'not_found' }), { status: 404 }))],
    ])('stores nothing after %s and does not loop', async (_name, answer) => {
        fetchMock.mockImplementation(answer)
        renderHook(() => useUsagePing(true))

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
        await tick()
        await tick()

        expect(localStorage.getItem('usage-ping:brand-a')).toBeNull()
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(console.warn).toHaveBeenCalledTimes(1)
    })

    it('tries again on the next mount after a failure', async () => {
        fetchMock.mockImplementationOnce(() => Promise.resolve(new Response('{}', { status: 500 })))
        const first = renderHook(() => useUsagePing(true))
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
        await tick()
        first.unmount()

        renderHook(() => useUsagePing(true))

        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-a')).toBe('2026-10-19'))
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('creates the device id once and reuses it', async () => {
        const first = renderHook(() => useUsagePing(true))
        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-a')).not.toBeNull())
        const id = localStorage.getItem('usage-device-id')
        expect(id).toMatch(/^[0-9a-f-]{36}$/)
        first.unmount()

        localStorage.removeItem('usage-ping:brand-a')
        renderHook(() => useUsagePing(true))
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))

        expect(bodyOf(1).device_id).toBe(id)
        expect(localStorage.getItem('usage-device-id')).toBe(id)
    })

    it('still posts, with one id per session, when localStorage throws', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })

        const first = renderHook(() => useUsagePing(true))
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
        await tick()
        first.unmount()
        renderHook(() => useUsagePing(true))
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))

        expect(bodyOf(0).device_id).toMatch(/^[0-9a-f-]{36}$/)
        expect(bodyOf(1).device_id).toBe(bodyOf(0).device_id)
    })

    it('skips the post when the browser reports offline', async () => {
        setOnline(false)
        renderHook(() => useUsagePing(true))
        await tick()

        expect(fetchMock).not.toHaveBeenCalled()
        expect(localStorage.getItem('usage-ping:brand-a')).toBeNull()
    })

    it('does nothing without a brand session', async () => {
        authState.brand = null
        renderHook(() => useUsagePing(true))
        await tick()

        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('posts for the new brand, under its own key, when the brand changes', async () => {
        const { rerender } = renderHook(() => useUsagePing(true))
        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-a')).toBe('2026-10-19'))

        authState.brand = { id: 'brand-b' }
        rerender()

        await waitFor(() => expect(localStorage.getItem('usage-ping:brand-b')).toBe('2026-10-19'))
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })
})
