import { beforeEach, describe, expect, it } from 'vitest'
import { openDB } from '@/lib/db'
import { getAllStandards, saveStandards, deleteAllStandards } from './storage'
import type { StandardWithPms } from './types'

const STORE = 'standards'

function standard(overrides: Partial<StandardWithPms> = {}): StandardWithPms {
    return {
        id: 'podium',
        name: 'Podium',
        pms: { 'cultivar-1': 25 },
        ...overrides,
    }
}

async function readRawStore(): Promise<unknown[]> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly')
        const req = tx.objectStore(STORE).getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
    })
}

beforeEach(async () => {
    await deleteAllStandards()
})

describe('saveStandards / getAllStandards', () => {
    it('stamps each cached row with the session brand id, hidden from callers', async () => {
        await saveStandards([standard()], 'brand-1')

        await expect(readRawStore()).resolves.toEqual([{ ...standard(), sessionBrandId: 'brand-1' }])
        await expect(getAllStandards('brand-1')).resolves.toEqual([standard()])
    })

    // Regression for the final-review Finding 1 fix: a shared-device cache
    // written by a different session's brand must never surface as this
    // brand's standards — treated exactly like an empty cache (cache miss),
    // same as features/brs/api.ts's getCachedBrsBrand.
    it('treats a cache written by a different session brand as a miss', async () => {
        await saveStandards([standard()], 'brand-1')

        await expect(getAllStandards('brand-2')).resolves.toEqual([])
    })

    it('returns an empty array when nothing is cached', async () => {
        await expect(getAllStandards('brand-1')).resolves.toEqual([])
    })

    it('deleteAllStandards clears the store regardless of which session wrote it', async () => {
        await saveStandards([standard()], 'brand-1')

        await deleteAllStandards()

        await expect(readRawStore()).resolves.toEqual([])
        await expect(getAllStandards('brand-1')).resolves.toEqual([])
    })
})
