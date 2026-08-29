import { openDB } from "@/lib/db";

const STORE_NAME = "events";
const LAST_EVENT_KEY = "lastEvent";

export async function saveLastEvent(event: object): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put({ key: LAST_EVENT_KEY, ...event as object });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLastEventID(): Promise<number | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(LAST_EVENT_KEY);
    req.onsuccess = () => resolve(req.result?.id ?? null);
    req.onerror = () => reject(req.error);
  });
}
