declare const __APP_NAME__: string

// Um banco próprio, não um store em lib/db: IndexedDB não faz downgrade, então subir DB_VERSION
// faria o rollback para o build anterior lançar VersionError em todo aparelho.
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
      // Fechar deixa passar o upgrade ou delete de outra aba; limpar dbPromise impede que
      // chamadas seguintes reusem a conexão fechada.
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
