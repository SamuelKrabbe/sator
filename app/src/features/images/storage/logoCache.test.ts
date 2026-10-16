import { beforeEach, describe, expect, it } from 'vitest'
import { openDB } from '@/lib/db'
import { textOf } from '@/test/blob'
import { deleteAllLogos, getCachedLogo, getLogoEpoch, saveLogo } from './logoCache'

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
        await saveLogo('img-1', new Blob(['abc'], { type: 'image/png' }), 'brand-1', getLogoEpoch())

        const raw = await readRaw()
        expect(raw).toHaveLength(1)
        expect(raw[0]).toMatchObject({ id: 'img-1', sessionBrandId: 'brand-1' })
        const blob = await getCachedLogo('img-1', 'brand-1')
        expect(await textOf(blob)).toBe('abc')
        expect(blob?.type).toBe('image/png')
    })

    it('treats another brand\'s record as a miss', async () => {
        await saveLogo('img-1', new Blob(['abc']), 'brand-1', getLogoEpoch())

        await expect(getCachedLogo('img-1', 'brand-2')).resolves.toBeNull()
    })

    it('misses on an unknown id', async () => {
        await expect(getCachedLogo('nope', 'brand-1')).resolves.toBeNull()
    })

    it('deleteAllLogos empties the store', async () => {
        await saveLogo('img-1', new Blob(['abc']), 'brand-1', getLogoEpoch())
        await saveLogo('img-2', new Blob(['def']), 'brand-1', getLogoEpoch())

        await deleteAllLogos()

        await expect(readRaw()).resolves.toEqual([])
    })

    // The clear can commit while the save is still reading its bytes or opening the
    // db; a put after it would leave the old brand's artwork on the device.
    it('skips a write whose epoch was superseded by a clear while it was still preparing', async () => {
        const startedAt = getLogoEpoch()

        const save = saveLogo('img-1', new Blob(['abc']), 'brand-1', startedAt)
        const clear = deleteAllLogos()
        await Promise.all([save, clear])

        await expect(readRaw()).resolves.toEqual([])
    })
})
