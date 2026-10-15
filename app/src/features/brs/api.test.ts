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

type CachedBrsBrand = BrsBrand & { sessionBrandId: string }

async function clearCache(): Promise<void> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

async function seedCache(brand: CachedBrsBrand): Promise<void> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).put(brand)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

async function readCache(): Promise<CachedBrsBrand[]> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly')
        const req = tx.objectStore(STORE).getAll()
        req.onsuccess = () => resolve(req.result as CachedBrsBrand[])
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
        await seedCache({ ...BRAND, id: 'stale-brand-from-a-previous-login', sessionBrandId: 'brand-1' })
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(BRAND), { status: 200 }))

        await expect(getBrsBrand('brand-1')).resolves.toEqual(BRAND)

        // clear() before put() means only the newly fetched brand survives —
        // no leftover row from whatever brand was cached before.
        await expect(readCache()).resolves.toEqual([{ ...BRAND, sessionBrandId: 'brand-1' }])
    })

    it('returns null on 404 and leaves the cache untouched', async () => {
        await seedCache({ ...BRAND, sessionBrandId: 'brand-1' })
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'not found' }), { status: 404 }))

        await expect(getBrsBrand('brand-1')).resolves.toBeNull()
        await expect(readCache()).resolves.toEqual([{ ...BRAND, sessionBrandId: 'brand-1' }])
    })

    it('falls back to the cached brand when the network fetch fails', async () => {
        await seedCache({ ...BRAND, sessionBrandId: 'brand-1' })
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

        await expect(getBrsBrand('brand-1')).resolves.toEqual(BRAND)
    })

    // The footer paints a dark patch from this plate; losing it offline puts light ink on white.
    it('keeps the licensed logo plate in the offline fallback', async () => {
        await seedCache({ ...BRAND, brand_logo_plate: 'dark', sessionBrandId: 'brand-1' })
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

        await expect(getBrsBrand('brand-1')).resolves.toMatchObject({ brand_logo_plate: 'dark' })
    })

    it('returns null when the network fetch fails and nothing is cached', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

        await expect(getBrsBrand('brand-1')).resolves.toBeNull()
    })

    it('returns null when the cached brand belongs to a different session (never falls back cross-session)', async () => {
        // A previous brand's cached data must never surface as this brand's offline
        // fallback.
        await seedCache({ ...BRAND, sessionBrandId: 'brand-2' })
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

        await expect(getBrsBrand('brand-1')).resolves.toBeNull()
    })

    it('propagates SessionExpiredError instead of falling back to the cache', async () => {
        await seedCache({ ...BRAND, sessionBrandId: 'brand-1' })
        // 1st call: GET /brs-brand with an expired access token cookie -> 401
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        // 2nd call: POST /auth/brand/refresh -> also fails, refresh token is gone too
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))

        await expect(getBrsBrand('brand-1')).rejects.toBeInstanceOf(SessionExpiredError)
    })
})
