declare const __APP_NAME__: string;

// Com namespace por app: app/ e admin/ dividem uma origem no localhost, e um nome comum faria
// os DB_VERSIONs colidirem num VersionError.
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
      // Antes da v4 este store guardava produtos; agora guarda códigos, outro formato.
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
      // Fechar deixa passar o upgrade de outra aba; limpar dbPromise impede que chamadas seguintes
      // reusem a conexão fechada (InvalidStateError).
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
    // Sem isto, um open bloqueado não assenta de jeito nenhum e todo await openDB() trava para
    // sempre em vez de dar erro.
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB upgrade blocked by another open connection — close other tabs and reload.'));
    };
  });
  return dbPromise;
}
