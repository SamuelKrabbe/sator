declare const __APP_NAME__: string;

// Namespaced by app: app/ and admin/ share an origin on localhost, and a shared
// name would collide their DB_VERSIONs into a VersionError.
const DB_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_db`;
const DB_VERSION = 9;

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
      if (!db.objectStoreNames.contains("logo_images")) {
        db.createObjectStore("logo_images", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("footer_entries")) {
        db.createObjectStore("footer_entries", { keyPath: "id" });
      }
      // v9 renamed the store. Rows move rather than drop: an offline device would
      // otherwise draw the bundled footer until it next reaches the API.
      if (db.objectStoreNames.contains("credits")) {
        const tx = (e.target as IDBOpenDBRequest).transaction!;
        const old = tx.objectStore("credits").getAll();
        old.onsuccess = () => {
          const next = tx.objectStore("footer_entries");
          for (const row of old.result) next.put(row);
          db.deleteObjectStore("credits");
        };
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
