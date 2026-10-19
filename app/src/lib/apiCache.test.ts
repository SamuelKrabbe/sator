import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearApiCache } from './apiCache'

const original = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker')

afterEach(() => {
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
})
