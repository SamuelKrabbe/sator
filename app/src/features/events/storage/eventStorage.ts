import { openDB } from "@/lib/db";

const STORE_NAME = "events";
// O keyPath do store é `id`, então um id fixo mantém um registro só. O id do evento fica
// em `eventId`; espalhar o evento ali mantinha uma linha por evento.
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
    // Builds anteriores deixaram uma linha por id de evento; são peso morto, não um cursor.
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
