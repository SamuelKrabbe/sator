declare const __APP_NAME__: string;

// Namespaced by app identity (not just "db"): app/ and admin/ are separate
// SPAs that both default to the same Vite dev port, so on localhost they can
// share an origin — a shared name would let one app's DB_VERSION collide
// with the other's and make indexedDB.open() throw a VersionError. Same
// namespacing approach as AuthProvider's localStorage key.
const DB_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_db`;
const DB_VERSION = 6;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains("events")) {
        db.createObjectStore("events", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("cultivars")) {
        db.createObjectStore("cultivars", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("cultivar_details")) {
        db.createObjectStore("cultivar_details", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("partners")) {
        db.createObjectStore("partners", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("feedback_queue")) {
        db.createObjectStore("feedback_queue", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("brs_brand")) {
        db.createObjectStore("brs_brand", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("standards")) {
        db.createObjectStore("standards", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("brs_standards")) {
        db.createObjectStore("brs_standards", { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}
