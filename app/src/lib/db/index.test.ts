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
            const req = indexedDB.open(DB_NAME, 5)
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
        expect(() => reopened.transaction('standards', 'readonly')).not.toThrow()
    })

    // A v6 install has no logo store; the bump is what creates it, and what an
    // existing queue survives.
    it('upgrades a v6 database by adding logo_images and keeping existing rows', async () => {
        await openDB()
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.deleteDatabase(DB_NAME)
            req.onsuccess = () => resolve()
            req.onerror = () => reject(req.error)
            req.onblocked = () => reject(new Error('delete blocked'))
        })
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 6)
            req.onupgradeneeded = () => {
                req.result.createObjectStore('feedback_queue', { keyPath: 'id' }).put({ id: 'keep' })
            }
            req.onsuccess = () => {
                req.result.close()
                resolve()
            }
            req.onerror = () => reject(req.error)
        })

        const db = await openDB()

        expect(db.objectStoreNames.contains('logo_images')).toBe(true)
        const kept = await new Promise((resolve, reject) => {
            const req = db.transaction('feedback_queue', 'readonly').objectStore('feedback_queue').get('keep')
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })
        expect(kept).toEqual({ id: 'keep' })
    })

    // The footer store arrived in v8; a cached logo must outlive the upgrade.
    it('upgrades a v7 database by adding footer entries and keeping cached logos', async () => {
        await openDB()
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.deleteDatabase(DB_NAME)
            req.onsuccess = () => resolve()
            req.onerror = () => reject(req.error)
            req.onblocked = () => reject(new Error('delete blocked'))
        })
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 7)
            req.onupgradeneeded = () => {
                req.result.createObjectStore('logo_images', { keyPath: 'id' }).put({ id: 'logo' })
            }
            req.onsuccess = () => {
                req.result.close()
                resolve()
            }
            req.onerror = () => reject(req.error)
        })

        const db = await openDB()

        expect(db.objectStoreNames.contains('footer_entries')).toBe(true)
        const kept = await new Promise((resolve, reject) => {
            const req = db.transaction('logo_images', 'readonly').objectStore('logo_images').get('logo')
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })
        expect(kept).toEqual({ id: 'logo' })
    })

    it('upgrades a v8 database by moving the footer to its renamed store', async () => {
        await openDB()
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.deleteDatabase(DB_NAME)
            req.onsuccess = () => resolve()
            req.onerror = () => reject(req.error)
            req.onblocked = () => reject(new Error('delete blocked'))
        })
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 8)
            req.onupgradeneeded = () => {
                req.result.createObjectStore('credits', { keyPath: 'id' }).put({ id: 'old' })
                req.result.createObjectStore('logo_images', { keyPath: 'id' }).put({ id: 'logo' })
            }
            req.onsuccess = () => {
                req.result.close()
                resolve()
            }
            req.onerror = () => reject(req.error)
        })

        const db = await openDB()

        expect(db.objectStoreNames.contains('credits')).toBe(false)
        expect(db.objectStoreNames.contains('footer_entries')).toBe(true)
        expect(db.objectStoreNames.contains('logo_images')).toBe(true)
        // An offline device must keep its footer across the rename, not fall back to the bundled pair.
        const moved = await new Promise((resolve, reject) => {
            const req = db.transaction('footer_entries', 'readonly').objectStore('footer_entries').get('old')
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })
        expect(moved).toEqual({ id: 'old' })
    })
})
