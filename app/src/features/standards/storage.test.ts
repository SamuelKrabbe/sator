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

    // O cache de outra marca é tratado exatamente como um vazio.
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

    // Limpar e depois gravar deixava uma janela em que a leitura via marca sem padrões.
    // openDB é pré-aquecido para as duas chamadas abaixo enfileirarem as transações em ordem.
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
