declare const __APP_NAME__: string

// A database of its own, not a store in lib/db: IndexedDB cannot downgrade, so a DB_VERSION
// bump would make a rollback to the previous build throw VersionError on every device.
const DB_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_local`
const DB_VERSION = 1

export const HISTORY_STORE = 'history'
export const CLIENTS_STORE = 'clients'

let dbPromise: Promise<IDBDatabase> | null = null

export function openLocalDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(HISTORY_STORE)) db.createObjectStore(HISTORY_STORE, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(CLIENTS_STORE)) db.createObjectStore(CLIENTS_STORE, { keyPath: 'id' })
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

export const RETENTION_MS = 90 * 86_400_000

export function requestResult<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}
