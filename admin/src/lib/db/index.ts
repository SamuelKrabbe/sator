declare const __APP_NAME__: string;

// Namespaced by app: app/ and admin/ share an origin on localhost, and a shared
// name would collide their DB_VERSIONs into a VersionError.
const DB_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_db`;
const DB_VERSION = 3;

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
      if (!db.objectStoreNames.contains("users")) {
        db.createObjectStore("users", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("partner_brands")) {
        db.createObjectStore("partner_brands", { keyPath: "id" });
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
