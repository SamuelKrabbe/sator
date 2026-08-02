import { afterEach, describe, expect, it } from 'vitest'
import { openDB } from './index'

declare const __APP_NAME__: string

// Mirrors index.ts's own DB_NAME derivation exactly — it isn't exported, and
// duplicating the one-line formula here is simpler than exporting an
// internal constant purely for a test to import.
const DB_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_db`

describe('openDB', () => {
    let staleConnection: IDBDatabase | null = null

    afterEach(() => {
        staleConnection?.close()
        staleConnection = null
    })

    // Regression for final-fix-report Finding #5: before the fix, openDB()
    // registered only onupgradeneeded/onsuccess/onerror. A version-6 open
    // request `blocked` by an older, still-open connection (e.g. a second
    // tab left on the previous build, or an existing tab mid-session when a
    // deploy lands) fires neither success nor error — dbPromise never
    // settles, and every `await openDB()` in the app hangs forever instead
    // of surfacing an error. Reverting the onblocked handler in
    // src/lib/db/index.ts makes this test time out instead of resolving.
    it('rejects instead of hanging when a stale lower-version connection blocks the upgrade', async () => {
        // A raw connection opened at a version below the app's current
        // DB_VERSION (6), left open with no onversionchange handler of its
        // own — exactly what an old, unpatched tab would look like.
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
})
