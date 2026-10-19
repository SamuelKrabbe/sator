import { beforeEach, describe, expect, it } from 'vitest'
import { openDB } from '@/lib/db'
import { clearLastEvent, getLastEventID, saveLastEvent } from './eventStorage'

async function eventRows(): Promise<unknown[]> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const req = db.transaction('events', 'readonly').objectStore('events').getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
    })
}

async function putRaw(row: object): Promise<void> {
    const db = await openDB()
    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('events', 'readwrite')
        tx.objectStore('events').put(row)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

beforeEach(async () => {
    await clearLastEvent()
})

describe('eventStorage', () => {
    it('keeps one record however many events arrive, and reads the newest id back', async () => {
        expect(await getLastEventID()).toBeNull()
        for (const id of [4, 5, 6]) await saveLastEvent({ id })

        expect(await getLastEventID()).toBe(6)
        expect(await eventRows()).toHaveLength(1)
    })

    it('drops the rows an earlier build piled up, one per event id, on the next read', async () => {
        await putRaw({ key: 'lastEvent', id: 1, entity: 'standards' })
        await putRaw({ key: 'lastEvent', id: 2, entity: 'standards' })
        await saveLastEvent({ id: 9 })

        expect(await getLastEventID()).toBe(9)
        expect(await eventRows()).toHaveLength(1)
    })

    it('reads null and still clears the piled rows when only legacy rows exist', async () => {
        await putRaw({ key: 'lastEvent', id: 3, entity: 'standards' })

        expect(await getLastEventID()).toBeNull()
        expect(await eventRows()).toHaveLength(0)
    })

    it('forgets the id on clear', async () => {
        await saveLastEvent({ id: 12 })
        await clearLastEvent()

        expect(await getLastEventID()).toBeNull()
    })
})
