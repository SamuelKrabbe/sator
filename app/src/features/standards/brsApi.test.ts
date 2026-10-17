import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getBrsStandards, getCachedBrsStandards } from './brsApi'
import type { StandardWithPms } from './types'
import { openDB } from '@/lib/db'
import { SessionExpiredError } from '@/features/auth'

const STORE = 'brs_standards'

const STANDARDS: StandardWithPms[] = [
    { id: 'podium', name: 'Podium', pms: { 'cultivar-1': 25 } },
    { id: 'golden', name: 'Golden', pms: { 'cultivar-1': 30 } },
]

type CachedBrsStandard = StandardWithPms & { sessionBrandId: string }

async function clearCache(): Promise<void> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

async function seedCache(standards: CachedBrsStandard[]): Promise<void> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        const store = tx.objectStore(STORE)
        standards.forEach((s) => store.put(s))
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

async function readCache(): Promise<CachedBrsStandard[]> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly')
        const req = tx.objectStore(STORE).getAll()
        req.onsuccess = () => resolve(req.result as CachedBrsStandard[])
        req.onerror = () => reject(req.error)
    })
}

// getAll orders by keyPath, so sort before comparing.
function byId<T extends { id: string }>(items: T[]): T[] {
    return [...items].sort((a, b) => a.id.localeCompare(b.id))
}

describe('getBrsStandards', () => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(async () => {
        fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
        await clearCache()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('returns the parsed standards on a successful fetch and caches them', async () => {
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(STANDARDS), { status: 200 }))

        await expect(getBrsStandards('brand-1', () => true)).resolves.toEqual(STANDARDS)

        const cached = await readCache()
        expect(byId(cached)).toEqual(byId(STANDARDS.map((s) => ({ ...s, sessionBrandId: 'brand-1' }))))
    })

    // A response that lands after the session ended must not overwrite the store.
    it('does not cache a response once the caller reports its session is over', async () => {
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(STANDARDS), { status: 200 }))

        await expect(getBrsStandards('brand-1', () => false)).resolves.toEqual(STANDARDS)

        expect(await readCache()).toEqual([])
    })

    // The caller holds the cached list already; swallowing the failure here would
    // make an offline sync indistinguishable from a brand with no standards.
    it('propagates a network failure instead of silently answering from cache', async () => {
        await seedCache(STANDARDS.map((s) => ({ ...s, sessionBrandId: 'brand-1' })))
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

        await expect(getBrsStandards('brand-1', () => true)).rejects.toThrow()
    })

    it('returns [] on a 404 (no default BRS brand configured) rather than throwing', async () => {
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'not found' }), { status: 404 }))

        await expect(getBrsStandards('brand-1', () => true)).resolves.toEqual([])
    })

    it('re-throws SessionExpiredError instead of falling back to the cache', async () => {
        await seedCache(STANDARDS.map((s) => ({ ...s, sessionBrandId: 'brand-1' })))
        // 1st call: GET /standards/brs with an expired access token cookie -> 401
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        // 2nd call: POST /auth/brand/refresh -> also fails, refresh token is gone too
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        // 3rd call: the one retry, in case another tab had already rotated the session
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))

        await expect(getBrsStandards('brand-1', () => true)).rejects.toBeInstanceOf(SessionExpiredError)
    })
})

// Exported so the provider can paint from cache before the network answers, and
// decide for itself what a failed sync means.
describe('getCachedBrsStandards', () => {
    beforeEach(async () => {
        await clearCache()
    })

    it('returns this brand\'s cached rows without their session stamp', async () => {
        await seedCache(STANDARDS.map((s) => ({ ...s, sessionBrandId: 'brand-1' })))

        expect(byId(await getCachedBrsStandards('brand-1'))).toEqual(byId(STANDARDS))
    })

    // A previous brand's cache must never surface as this brand's data.
    it('treats a cache written by a different session brand as a miss', async () => {
        await seedCache(STANDARDS.map((s) => ({ ...s, sessionBrandId: 'brand-2' })))

        await expect(getCachedBrsStandards('brand-1')).resolves.toEqual([])
    })

    it('returns [] when nothing is cached', async () => {
        await expect(getCachedBrsStandards('brand-1')).resolves.toEqual([])
    })
})
