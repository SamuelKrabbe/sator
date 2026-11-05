declare const __APP_NAME__: string

// Banco próprio: o IndexedDB não faz downgrade, então subir a versão de `_db` ou `_local`
// faria um rollback para o build anterior lançar VersionError em todo lugar.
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
      // Fechar deixa passar o upgrade ou delete de outra aba; zerar dbPromise impede que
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
