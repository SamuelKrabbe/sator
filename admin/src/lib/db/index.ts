declare const __APP_NAME__: string;

// Namespaced by app: app/ and admin/ share an origin on localhost, and a shared
// name would collide their DB_VERSIONs into a VersionError.
const DB_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_db`;
const DB_VERSION = 4;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e: IDBVersionChangeEvent) => {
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
      // Before v4 this store held products; it now holds codes, a different shape.
      if (e.oldVersion < 4 && db.objectStoreNames.contains("partner_brands")) {
        db.deleteObjectStore("partner_brands");
      }
      if (!db.objectStoreNames.contains("partner_brands")) {
        db.createObjectStore("partner_brands", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("brands")) {
        db.createObjectStore("brands", { keyPath: "id" });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // Closing lets another tab's upgrade through; clearing dbPromise stops
      // later callers reusing the closed connection (InvalidStateError).
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    // Without this, a blocked open settles neither way and every await openDB() hangs
    // forever instead of erroring.
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB upgrade blocked by another open connection — close other tabs and reload.'));
    };
  });
  return dbPromise;
}
