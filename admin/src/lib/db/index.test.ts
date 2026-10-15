import { afterEach, describe, expect, it } from 'vitest'
import { openDB } from './index'

declare const __APP_NAME__: string

// Duplicates the unexported one-line derivation rather than exporting it for a test.
const DB_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_db`

describe('openDB', () => {
    let staleConnection: IDBDatabase | null = null

    afterEach(() => {
        staleConnection?.close()
        staleConnection = null
    })

    // Guards the blocked open: without an onblocked handler the promise never settles
    // and every await openDB() hangs.
    it('rejects instead of hanging when a stale lower-version connection blocks the upgrade', async () => {
        // An old unpatched tab: open below the current version, with no versionchange
        // handler of its own.
        staleConnection = await new Promise<IDBDatabase>((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 3)
            req.onupgradeneeded = () => {}
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })

        await expect(openDB()).rejects.toThrow(/blocked/i)
    })

    // Regression: onversionchange closed the connection but left dbPromise
    // memoized to it, so every later openDB() handed back a closed handle.
    it('reopens after another connection closes ours via versionchange', async () => {
        const db = await openDB()

        // deleteDatabase fires `versionchange` on open connections, same as a
        // newer build's DB_VERSION bump in another tab would.
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.deleteDatabase(DB_NAME)
            req.onsuccess = () => resolve()
            req.onerror = () => reject(req.error)
            req.onblocked = () => reject(new Error('delete blocked — versionchange did not close the connection'))
        })

        const reopened = await openDB()
        expect(reopened).not.toBe(db)
        expect(() => reopened.transaction('brands', 'readonly')).not.toThrow()
    })

    it('has a store for products and one for codes', async () => {
        const db = await openDB()
        expect([...db.objectStoreNames]).toEqual(expect.arrayContaining(['brands', 'partner_brands']))
    })
})
