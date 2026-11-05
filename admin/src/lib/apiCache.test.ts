import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearApiCache } from './apiCache'

const original = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker')

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    if (original) Object.defineProperty(navigator, 'serviceWorker', original)
    else delete (navigator as unknown as Record<string, unknown>).serviceWorker
})

describe('clearApiCache', () => {
    it('tells the controlling worker to drop its API cache', () => {
        const postMessage = vi.fn()
        Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: { postMessage } } })

        clearApiCache()

        expect(postMessage).toHaveBeenCalledWith({ type: 'CLEAR_API_CACHE' })
    })

    it('does nothing when no worker controls the page', () => {
        Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: null } })

        expect(() => clearApiCache()).not.toThrow()
    })

    // O fallback de unregister do pwa.ts recarrega numa página que nenhum worker controla, com as
    // entradas da sessão anterior ainda no cache.
    it('deletes the API cache itself when no worker controls the page', async () => {
        const del = vi.fn().mockResolvedValue(true)
        vi.stubGlobal('caches', { delete: del })
        Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: null } })

        clearApiCache()

        expect(del).toHaveBeenCalledWith('api-cache')
    })

    it('reports a cache deletion that fails instead of swallowing it', async () => {
        const failure = new Error('storage denied')
        vi.stubGlobal('caches', { delete: vi.fn().mockRejectedValue(failure) })
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

        clearApiCache()

        await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('apiCache'), failure))
    })

    it('still posts to the controller when the page has no Cache API', () => {
        const postMessage = vi.fn()
        Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: { postMessage } } })

        clearApiCache()

        expect(postMessage).toHaveBeenCalledWith({ type: 'CLEAR_API_CACHE' })
    })
})
