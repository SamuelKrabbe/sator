import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getBrsBrand } from './api'
import type { BrsBrand } from './types'
import { openDB } from '@/lib/db'
import { SessionExpiredError } from '@/features/auth'

const STORE = 'brs_brand'

const BRAND: BrsBrand = {
    id: 'brand-1',
    name: 'Test Brand',
    partner_logo_image_id: 'partner-logo-1',
    brand_logo_image_id: 'brand-logo-1',
}

async function clearCache(): Promise<void> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

async function seedCache(brand: BrsBrand): Promise<void> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).put(brand)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

async function readCache(): Promise<BrsBrand[]> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly')
        const req = tx.objectStore(STORE).getAll()
        req.onsuccess = () => resolve(req.result as BrsBrand[])
        req.onerror = () => reject(req.error)
    })
}

describe('getBrsBrand', () => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(async () => {
        fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
        await clearCache()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('returns the brand and replaces the cache (clear then put) on success', async () => {
        await seedCache({ ...BRAND, id: 'stale-brand-from-a-previous-login' })
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(BRAND), { status: 200 }))

        await expect(getBrsBrand()).resolves.toEqual(BRAND)

        // clear() before put() means only the newly fetched brand survives —
        // no leftover row from whatever brand was cached before.
        await expect(readCache()).resolves.toEqual([BRAND])
    })

    it('returns null on 404 and leaves the cache untouched', async () => {
        await seedCache(BRAND)
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'not found' }), { status: 404 }))

        await expect(getBrsBrand()).resolves.toBeNull()
        await expect(readCache()).resolves.toEqual([BRAND])
    })

    it('falls back to the cached brand when the network fetch fails', async () => {
        await seedCache(BRAND)
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

        await expect(getBrsBrand()).resolves.toEqual(BRAND)
    })

    it('returns null when the network fetch fails and nothing is cached', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

        await expect(getBrsBrand()).resolves.toBeNull()
    })

    it('propagates SessionExpiredError instead of falling back to the cache', async () => {
        await seedCache(BRAND)
        // 1st call: GET /brs-brand with an expired access token cookie -> 401
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        // 2nd call: POST /auth/brand/refresh -> also fails, refresh token is gone too
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))

        await expect(getBrsBrand()).rejects.toBeInstanceOf(SessionExpiredError)
    })
})
