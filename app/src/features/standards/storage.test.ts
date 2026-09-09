import { beforeEach, describe, expect, it } from 'vitest'
import { openDB } from '@/lib/db'
import { getAllStandards, saveStandards, deleteAllStandards, replaceAllStandards } from './storage'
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

    // Another brand's cache is treated exactly like an empty one.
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

describe('replaceAllStandards', () => {
    const replacement = standard({ id: 'novo', name: 'Novo' })

    it('swaps the cached list', async () => {
        await saveStandards([standard()], 'brand-1')

        await replaceAllStandards([replacement], 'brand-1')

        await expect(getAllStandards('brand-1')).resolves.toEqual([replacement])
    })

    // An SSE sync that cleared the store and wrote it back left a window where a
    // concurrent read saw no standards at all — which the UI shows as a brand with none.
    // openDB is pre-warmed so both calls below queue their transactions in call order.
    it('never exposes an empty store between the clear and the write', async () => {
        await saveStandards([standard()], 'brand-1')
        await openDB()

        const replace = replaceAllStandards([replacement], 'brand-1')
        const readDuringReplace = getAllStandards('brand-1')

        await replace
        await expect(readDuringReplace).resolves.toEqual([replacement])
    })

    it('empties the store when the server returns no standards', async () => {
        await saveStandards([standard()], 'brand-1')

        await replaceAllStandards([], 'brand-1')

        await expect(getAllStandards('brand-1')).resolves.toEqual([])
    })
})
