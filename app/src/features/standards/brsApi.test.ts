import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getBrsStandards } from './brsApi'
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

// IndexedDB's getAll() returns rows ordered by keyPath, not insertion order —
// sort before comparing so these assertions don't depend on that incidental
// ordering.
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

        await expect(getBrsStandards('brand-1')).resolves.toEqual(STANDARDS)

        const cached = await readCache()
        expect(byId(cached)).toEqual(byId(STANDARDS.map((s) => ({ ...s, sessionBrandId: 'brand-1' }))))
    })

    it('falls back to the cached standards when the cached sessionBrandId matches', async () => {
        await seedCache(STANDARDS.map((s) => ({ ...s, sessionBrandId: 'brand-1' })))
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

        const result = await getBrsStandards('brand-1')
        expect(byId(result)).toEqual(byId(STANDARDS))
    })

    it('returns [] on a network failure when the cached sessionBrandId belongs to a different brand', async () => {
        // Cache holds brand-2's standards (e.g. left behind by a previous
        // login on this device); brand-1 is now signing in and hits a
        // transient fetch failure. The stale, unrelated brand's cache must
        // never surface as brand-1's fallback.
        await seedCache(STANDARDS.map((s) => ({ ...s, sessionBrandId: 'brand-2' })))
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

        await expect(getBrsStandards('brand-1')).resolves.toEqual([])
    })

    it('returns [] on a 404 (no default BRS brand configured) rather than throwing', async () => {
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'not found' }), { status: 404 }))

        await expect(getBrsStandards('brand-1')).resolves.toEqual([])
    })

    it('re-throws SessionExpiredError instead of falling back to the cache', async () => {
        await seedCache(STANDARDS.map((s) => ({ ...s, sessionBrandId: 'brand-1' })))
        // 1st call: GET /standards/brs with an expired access token cookie -> 401
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        // 2nd call: POST /auth/brand/refresh -> also fails, refresh token is gone too
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))

        await expect(getBrsStandards('brand-1')).rejects.toBeInstanceOf(SessionExpiredError)
    })
})
