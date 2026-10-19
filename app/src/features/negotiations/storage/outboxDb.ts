declare const __APP_NAME__: string

// A database of its own: IndexedDB cannot downgrade, so a version bump of `_db` or
// `_local` would make a rollback to the previous build throw VersionError everywhere.
const DB_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_outbox`
const DB_VERSION = 1

export const NEGOTIATION_STORE = 'negotiation_queue'

let dbPromise: Promise<IDBDatabase> | null = null

export function openOutboxDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(NEGOTIATION_STORE)) db.createObjectStore(NEGOTIATION_STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => {
      const db = req.result
      // Closing lets another tab's upgrade or delete through; clearing dbPromise stops later
      // callers reusing the closed connection.
      db.onversionchange = () => {
        db.close()
        dbPromise = null
      }
      resolve(db)
    }
    req.onerror = () => {
      dbPromise = null
      reject(req.error)
    }
    req.onblocked = () => {
      dbPromise = null
      reject(new Error('IndexedDB upgrade blocked by another open connection — close other tabs and reload.'))
    }
  })
  return dbPromise
}
