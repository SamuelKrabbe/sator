import { openDB } from "@/lib/db";

const STORE_NAME = "events";
// The store's keyPath is `id`, so a fixed id is what keeps this to one record. The
// event's own id lives in `eventId`; spreading the event in kept a row per event.
const LAST_EVENT_KEY = "lastEvent";

export async function saveLastEvent(event: { id: number }): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put({ id: LAST_EVENT_KEY, eventId: event.id });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLastEventID(): Promise<number | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const read = store.get(LAST_EVENT_KEY);
    // Earlier builds left one row per event id; they are dead weight, not a cursor.
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      for (const key of keys.result) {
        if (key !== LAST_EVENT_KEY) store.delete(key);
      }
    };
    tx.oncomplete = () => resolve(read.result?.eventId ?? null);
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearLastEvent(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
