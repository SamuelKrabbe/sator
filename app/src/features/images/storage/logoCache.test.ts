import { beforeEach, describe, expect, it } from 'vitest'
import { openDB } from '@/lib/db'
import { textOf } from '@/test/blob'
import { deleteAllLogos, getCachedLogo, saveLogo } from './logoCache'

async function readRaw(): Promise<{ id: string; sessionBrandId: string }[]> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const req = db.transaction('logo_images', 'readonly').objectStore('logo_images').getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
    })
}

beforeEach(async () => {
    await deleteAllLogos()
})

describe('logo cache', () => {
    it('stores the bytes keyed by image id, stamped with the session brand', async () => {
        await saveLogo('img-1', new Blob(['abc'], { type: 'image/png' }), 'brand-1')

        const raw = await readRaw()
        expect(raw).toHaveLength(1)
        expect(raw[0]).toMatchObject({ id: 'img-1', sessionBrandId: 'brand-1' })
        const blob = await getCachedLogo('img-1', 'brand-1')
        expect(await textOf(blob)).toBe('abc')
        expect(blob?.type).toBe('image/png')
    })

    it('treats another brand\'s record as a miss', async () => {
        await saveLogo('img-1', new Blob(['abc']), 'brand-1')

        await expect(getCachedLogo('img-1', 'brand-2')).resolves.toBeNull()
    })

    it('misses on an unknown id', async () => {
        await expect(getCachedLogo('nope', 'brand-1')).resolves.toBeNull()
    })

    it('deleteAllLogos empties the store', async () => {
        await saveLogo('img-1', new Blob(['abc']), 'brand-1')
        await saveLogo('img-2', new Blob(['def']), 'brand-1')

        await deleteAllLogos()

        await expect(readRaw()).resolves.toEqual([])
    })
})
